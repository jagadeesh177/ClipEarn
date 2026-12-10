import { loadIntegrationConfig } from "@/server/integrations-config";
import { Prisma, type Platform, type RejectionReason, type SubmissionStatus } from "@prisma/client";
import { baselineFor } from "@/server/domain/earnings-engine";
import { parseVideoUrl, PLATFORM_LABEL, VideoUrlError, type ParsedVideoUrl } from "@/server/domain/video-url";
import { db, tbl, withTxRetry } from "@/server/db";
import { AppError, Errors, Messages } from "@/server/errors";
import { logger } from "@/server/logger";
import { getProvider, isManualPlatform, isMockMode, ProviderNotConfiguredError, ProviderRequestError, type VideoInfo } from "@/server/providers/social";
import type { SessionUser } from "@/server/auth/session";
import { audit } from "./audit";
import { maybeNotifyEarnings, recordViewsAndAccrue } from "./earnings";
import { flag } from "./fraud";
import { notify } from "./notifications";
import { accountRef } from "./social-accounts";

async function fetchVideo(platform: Platform, parsed: ParsedVideoUrl, account: Parameters<typeof accountRef>[0]): Promise<VideoInfo> {
  try {
    return await getProvider(platform).getVideo(parsed, accountRef(account));
  } catch (e) {
    if (e instanceof ProviderNotConfiguredError) throw Errors.providerUnavailable(e.message);
    if (e instanceof ProviderRequestError) {
      throw new AppError(e.retryable ? 503 : 400, "PROVIDER_ERROR", e.retryable ? Messages.viewsUnavailable : e.message);
    }
    throw e;
  }
}

/**
 * Creates a PENDING submission after enforcing every rule in spec §20 / §86.
 * The browser only supplies (campaignId, socialAccountId, url); everything else
 * — platform, post id, ownership, views — is determined server-side.
 */
