import { db, tbl } from "@/server/db";
import { logger } from "@/server/logger";
import { flag } from "@/server/services/fraud";
import { notify, notifyStaff } from "@/server/services/notifications";

/** expire-campaigns: ACTIVE/PAUSED campaigns past their end date become ENDED. */
export async function expireCampaigns() {
  const due = await db.campaign.findMany({
    where: { status: { in: ["ACTIVE", "PAUSED"] }, endDate: { lt: new Date() } },
    select: { id: true, name: true, createdById: true, status: true },
  });
  for (const c of due) {
    await db.$transaction(async (tx) => {
      await tx.campaign.update({ where: { id: c.id }, data: { status: "ENDED" } });
      await tx.auditLog.create({
        data: { actorId: null, action: "CAMPAIGN_STATUS_CHANGED", targetType: "campaign", targetId: c.id, oldValue: { status: c.status }, newValue: { status: "ENDED", reason: "end_date_passed" } },
      });
      await notifyStaff({ type: "SYSTEM", title: `${c.name} ended`, message: "The campaign reached its end date.", link: `/manager/campaigns/${c.id}` }, { alsoUserId: c.createdById }, tx);
    });
  }
  return { ended: due.length };
}

/** send-notifications: "campaign ending" heads-up to members 48h before the end date (once). */
export async function campaignEndingNotices() {
  const soon = new Date(Date.now() + 48 * 3_600_000);
  const campaigns = await db.campaign.findMany({
    where: { status: "ACTIVE", endDate: { gt: new Date(), lte: soon }, endingNoticeSentAt: null },
    select: { id: true, name: true, endDate: true },
  });
  for (const c of campaigns) {
    const members = await db.campaignMembership.findMany({ where: { campaignId: c.id, status: "ACTIVE" }, select: { userId: true } });
    await db.$transaction(async (tx) => {
      await tx.campaign.update({ where: { id: c.id }, data: { endingNoticeSentAt: new Date() } });
      for (const m of members) {
        await notify(m.userId, { type: "CAMPAIGN_ENDING", title: `${c.name} ends soon`, message: `Submissions close ${c.endDate!.toUTCString()}.`, link: `/clipper/campaigns/${c.id}` }, tx);
      }
    });
  }
  return { campaigns: campaigns.length };
}

/** check-campaign-budgets: safety net that flags/pauses earning on exhausted budgets. */
export async function checkCampaignBudgets() {
  const exhausted = await db.$queryRaw<{ id: string; name: string; created_by: string }[]>`
    SELECT id, name, created_by FROM ${tbl("campaigns")}
     WHERE status = 'ACTIVE' AND used_budget >= total_budget AND budget_exhausted_at IS NULL`;
  for (const c of exhausted) {
    await db.campaign.update({ where: { id: c.id }, data: { budgetExhaustedAt: new Date() } });
    await notifyStaff({ type: "CAMPAIGN_BUDGET_EXHAUSTED", title: `${c.name}: budget exhausted`, message: "No further earnings will be generated.", link: `/manager/campaigns/${c.id}` }, { alsoUserId: c.created_by });
  }
  // Integrity check: used budget must equal the ledger total. Any mismatch is a critical alert.
  const drift = await db.$queryRaw<{ id: string; name: string; used: string; ledger: string }[]>`
    SELECT c.id, c.name, c.used_budget::text AS used, COALESCE(SUM(l.amount), 0)::text AS ledger
      FROM ${tbl("campaigns")} c LEFT JOIN ${tbl("earnings_ledger")} l ON l.campaign_id = c.id
     GROUP BY c.id HAVING c.used_budget <> COALESCE(SUM(l.amount), 0)`;
  for (const d of drift) {
    logger.error("campaign budget/ledger mismatch", { campaignId: d.id, used: d.used, ledger: d.ledger });
    await notifyStaff({ type: "SYSTEM", title: "Ledger mismatch", message: `${d.name}: used budget ${d.used} ≠ ledger ${d.ledger}. Investigate before paying out.`, link: `/manager/campaigns/${d.id}` });
  }
  return { exhausted: exhausted.length, drift: drift.length };
}

/** detect-suspicious-activity: cross-account signals that are cheap to compute in SQL. */
export async function detectSuspiciousActivity() {
  // Same platform account attempted by several ClipEarn users.
  const shared = await db.$queryRaw<{ platform: string; platform_user_id: string; users: string[] }[]>`
    SELECT platform::text, platform_user_id, array_agg(DISTINCT user_id) AS users
      FROM ${tbl("social_accounts")}
     WHERE verification_status IN ('PENDING','VERIFIED')
     GROUP BY platform, platform_user_id HAVING COUNT(DISTINCT user_id) > 1`;
  for (const s of shared) {
    for (const userId of s.users) {
      await flag({ type: "SHARED_SOCIAL_ACCOUNT", severity: "MEDIUM", userId, description: `${s.platform} account ${s.platform_user_id} is linked by ${s.users.length} users.` });
    }
  }
  // Same video submitted by different users (any campaign).
  const dupes = await db.$queryRaw<{ platform: string; platform_post_id: string; users: string[] }[]>`
    SELECT platform::text, platform_post_id, array_agg(DISTINCT user_id) AS users
      FROM ${tbl("submissions")} GROUP BY platform, platform_post_id HAVING COUNT(DISTINCT user_id) > 1`;
  for (const d of dupes) {
    for (const userId of d.users) {
      await flag({ type: "DUPLICATE_VIDEO", severity: "HIGH", userId, description: `${d.platform} video ${d.platform_post_id} was submitted by ${d.users.length} different users.` });
    }
  }
  return { sharedAccounts: shared.length, duplicateVideos: dupes.length };
}

/** Housekeeping: expired sessions. */
export async function purgeExpiredSessions() {
  const { count } = await db.session.deleteMany({ where: { expiresAt: { lt: new Date() } } });
  return { purged: count };
}
