import { Prisma, type SnapshotSource } from "@prisma/client";
import { computeAccrual, payoutProgress } from "@/server/domain/earnings-engine";
import { applyFee, D, formatUsd, toCentsFloor } from "@/server/domain/money";
import { db, type DbOrTx, type Tx, tbl } from "@/server/db";
import { notify, notifyStaff, recentlyNotified } from "./notifications";
import { getSettings } from "./settings";

/**
 * Records a new view observation for a submission and credits any newly
 * eligible views. MUST run inside a transaction.
 *
 * Concurrency: the campaign row is locked (SELECT … FOR UPDATE) for the whole
 * accrual, so two workers can never both spend the last dollars of a budget.
 */
export async function recordViewsAndAccrue(
  tx: Tx,
  submissionId: string,
  views: number,
  source: SnapshotSource,
  at: Date = new Date(),
  opts: { holdAccrual?: boolean } = {},
) {
  const head = await tx.submission.findUniqueOrThrow({ where: { id: submissionId }, select: { campaignId: true } });
  await tx.$queryRaw`SELECT id FROM ${tbl("campaigns")} WHERE id = ${head.campaignId} FOR UPDATE`;

  const sub = await tx.submission.findUniqueOrThrow({ where: { id: submissionId } });
  const campaign = await tx.campaign.findUniqueOrThrow({ where: { id: sub.campaignId } });

  await tx.viewSnapshot.create({ data: { submissionId, views, capturedAt: at, source } });
  await tx.submission.update({ where: { id: submissionId }, data: { currentViews: views, lastViewUpdate: at } });

  // Earnings only accrue while the campaign is ACTIVE and the video is available.
  const canAccrue =
    !opts.holdAccrual && campaign.status === "ACTIVE" && sub.status === "APPROVED" && sub.availability === "AVAILABLE";
  if (!canAccrue) return { creditedViews: 0, amount: D(0) };

  const result = computeAccrual({
    status: sub.status,
    currentViews: views,
    baselineViews: sub.baselineViews,
    previousEligibleViews: sub.eligibleViews,
    maxViewsPerClip: campaign.maximumViewsPerClip,
    cpm: campaign.cpm,
    campaignRemainingBudget: campaign.totalBudget.sub(campaign.usedBudget),
  });

  if (result.creditedViews > 0) {
    await tx.earningsLedger.create({
      data: {
        userId: sub.userId,
        campaignId: sub.campaignId,
        submissionId: sub.id,
        eventType: "VIEW_EARNINGS",
        views: result.creditedViews,
        ratePer1000: campaign.cpm, // the rate in force *now* is frozen on this row
        amount: result.amount,
      },
    });
    await tx.submission.update({
      where: { id: sub.id },
      data: { eligibleViews: result.eligibleViews, currentEarnings: { increment: result.amount } },
    });
    const membershipBefore = await tx.campaignMembership.findUniqueOrThrow({
      where: { campaignId_userId: { campaignId: sub.campaignId, userId: sub.userId } },
    });
    await tx.campaignMembership.update({
      where: { id: membershipBefore.id },
      data: { eligibleViews: { increment: result.creditedViews }, grossEarnings: { increment: result.amount } },
    });
    const used = campaign.usedBudget.add(result.amount);
    await tx.campaign.update({ where: { id: campaign.id }, data: { usedBudget: used } });

    // Crossing the campaign's minimum payout threshold.
    const before = payoutProgress(membershipBefore.eligibleViews, campaign.minimumViewsForPayout);
    const after = payoutProgress(membershipBefore.eligibleViews + result.creditedViews, campaign.minimumViewsForPayout);
    if (!before.reached && after.reached) {
      await notify(
        sub.userId,
        {
          type: "PAYOUT_AVAILABLE",
          title: "Earnings unlocked",
          message: `You reached ${campaign.minimumViewsForPayout.toLocaleString("en-US")} approved views on ${campaign.name}. Your earnings there are now available for payout.`,
          link: "/clipper/earnings",
        },
        tx,
      );
    }

    // ~90% budget warning (once).
    if (!campaign.budgetWarningSentAt && used.gte(campaign.totalBudget.mul(0.9))) {
      await tx.campaign.update({ where: { id: campaign.id }, data: { budgetWarningSentAt: new Date() } });
      await notifyStaff(
        { type: "CAMPAIGN_BUDGET_LOW", title: `${campaign.name}: 90% of budget used`, message: `${formatUsd(used)} of ${formatUsd(campaign.totalBudget)} used.`, link: `/manager/campaigns/${campaign.id}` },
        { alsoUserId: campaign.createdById },
        tx,
      );
    }
  }

  if (result.budgetExhausted && !campaign.budgetExhaustedAt) {
    await tx.campaign.update({ where: { id: campaign.id }, data: { budgetExhaustedAt: new Date() } });
    await notifyStaff(
      { type: "CAMPAIGN_BUDGET_EXHAUSTED", title: `${campaign.name}: budget exhausted`, message: "No further earnings will be generated until the budget is increased.", link: `/manager/campaigns/${campaign.id}` },
      { alsoUserId: campaign.createdById },
      tx,
    );
  }

  return { creditedViews: result.creditedViews, amount: result.amount };
}