export async function createSubmission(
  user: SessionUser,
  input: { campaignId: string; socialAccountId: string; url: string },
  ip: string | null,
) {
  await loadIntegrationConfig();
  // 1. authenticated (caller) + not suspended/banned
  if (user.status !== "ACTIVE") throw Errors.accountRestricted();

  // 8. URL valid → platform + post id
  let parsed: ParsedVideoUrl;
  try {
    parsed = parseVideoUrl(input.url);
  } catch (e) {
    if (e instanceof VideoUrlError) throw Errors.validation(e.message);
    throw e;
  }

  // 2. joined the campaign
  const membership = await db.campaignMembership.findUnique({
    where: { campaignId_userId: { campaignId: input.campaignId, userId: user.id } },
  });
  if (!membership || membership.status !== "ACTIVE") throw Errors.forbidden("Join this campaign before submitting clips.");

  // 3. campaign active and in its date window, budget left
  const campaign = await db.campaign.findUnique({ where: { id: input.campaignId } });
  if (!campaign) throw Errors.notFound("Campaign");
  const now = new Date();
  if (campaign.status !== "ACTIVE" || (campaign.startDate && campaign.startDate > now) || (campaign.endDate && campaign.endDate < now)) {
    throw Errors.validation(Messages.campaignNotAccepting);
  }
  if (campaign.usedBudget.gte(campaign.totalBudget)) throw Errors.validation(Messages.budgetExhausted);

  // 4. platform allowed by campaign
  if (!campaign.allowedPlatforms.includes(parsed.platform)) {
    throw Errors.validation(`This campaign doesn't accept ${PLATFORM_LABEL[parsed.platform]} clips.`);
  }

  // 5 + 6. social account connected, owned by the user, verified, same platform
  const account = await db.socialAccount.findUnique({ where: { id: input.socialAccountId } });
  if (!account || account.userId !== user.id) throw Errors.notFound("Social account");
  if (account.verificationStatus !== "VERIFIED") throw Errors.validation(Messages.mustVerify);
  if (account.platform !== parsed.platform) {
    throw Errors.validation(`That's a ${PLATFORM_LABEL[parsed.platform]} URL, but the selected account is on ${PLATFORM_LABEL[account.platform]}.`);
  }

  // 9. duplicate within this campaign (also enforced by a DB unique constraint)
  const dup = await db.submission.findUnique({
    where: { campaignId_platform_platformPostId: { campaignId: campaign.id, platform: parsed.platform, platformPostId: parsed.platformPostId } },
    select: { userId: true },
  });
  if (dup) {
    if (dup.userId !== user.id) {
      await flag({ type: "DUPLICATE_VIDEO", severity: "HIGH", userId: user.id, description: `Tried to submit ${parsed.canonicalUrl}, already submitted to "${campaign.name}" by another user.` });
    }
    throw Errors.conflict("DUPLICATE_VIDEO", Messages.duplicateVideo);
  }

  // 10. campaign limits (early check; re-checked atomically in the transaction below)
  if (campaign.maxSubmissionsPerUser != null) {
    const count = await db.submission.count({ where: { campaignId: campaign.id, userId: user.id, status: { not: "REJECTED" } } });
    if (count >= campaign.maxSubmissionsPerUser) {
      throw Errors.validation(`You've reached this campaign's limit of ${campaign.maxSubmissionsPerUser} clips.`);
    }
  }

  // 7. video belongs to the connected account — verified by the platform, not by the URL's username
  const video = await fetchVideo(parsed.platform, parsed, account);
  if (video.availability === "DELETED" || video.availability === "PRIVATE") {
    throw Errors.validation("We couldn't find that video. Make sure it's public and the URL is correct.");
  }
  if (!video.ownerPlatformUserId || video.ownerPlatformUserId !== account.platformUserId) {
    await flag({
      type: "OWNERSHIP_MISMATCH",
      severity: "MEDIUM",
      userId: user.id,
      description: `Submitted ${parsed.canonicalUrl} from @${account.username}, but the platform reports owner ${video.ownerPlatformUserId ?? "unknown/not accessible"}.`,
    });
    throw Errors.validation(Messages.notYourVideo);
  }

  // Cross-campaign reuse: allowed unless either campaign forbids it — then flagged for review.
  const elsewhere = await db.submission.findMany({
    where: { platform: parsed.platform, platformPostId: parsed.platformPostId, campaignId: { not: campaign.id } },
    select: { id: true, userId: true, campaign: { select: { name: true, allowCrossCampaign: true } } },
  });

  try {
    const submission = await withTxRetry(() => db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM ${tbl("campaign_memberships")} WHERE id = ${membership.id} FOR UPDATE`;
      if (campaign.maxSubmissionsPerUser != null) {
        const n = await tx.submission.count({ where: { campaignId: campaign.id, userId: user.id, status: { not: "REJECTED" } } });
        if (n >= campaign.maxSubmissionsPerUser) throw Errors.validation(`You've reached this campaign's limit of ${campaign.maxSubmissionsPerUser} clips.`);
      }
      const s = await tx.submission.create({
        data: {
          campaignId: campaign.id,
          userId: user.id,
          socialAccountId: account.id,
          platform: parsed.platform,
          postUrl: parsed.canonicalUrl,
          platformPostId: parsed.platformPostId,
          status: "PENDING",
          viewsAtSubmission: video.views,
          currentViews: video.views ?? 0,
          lastViewUpdate: video.views != null ? now : null,
        },
      });
      if (video.views != null) {
        await tx.viewSnapshot.create({ data: { submissionId: s.id, views: video.views, source: isMockMode() ? "MOCK_PROVIDER" : "PLATFORM_API" } });
      }
      await tx.campaignMembership.update({ where: { id: membership.id }, data: { submittedClips: { increment: 1 } } });
      await audit({ actorId: user.id, action: "SUBMISSION_CREATED", targetType: "submission", targetId: s.id, newValue: { campaignId: campaign.id, url: s.postUrl }, ip }, tx);
      await notify(user.id, { type: "SUBMISSION_RECEIVED", title: "Clip submitted", message: `Your clip for ${campaign.name} is pending review.`, link: `/clipper/submissions/${s.id}` }, tx);
      if (elsewhere.length > 0 && (!campaign.allowCrossCampaign || elsewhere.some((e) => !e.campaign.allowCrossCampaign))) {
        await flag(
          {
            type: "CROSS_CAMPAIGN_VIDEO",
            severity: elsewhere.some((e) => e.userId !== user.id) ? "HIGH" : "MEDIUM",
            userId: user.id,
            submissionId: s.id,
            description: `Same video also submitted to: ${elsewhere.map((e) => e.campaign.name).join(", ")}.`,
          },
          tx,
        );
      }
      return s;
    }));
    return submission;
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      throw Errors.conflict("DUPLICATE_VIDEO", Messages.duplicateVideo);
    }
    throw e;
  }
}

export async function listMySubmissions(userId: string, opts: { campaignId?: string; status?: SubmissionStatus; cursor?: string; limit: number }) {
  const rows = await db.submission.findMany({
    where: { userId, ...(opts.campaignId ? { campaignId: opts.campaignId } : {}), ...(opts.status ? { status: opts.status } : {}) },
    orderBy: [{ submittedAt: "desc" }, { id: "desc" }],
    take: opts.limit + 1,
    ...(opts.cursor ? { cursor: { id: opts.cursor }, skip: 1 } : {}),
    include: { campaign: { select: { id: true, name: true } }, socialAccount: { select: { username: true } } },
  });
  const hasMore = rows.length > opts.limit;
  const items = hasMore ? rows.slice(0, opts.limit) : rows;
  return { items, nextCursor: hasMore ? items[items.length - 1]!.id : null };
}


/**
 * Campaigns the clipper took part in that are finished — ended, cancelled, or out of
 * budget — each with that clipper's own submissions (newest first).
 */
export async function listMyCompletedCampaigns(userId: string, opts: { cursor?: string; limit: number }) {
  return listMyCampaigns(userId, "completed", opts);
}

const COMPLETED: Prisma.CampaignWhereInput = { OR: [{ status: { in: ["ENDED", "CANCELLED"] } }, { budgetExhaustedAt: { not: null } }] };

/** Joined campaigns, split into still-running ("active") and finished ("completed"), with the clipper's clips. */
export async function listMyCampaigns(userId: string, kind: "active" | "completed", opts: { cursor?: string; limit: number }) {
  const rows = await db.campaignMembership.findMany({
    where: {
      userId,
      campaign: kind === "completed" ? COMPLETED : { NOT: COMPLETED },
    },
    orderBy: [{ joinedAt: "desc" }, { id: "desc" }],
    take: opts.limit + 1,
    ...(opts.cursor ? { cursor: { id: opts.cursor }, skip: 1 } : {}),
    include: {
      campaign: {
        select: {
          id: true, name: true, brandName: true, status: true, cpm: true, endDate: true, budgetExhaustedAt: true,
          imageUrl: true, category: true, totalBudget: true, usedBudget: true,
          submissions: {
            where: { userId },
            orderBy: [{ submittedAt: "desc" }, { id: "desc" }],
            include: { socialAccount: { select: { username: true } } },
          },
        },
      },
    },
  });
  const hasMore = rows.length > opts.limit;
  const items = hasMore ? rows.slice(0, opts.limit) : rows;
  return { items, nextCursor: hasMore ? items[items.length - 1]!.id : null };
}

export async function getMySubmission(userId: string, id: string) {
  const s = await db.submission.findUnique({
    where: { id },
    include: {
      campaign: { select: { id: true, name: true, cpm: true } },
      socialAccount: { select: { username: true, platform: true } },
      snapshots: { orderBy: { capturedAt: "desc" }, take: 60 },
      ledger: { orderBy: { createdAt: "desc" }, take: 50 },
    },
  });
  // Scoped to the owner: clippers cannot read each other's submissions.
  if (!s || s.userId !== userId) throw Errors.notFound("Submission");
  return s;
}

/* ── Manager review ──────────────────────────────────────────────────── */

export interface ReviewFilters {
  campaignId?: string;
  platform?: Platform;
  status?: SubmissionStatus;
  clipper?: string;
  search?: string;
  from?: Date;
  to?: Date;
  skip: number;
  take: number;
}

export async function listForReview(f: ReviewFilters) {
  await loadIntegrationConfig();
  const where: Prisma.SubmissionWhereInput = {
    ...(f.campaignId ? { campaignId: f.campaignId } : {}),
    ...(f.platform ? { platform: f.platform } : {}),
    ...(f.status ? { status: f.status } : {}),
    ...(f.clipper ? { user: { username: { contains: f.clipper, mode: "insensitive" } } } : {}),
    ...(f.search
      ? { OR: [{ postUrl: { contains: f.search, mode: "insensitive" } }, { user: { username: { contains: f.search, mode: "insensitive" } } }] }
      : {}),
    ...(f.from || f.to ? { submittedAt: { ...(f.from ? { gte: f.from } : {}), ...(f.to ? { lte: f.to } : {}) } } : {}),
  };
  const [items, total] = await Promise.all([
    db.submission.findMany({
      where,
      orderBy: [{ submittedAt: f.status === "PENDING" ? "asc" : "desc" }],
      skip: f.skip,
      take: f.take,
      include: {
        user: { select: { id: true, username: true, avatarUrl: true } },
        campaign: { select: { id: true, name: true, requirements: true, prohibitedContent: true } },
        socialAccount: { select: { username: true, profileUrl: true } },
        _count: { select: { fraudFlags: { where: { status: "OPEN" } } } },
      },
    }),
    db.submission.count({ where }),
  ]);
  return { items, total };
}

export async function approveSubmission(actorId: string, id: string, ip: string | null, opts: { views?: number | null } = {}) {
  await loadIntegrationConfig();
  const pre = await db.submission.findUnique({ where: { id }, include: { socialAccount: true } });
  if (!pre) throw Errors.notFound("Submission");
  if (pre.status !== "PENDING") throw Errors.validation(`This submission is already ${pre.status.toLowerCase()}.`);

  // Best-effort fresh view count at approval (needed for FROM_APPROVAL eligibility).
  // Staff-entered count (manager-verified platforms) takes precedence over the provider.
  let freshViews: number | null = opts.views ?? null;
  if (freshViews == null) try {
    const parsed = parseVideoUrl(pre.postUrl);
    const v = await getProvider(pre.platform).getVideo(parsed, accountRef(pre.socialAccount));
    freshViews = v.availability === "AVAILABLE" ? v.views : null;
  } catch (e) {
    logger.warn("could not refresh views at approval", { submissionId: id, error: e });
  }

  const result = await withTxRetry(() => db.$transaction(async (tx) => {
    // Lock order everywhere is campaign → membership → submission rows (same as
    // recordViewsAndAccrue), so concurrent approvals and view syncs cannot deadlock.
    await tx.$queryRaw`SELECT id FROM ${tbl("campaigns")} WHERE id = ${pre.campaignId} FOR UPDATE`;
    // Re-check status under the transaction to prevent double approval.
    const claimed = await tx.submission.updateMany({ where: { id, status: "PENDING" }, data: { status: "APPROVED" } });
    if (claimed.count === 0) throw Errors.conflict("ALREADY_REVIEWED", "This submission was already reviewed.");
    const campaign = await tx.campaign.findUniqueOrThrow({ where: { id: pre.campaignId } });
    if (isManualPlatform(pre.platform) && opts.views == null && campaign.viewEligibilityMode !== "LIFETIME") {
      throw Errors.validation("Enter the clip’s current view count (from the creator’s insights) to approve it.");
    }
    const viewsAtApproval = freshViews ?? pre.currentViews;
    const baseline = baselineFor(campaign.viewEligibilityMode, pre.viewsAtSubmission, viewsAtApproval);
    await tx.submission.update({
      where: { id },
      data: { reviewedAt: new Date(), reviewedById: actorId, viewsAtApproval, baselineViews: baseline, rejectionReason: null, rejectionNote: null },
    });
    await tx.campaignMembership.update({
      where: { campaignId_userId: { campaignId: pre.campaignId, userId: pre.userId } },
      data: { approvedClips: { increment: 1 } },
    });
    // Credit any views already eligible (e.g. LIFETIME mode) immediately.
    const accrual = await recordViewsAndAccrue(tx, id, viewsAtApproval, opts.views != null ? "MANUAL_ENTRY" : isMockMode() ? "MOCK_PROVIDER" : "PLATFORM_API");

    // Referral qualifies on the referred user's first approved clip (spec §41).
    const referral = await tx.referral.findUnique({ where: { referredUserId: pre.userId } });
    if (referral?.status === "SIGNED_UP" && referral.referrerId !== pre.userId) {
      await tx.referral.update({ where: { id: referral.id }, data: { status: "QUALIFIED", qualifiedAt: new Date() } });
      await notify(referral.referrerId, { type: "SYSTEM", title: "Referral qualified", message: "Someone you referred just had their first clip approved.", link: "/clipper/referrals" }, tx);
    }
    await audit({ actorId, action: "SUBMISSION_APPROVED", targetType: "submission", targetId: id, oldValue: { status: "PENDING" }, newValue: { status: "APPROVED", baselineViews: baseline }, ip }, tx);
    await notify(pre.userId, { type: "SUBMISSION_APPROVED", title: "Clip approved", message: `Your clip for ${campaign.name} was approved. Views are now tracked about every 8 hours.`, link: `/clipper/submissions/${id}` }, tx);
    return accrual;
  }));
  return result;
}

/**
 * Staff-recorded view count for manager-verified platforms (Instagram / TikTok without
 * API access). Goes through the same earnings engine, budget lock and ledger as automatic
 * syncs; stored as a MANUAL_ENTRY snapshot and audit-logged with the staff member.
 */
export async function recordManualViews(actorId: string, id: string, views: number, ip: string | null) {
  if (!Number.isInteger(views) || views < 0 || views > 2_000_000_000) throw Errors.validation("Enter a whole number of views.");
  const s = await db.submission.findUnique({ where: { id }, include: { campaign: { select: { name: true } } } });
  if (!s) throw Errors.notFound("Submission");
  if (s.status !== "APPROVED") throw Errors.validation("Views can only be recorded for approved clips.");
  const accrual = await withTxRetry(() =>
    db.$transaction(async (tx) => {
      const r = await recordViewsAndAccrue(tx, id, views, "MANUAL_ENTRY");
      await tx.submission.update({ where: { id }, data: { lastSyncStatus: "OK", lastSyncError: null, lastSuccessfulSync: new Date() } });
      await audit(
        { actorId, action: "VIEWS_RECORDED", targetType: "submission", targetId: id, oldValue: { views: s.currentViews }, newValue: { views, creditedViews: r.creditedViews, amount: r.amount }, ip },
        tx,
      );
      return r;
    }),
  );
  await maybeNotifyEarnings(s.userId, accrual.amount, accrual.creditedViews, s.campaign.name);
  return accrual;
}

export async function rejectSubmission(actorId: string, id: string, reason: RejectionReason, note: string | null, ip: string | null) {
  if (reason === "OTHER" && !note?.trim()) throw Errors.validation("Please describe the reason when choosing “Other”.");
  const s = await db.submission.findUnique({ where: { id }, include: { campaign: { select: { name: true } } } });
  if (!s) throw Errors.notFound("Submission");
  await db.$transaction(async (tx) => {
    const claimed = await tx.submission.updateMany({
      where: { id, status: "PENDING" },
      data: { status: "REJECTED", reviewedAt: new Date(), reviewedById: actorId, rejectionReason: reason, rejectionNote: note?.trim() || null },
    });
    if (claimed.count === 0) throw Errors.conflict("ALREADY_REVIEWED", "This submission was already reviewed.");
    await audit({ actorId, action: "SUBMISSION_REJECTED", targetType: "submission", targetId: id, oldValue: { status: s.status }, newValue: { status: "REJECTED", reason, note }, ip }, tx);
    await notify(s.userId, {
      type: "SUBMISSION_REJECTED",
      title: "Clip rejected",
      message: `Your clip for ${s.campaign.name} was rejected: ${REJECTION_LABEL[reason]}${note ? ` — ${note}` : ""}.`,
      link: `/clipper/submissions/${id}`,
    }, tx);
  });
  // Repeated rejections → flag for review (never an automatic ban).
  const recent = await db.submission.count({
    where: { userId: s.userId, status: "REJECTED", reviewedAt: { gte: new Date(Date.now() - 7 * 86_400_000) } },
  });
  if (recent >= 5) {
    await flag({ type: "REPEATED_REJECTIONS", severity: "LOW", userId: s.userId, description: `${recent} rejected submissions in the last 7 days.` });
  }
}

export const REJECTION_LABEL: Record<RejectionReason, string> = {
  REQUIREMENT_NOT_FOLLOWED: "Campaign requirement not followed",
  WRONG_ACCOUNT: "Wrong account",
  WRONG_CONTENT: "Wrong content",
  DUPLICATE: "Duplicate",
  LOW_QUALITY: "Low quality",
  PROHIBITED_CONTENT: "Prohibited content",
  COPYRIGHT_ISSUE: "Copyright issue",
  INCORRECT_PLATFORM: "Incorrect platform",
  OTHER: "Other",
};
