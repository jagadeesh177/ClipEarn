import { Prisma } from "@prisma/client";
import { db, tbl } from "@/server/db";

/**
 * Campaign leaderboard (spec §37): ranked by ELIGIBLE views only — never raw or unapproved views.
 * Reads the denormalised membership aggregates (indexed on campaign_id, eligible_views DESC).
 */
export async function campaignLeaderboard(campaignId: string, skip: number, take: number) {
  const where: Prisma.CampaignMembershipWhereInput = { campaignId, OR: [{ eligibleViews: { gt: 0 } }, { approvedClips: { gt: 0 } }] };
  const [rows, total] = await Promise.all([
    db.campaignMembership.findMany({
      where,
      orderBy: [{ eligibleViews: "desc" }, { joinedAt: "asc" }],
      skip,
      take,
      select: { userId: true, eligibleViews: true, grossEarnings: true, approvedClips: true, user: { select: { username: true, avatarUrl: true } } },
    }),
    db.campaignMembership.count({ where }),
  ]);
  return {
    total,
    items: rows.map((r, i) => ({
      rank: skip + i + 1,
      userId: r.userId,
      username: r.user.username,
      avatarUrl: r.user.avatarUrl,
      views: r.eligibleViews,
      clips: r.approvedClips,
      earnings: r.grossEarnings,
    })),
  };
}

export type GlobalMetric = "views" | "earnings" | "clips";

/** Global leaderboard over a time window, computed from the ledger (eligible views credited in-period). */
export async function globalLeaderboard(metric: GlobalMetric, days: number | null, take = 50) {
  const since = days ? new Date(Date.now() - days * 86_400_000) : new Date(0);
  const rows = await db.$queryRaw<{ user_id: string; username: string; avatar_url: string | null; views: bigint; earnings: Prisma.Decimal; clips: bigint }[]>`
    WITH l AS (
      SELECT user_id, SUM(views)::bigint AS views, SUM(amount) AS earnings
        FROM ${tbl("earnings_ledger")} WHERE created_at >= ${since} GROUP BY user_id
    ), c AS (
      SELECT user_id, COUNT(*)::bigint AS clips
        FROM ${tbl("submissions")} WHERE status = 'APPROVED' AND reviewed_at >= ${since} GROUP BY user_id
    )
    SELECT u.id AS user_id, u.username, u.avatar_url,
           COALESCE(l.views, 0)::bigint AS views,
           COALESCE(l.earnings, 0) AS earnings,
           COALESCE(c.clips, 0)::bigint AS clips
      FROM ${tbl("users")} u
      LEFT JOIN l ON l.user_id = u.id
      LEFT JOIN c ON c.user_id = u.id
     WHERE u.role = 'CLIPPER' AND u.status <> 'BANNED' AND (l.user_id IS NOT NULL OR c.user_id IS NOT NULL)
     ORDER BY ${metric === "earnings" ? Prisma.sql`earnings` : metric === "clips" ? Prisma.sql`clips` : Prisma.sql`views`} DESC, u.id
     LIMIT ${take}`;
  return rows.map((r, i) => ({
    rank: i + 1,
    userId: r.user_id,
    username: r.username,
    avatarUrl: r.avatar_url,
    views: Number(r.views),
    earnings: new Prisma.Decimal(r.earnings ?? 0),
    clips: Number(r.clips),
  }));
}

/**
 * update-leaderboards job: recomputes membership aggregates from source rows so the
 * denormalised numbers can never drift from the ledger.
 */
export async function reconcileMembershipAggregates() {
  return db.$executeRaw`
    UPDATE ${tbl("campaign_memberships")} m SET
      eligible_views  = COALESCE(s.eligible, 0),
      gross_earnings  = COALESCE(l.amount, 0),
      submitted_clips = COALESCE(s.submitted, 0),
      approved_clips  = COALESCE(s.approved, 0)
    FROM ${tbl("campaign_memberships")} mm
    LEFT JOIN (
      SELECT campaign_id, user_id,
             SUM(eligible_views) FILTER (WHERE status = 'APPROVED') AS eligible,
             COUNT(*) AS submitted,
             COUNT(*) FILTER (WHERE status = 'APPROVED') AS approved
        FROM ${tbl("submissions")} GROUP BY campaign_id, user_id
    ) s ON s.campaign_id = mm.campaign_id AND s.user_id = mm.user_id
    LEFT JOIN (
      SELECT campaign_id, user_id, SUM(amount) AS amount FROM ${tbl("earnings_ledger")} GROUP BY campaign_id, user_id
    ) l ON l.campaign_id = mm.campaign_id AND l.user_id = mm.user_id
    WHERE m.id = mm.id`;
}