/** Sends at most one "earnings updated" notification per user per 8h. */
export async function maybeNotifyEarnings(userId: string, amount: Prisma.Decimal, views: number, campaignName: string) {
  if (amount.lte(0) || (await recentlyNotified(userId, "EARNINGS_UPDATED", 8))) return;
  await notify(userId, {
    type: "EARNINGS_UPDATED",
    title: "Earnings updated",
    message: `+${formatUsd(amount)} from ${views.toLocaleString("en-US")} new eligible views on ${campaignName}.`,
    link: "/clipper/earnings",
  });
}

/* ── Read models ─────────────────────────────────────────────────────── */

/**
 * Clipper balance (spec §38–§40). Everything is derived from the ledger and payouts tables:
 *  - totalExpected:   all accrued gross earnings
 *  - locked:          gross earnings in campaigns where the minimum-payout threshold isn't reached yet
 *  - releasedGross:   gross earnings that have unlocked
 *  - reservedGross:   gross covered by payouts that are PENDING / PROCESSING / PAID
 *  - availableGross:  releasedGross − reservedGross (what a new payout request would cover)
 */
export async function getBalance(userId: string, client: DbOrTx = db) {
  const [memberships, payouts, settings] = await Promise.all([
    client.campaignMembership.findMany({
      where: { userId },
      include: { campaign: { select: { id: true, name: true, minimumViewsForPayout: true, status: true, cpm: true } } },
    }),
    client.payout.groupBy({ by: ["status"], where: { userId }, _sum: { amount: true, grossAmount: true } }),
    getSettings(client),
  ]);

  let totalExpected = D(0);
  let released = D(0);
  const perCampaign = memberships.map((m) => {
    const progress = payoutProgress(m.eligibleViews, m.campaign.minimumViewsForPayout);
    totalExpected = totalExpected.add(m.grossEarnings);
    if (progress.reached) released = released.add(m.grossEarnings);
    return { campaign: m.campaign, eligibleViews: m.eligibleViews, grossEarnings: m.grossEarnings, progress };
  });

  const sum = (statuses: string[], field: "amount" | "grossAmount") =>
    payouts.filter((p) => statuses.includes(p.status)).reduce((acc, p) => acc.add(D(p._sum[field])), D(0));

  const reservedGross = sum(["PENDING", "PROCESSING", "PAID"], "grossAmount");
  const availableGross = Prisma.Decimal.max(D(0), toCentsFloor(released.sub(reservedGross)));
  const availableSplit = applyFee(availableGross, settings.platformFeePercent);
  const totalSplit = applyFee(totalExpected, settings.platformFeePercent);

  return {
    feePercent: settings.platformFeePercent,
    minimumPayoutUsd: settings.minimumPayoutUsd,
    totalExpected,
    locked: totalExpected.sub(released),
    released,
    paidOutNet: sum(["PAID"], "amount"),
    inFlightNet: sum(["PENDING", "PROCESSING"], "amount"),
    availableGross,
    availableNet: availableSplit.net,
    availableFee: availableSplit.fee,
    grossEarnings: totalSplit.gross,
    platformFee: totalSplit.fee,
    netEarnings: totalSplit.net,
    perCampaign,
  };
}

export async function listLedger(userId: string, cursor: string | undefined, limit: number) {
  const rows = await db.earningsLedger.findMany({
    where: { userId },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: limit + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    include: { campaign: { select: { name: true } }, submission: { select: { platform: true, postUrl: true } } },
  });
  const hasMore = rows.length > limit;
  const items = hasMore ? rows.slice(0, limit) : rows;
  return { items, nextCursor: hasMore ? items[items.length - 1]!.id : null };
}

/** Daily earnings + newly eligible views from the ledger (UTC days). */
export async function dailySeries(filter: { userId?: string; campaignId?: string }, days: number) {
  const since = new Date(Date.now() - days * 86_400_000);
  const rows = await db.$queryRaw<{ day: Date; amount: Prisma.Decimal | null; views: bigint | null }[]>`
    SELECT date_trunc('day', created_at) AS day, -- Prisma stores naive UTC timestamps
           SUM(amount) AS amount,
           SUM(views)::bigint AS views
      FROM ${tbl("earnings_ledger")}
     WHERE created_at >= ${since}
       ${filter.userId ? Prisma.sql`AND user_id = ${filter.userId}` : Prisma.empty}
       ${filter.campaignId ? Prisma.sql`AND campaign_id = ${filter.campaignId}` : Prisma.empty}
     GROUP BY 1
     ORDER BY 1`;
  const byDay = new Map(rows.map((r) => [new Date(r.day).toISOString().slice(0, 10), r]));
  const out: { date: string; earnings: number; views: number }[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(Date.now() - i * 86_400_000).toISOString().slice(0, 10);
    const r = byDay.get(d);
    // Chart values only — converted to numbers for display after exact SQL aggregation.
    out.push({ date: d, earnings: r?.amount ? Number(D(r.amount).toFixed(2)) : 0, views: Number(r?.views ?? 0) });
  }
  return out;
}
