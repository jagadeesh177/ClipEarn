import { Prisma } from "@prisma/client";
import { payoutProgress } from "@/server/domain/earnings-engine";
import { D } from "@/server/domain/money";
import { db, tbl } from "@/server/db";
import { dailySeries } from "./earnings";

export async function clipperDashboard(userId: string, days: number) {
  const [total, approved, earnings, active, series] = await Promise.all([
    db.submission.count({ where: { userId } }),
    db.submission.count({ where: { userId, status: "APPROVED" } }),
    db.campaignMembership.aggregate({ where: { userId }, _sum: { grossEarnings: true, eligibleViews: true } }),
    db.campaignMembership.count({ where: { userId, campaign: { status: "ACTIVE" } } }),
    dailySeries({ userId }, days),
  ]);
  return {
    totalSubmissions: total,
    approved,
    totalEarnings: D(earnings._sum.grossEarnings),
    totalViews: earnings._sum.eligibleViews ?? 0,
    activeCampaigns: active,
    series,
  };
}

/** "My Stats" for one campaign (spec §35). */
export async function myCampaignStats(userId: string, campaignId: string, minimumViewsForPayout: number) {
  const m = await db.campaignMembership.findUnique({ where: { campaignId_userId: { campaignId, userId } } });
  const views = m?.eligibleViews ?? 0;
  return {
    joined: !!m,
    totalViews: views,
    totalEarnings: D(m?.grossEarnings),
    clipsSubmitted: m?.submittedClips ?? 0,
    approved: m?.approvedClips ?? 0,
    progress: payoutProgress(views, minimumViewsForPayout),
  };
}

export async function managerOverview() {
  const [activeCampaigns, clippers, submissions, pending, views, earnings, payouts] = await Promise.all([
    db.campaign.count({ where: { status: "ACTIVE" } }),
    db.user.count({ where: { role: "CLIPPER" } }),
    db.submission.count(),
    db.submission.count({ where: { status: "PENDING" } }),
    db.submission.aggregate({ where: { status: "APPROVED" }, _sum: { eligibleViews: true, currentViews: true } }),
    db.campaign.aggregate({ _sum: { usedBudget: true } }),
    db.payout.aggregate({ where: { status: { in: ["PENDING", "PROCESSING"] } }, _sum: { amount: true }, _count: { _all: true } }),
  ]);
  return {
    activeCampaigns,
    totalClippers: clippers,
    totalSubmissions: submissions,
    pendingReviews: pending,
    totalViews: views._sum.currentViews ?? 0,
    eligibleViews: views._sum.eligibleViews ?? 0,
    totalEarnings: D(earnings._sum.usedBudget),
    pendingPayouts: D(payouts._sum.amount),
    pendingPayoutCount: payouts._count._all,
  };
}

/** Campaign analytics for managers (spec §46) — also the basis for a future brand portal (spec §75). */
export async function campaignAnalytics(campaignId: string, days = 30) {
  const [c, byStatus, viewAgg, activeClippers, earningsSeries, subsSeries, platformRows] = await Promise.all([
    db.campaign.findUniqueOrThrow({ where: { id: campaignId } }),
    db.submission.groupBy({ by: ["status"], where: { campaignId }, _count: { _all: true } }),
    db.submission.aggregate({ where: { campaignId, status: "APPROVED" }, _sum: { currentViews: true, eligibleViews: true }, _count: { _all: true } }),
    db.campaignMembership.count({ where: { campaignId, OR: [{ submittedClips: { gt: 0 } }] } }),
    dailySeries({ campaignId }, days),
    db.$queryRaw<{ day: Date; n: bigint }[]>`
      SELECT date_trunc('day', submitted_at) AS day, COUNT(*)::bigint AS n
        FROM ${tbl("submissions")} WHERE campaign_id = ${campaignId} AND submitted_at >= ${new Date(Date.now() - days * 86_400_000)}
       GROUP BY 1 ORDER BY 1`,
    db.submission.groupBy({ by: ["platform"], where: { campaignId, status: "APPROVED" }, _sum: { eligibleViews: true }, _count: { _all: true } }),
  ]);
  const count = (s: string) => byStatus.find((b) => b.status === s)?._count._all ?? 0;
  const approvedCount = viewAgg._count._all;
  const eligible = viewAgg._sum.eligibleViews ?? 0;
  const subsByDay = new Map(subsSeries.map((r) => [new Date(r.day).toISOString().slice(0, 10), Number(r.n)]));
  return {
    budget: c.totalBudget,
    used: c.usedBudget,
    remaining: c.totalBudget.sub(c.usedBudget),
    totalViews: viewAgg._sum.currentViews ?? 0,
    eligibleViews: eligible,
    totalSubmissions: byStatus.reduce((a, b) => a + b._count._all, 0),
    pending: count("PENDING"),
    approved: count("APPROVED"),
    rejected: count("REJECTED"),
    activeClippers,
    totalEarnings: c.usedBudget,
    avgViewsPerClip: approvedCount ? Math.round(eligible / approvedCount) : 0,
    avgEarningsPerClip: approvedCount ? c.usedBudget.div(approvedCount) : new Prisma.Decimal(0),
    costPerView: eligible ? c.usedBudget.div(eligible) : new Prisma.Decimal(0),
    platforms: platformRows.map((p) => ({ platform: p.platform, clips: p._count._all, views: p._sum.eligibleViews ?? 0 })),
    series: earningsSeries.map((d) => ({ ...d, submissions: subsByDay.get(d.date) ?? 0 })),
  };
}
