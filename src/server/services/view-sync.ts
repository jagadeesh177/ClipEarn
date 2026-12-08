import { loadIntegrationConfig } from "@/server/integrations-config";
import { parseVideoUrl } from "@/server/domain/video-url";
import { db, withTxRetry } from "@/server/db";
import { Messages } from "@/server/errors";
import { logger } from "@/server/logger";
import { getProvider, isMockMode, manualPlatforms, ProviderNotConfiguredError, ProviderRequestError } from "@/server/providers/social";
import { maybeNotifyEarnings, recordViewsAndAccrue } from "./earnings";
import { flag } from "./fraud";
import { notifyStaff } from "./notifications";
import { getSettings } from "./settings";
import { accountRef } from "./social-accounts";

export type SyncOutcome = "SYNCED" | "SKIPPED" | "UNAVAILABLE" | "NOT_CONFIGURED" | "FAILED_RETRYABLE" | "FAILED";

const ALERT_AFTER_FAILURES = 3;

/** Approved submissions whose views are due for a refresh. */
export async function dueSubmissionIds(intervalHours: number, limit = 5_000): Promise<string[]> {
  await loadIntegrationConfig();
  const cutoff = new Date(Date.now() - intervalHours * 3_600_000 + 5 * 60_000); // 5 min slack
  const rows = await db.submission.findMany({
    where: {
      status: "APPROVED",
      availability: { in: ["AVAILABLE", "UNAVAILABLE"] },
      campaign: { status: { in: ["ACTIVE", "PAUSED"] } },
      // Manager-verified platforms have no automatic view source; staff record their views.
      ...(isMockMode() ? {} : { platform: { notIn: manualPlatforms() } }),
      OR: [{ lastViewUpdate: null }, { lastViewUpdate: { lt: cutoff } }],
    },
    select: { id: true },
    orderBy: { lastViewUpdate: { sort: "asc", nulls: "first" } },
    take: limit,
  });
  return rows.map((r) => r.id);
}

/**
 * Syncs one submission (spec §26, §59, §60). Throws on retryable provider errors
 * so the queue retries with exponential backoff; the previous view count is kept.
 */
export async function syncSubmission(submissionId: string): Promise<SyncOutcome> {
  await loadIntegrationConfig();
  const sub = await db.submission.findUnique({
    where: { id: submissionId },
    include: { socialAccount: true, campaign: { select: { name: true } } },
  });
  if (!sub || sub.status !== "APPROVED") return "SKIPPED";
  if (sub.socialAccount.verificationStatus !== "VERIFIED") {
    await db.submission.update({ where: { id: sub.id }, data: { availability: "ACCOUNT_DISCONNECTED" } });
    return "SKIPPED";
  }

  const provider = getProvider(sub.platform);
  let video;
  try {
    video = await provider.getVideo(parseVideoUrl(sub.postUrl), accountRef(sub.socialAccount));
  } catch (e) {
    const notConfigured = e instanceof ProviderNotConfiguredError;
    const retryable = e instanceof ProviderRequestError ? e.retryable : !notConfigured;
    const failures = sub.syncFailureCount + 1;
    await db.submission.update({
      where: { id: sub.id },
      data: {
        lastSyncStatus: "FAILED",
        lastSyncError: notConfigured ? "API connection required" : Messages.viewsUnavailable,
        syncFailureCount: failures,
      },
    });
    logger.warn("view sync failed", { submissionId: sub.id, platform: sub.platform, failures, error: e });
    if (failures === ALERT_AFTER_FAILURES) {
      await notifyStaff({
        type: "SYSTEM",
        title: "Repeated view-sync failures",
        message: `Submission ${sub.id} (${sub.platform}) has failed to sync ${failures} times in a row.`,
        link: `/manager/submissions?search=${encodeURIComponent(sub.postUrl)}`,
      });
      await flag({ type: "SYNC_FAILURES", severity: "LOW", userId: sub.userId, submissionId: sub.id, description: `${failures} consecutive sync failures.` });
    }
    if (notConfigured) return "NOT_CONFIGURED";
    if (retryable) throw e;
    return "FAILED";
  }

  // Deleted / private / unavailable: keep all history, stop future accrual, flag for review.
  if (video.availability !== "AVAILABLE" || video.views == null) {
    await db.submission.update({
      where: { id: sub.id },
      data: { availability: video.availability === "AVAILABLE" ? "UNAVAILABLE" : video.availability, lastSyncStatus: "OK", lastSyncError: null, lastViewUpdate: new Date() },
    });
    if (sub.availability === "AVAILABLE") {
      await flag({
        type: video.availability === "PRIVATE" ? "VIDEO_PRIVATE" : "VIDEO_DELETED",
        severity: "LOW",
        userId: sub.userId,
        submissionId: sub.id,
        description: `Approved video is now ${video.availability.toLowerCase()}. Earnings to date are preserved; no new earnings accrue.`,
      });
    }
    return "UNAVAILABLE";
  }

  if (video.ownerPlatformUserId && video.ownerPlatformUserId !== sub.socialAccount.platformUserId) {
    await flag({ type: "OWNERSHIP_MISMATCH", severity: "HIGH", userId: sub.userId, submissionId: sub.id, description: `Platform now reports owner ${video.ownerPlatformUserId}.` });
    await db.submission.update({ where: { id: sub.id }, data: { lastSyncStatus: "OK", lastViewUpdate: new Date() } });
    return "SKIPPED";
  }

  // Suspicious growth checks against the previous observation.
  const settings = await getSettings();
  const increase = video.views - sub.currentViews;
  let hold = false;
  if (increase >= settings.impossibleViewIncrease) {
    hold = true; // don't pay until a human looks at it
    await flag({ type: "IMPOSSIBLE_VIEW_INCREASE", severity: "CRITICAL", userId: sub.userId, submissionId: sub.id, description: `Views jumped by ${increase.toLocaleString("en-US")} in one sync. Accrual held.` });
  } else if (sub.currentViews >= 1_000 && video.views >= sub.currentViews * settings.viewSpikeMultiplier) {
    await flag({ type: "VIEW_SPIKE", severity: "MEDIUM", userId: sub.userId, submissionId: sub.id, description: `Views grew ${Math.round(video.views / sub.currentViews)}× (${sub.currentViews} → ${video.views}) in one sync.` });
  }

  const views = video.views;
  const accrual = await withTxRetry(() =>
    db.$transaction((tx) =>
      recordViewsAndAccrue(tx, sub.id, views, isMockMode() ? "MOCK_PROVIDER" : "PLATFORM_API", new Date(), { holdAccrual: hold }),
    ),
  );
  await db.submission.update({
    where: { id: sub.id },
    data: { lastSyncStatus: "OK", lastSyncError: null, lastSuccessfulSync: new Date(), syncFailureCount: 0, availability: "AVAILABLE" },
  });
  await maybeNotifyEarnings(sub.userId, accrual.amount, accrual.creditedViews, sub.campaign.name);
  return "SYNCED";
}

/** Runs a full sync pass in-process (used by the dev script; the worker fans out via the queue). */
export async function syncAllDue(intervalHours: number) {
  const ids = await dueSubmissionIds(intervalHours);
  const tally: Record<string, number> = {};
  for (const id of ids) {
    let outcome: SyncOutcome;
    try {
      outcome = await syncSubmission(id);
    } catch {
      outcome = "FAILED_RETRYABLE";
    }
    tally[outcome] = (tally[outcome] ?? 0) + 1;
  }
  return { total: ids.length, tally };
}
