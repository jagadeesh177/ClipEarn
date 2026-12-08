import { Wallet } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { PayoutMethodForm, RequestPayoutButton } from "@/components/clipper/payout-controls";
import { Card, CardHeader, EmptyState, PageHeader, Progress, StatCard, StatusBadge, Table, Td, Th } from "@/components/ui/primitives";
import { date, dateTime, num, usd } from "@/lib/format";
import { requirePageUser } from "@/server/auth/guards";
import { db } from "@/server/db";
import { getBalance, listLedger } from "@/server/services/earnings";
import { listMyPayouts, maskDestination } from "@/server/services/payouts";
import { getSettings } from "@/server/services/settings";

export const metadata: Metadata = { title: "Earnings" };

export default async function EarningsPage() {
  const user = await requirePageUser();
  const [b, ledger, payouts, settings, me, activeCampaigns] = await Promise.all([
    getBalance(user.id),
    listLedger(user.id, undefined, 25),
    listMyPayouts(user.id),
    getSettings(),
    db.user.findUniqueOrThrow({ where: { id: user.id }, select: { payoutMethod: true, payoutDestinationEncrypted: true } }),
    db.campaignMembership.count({ where: { userId: user.id, campaign: { status: "ACTIVE" } } }),
  ]);
  const totalViews = b.perCampaign.reduce((a, c) => a + c.eligibleViews, 0);
  const canRequest = user.status === "ACTIVE" && !!me.payoutMethod && b.availableNet.gte(b.minimumPayoutUsd) && !payouts.some((p) => p.status === "PENDING" || p.status === "PROCESSING");

  return (
    <>
      <PageHeader title="Earnings" description="All figures are calculated by ClipEarn from your approved clips' eligible views." />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total expected" value={usd(b.totalExpected.toString())} hint="All accrued gross earnings" />
        <StatCard label="Paid out" value={usd(b.paidOutNet.toString())} hint={b.inFlightNet.gt(0) ? `${usd(b.inFlightNet.toString())} in progress` : undefined} />
        <StatCard label="Remaining payout" value={usd(b.availableNet.toString())} hint="Available to withdraw (net of fee)" />
        <StatCard label="Pending approval" value={usd(b.locked.toString())} hint="Locked until campaign view thresholds are met" />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="Summary" />
          <dl className="grid grid-cols-2 gap-4 p-5 text-sm md:grid-cols-3">
            <Row label="Gross earnings" value={usd(b.grossEarnings.toString())} />
            <Row label={`Platform fee (${b.feePercent}%)`} value={`−${usd(b.platformFee.toString())}`} />
            <Row label="Net earnings" value={usd(b.netEarnings.toString())} accent />
            <Row label="Total views" value={num(totalViews)} />
            <Row label="Active campaigns" value={num(activeCampaigns)} />
            <Row label="Minimum payout" value={usd(String(b.minimumPayoutUsd))} />
          </dl>
          <div className="border-t border-border p-5">
            <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted">By campaign</p>
            {b.perCampaign.length === 0 ? (
              <p className="text-sm text-muted">Join a campaign to start earning.</p>
            ) : (
              <ul className="space-y-4">
                {b.perCampaign.map((c) => (
                  <li key={c.campaign.id}>
                    <div className="flex justify-between text-sm">
                      <Link href={`/clipper/campaigns/${c.campaign.id}`} className="hover:text-brand">{c.campaign.name}</Link>
                      <span className="tabular">{usd(c.grossEarnings.toString())}</span>
                    </div>
                    <Progress className="mt-1.5" value={c.progress.percent} />
                    <p className="tabular mt-1 text-xs text-muted">
                      {c.progress.reached ? "Unlocked for payout" : `${num(c.progress.current)} / ${num(c.progress.required)} approved views required for payout`}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Card>

        <Card>
          <CardHeader title="Withdraw" />
          <div className="space-y-5 p-5">
            <PayoutMethodForm methods={settings.payoutMethods} current={me.payoutMethod} masked={maskDestination(me.payoutDestinationEncrypted)} />
            <div className="border-t border-border pt-5">
              <p className="text-sm text-muted">Available now</p>
              <p className="tabular text-3xl font-semibold text-brand">{usd(b.availableNet.toString())}</p>
              <p className="mt-1 text-xs text-muted">{usd(b.availableGross.toString())} gross − {usd(b.availableFee.toString())} fee</p>
              <div className="mt-4">
                <RequestPayoutButton disabled={!canRequest} label={`Request ${usd(b.availableNet.toString())} payout`} />
              </div>
              {!me.payoutMethod && <p className="mt-2 text-xs text-muted">Add a payout method first.</p>}
              {me.payoutMethod && b.availableNet.lt(b.minimumPayoutUsd) && (
                <p className="mt-2 text-xs text-muted">The minimum payout is {usd(String(b.minimumPayoutUsd))}.</p>
              )}
              {payouts.some((p) => p.status === "PENDING" || p.status === "PROCESSING") && (
                <p className="mt-2 text-xs text-muted">You already have a payout in progress.</p>
              )}
            </div>
          </div>
        </Card>
      </div>

      <Card className="mt-6">
        <CardHeader title="Payout history" />
        {payouts.length === 0 ? (
          <EmptyState icon={<Wallet size={22} />} title="No payouts yet" description="Payouts you request will appear here with their status and transaction reference." />
        ) : (
          <Table>
            <thead><tr><Th>Requested</Th><Th className="text-right">Amount</Th><Th>Method</Th><Th>Status</Th><Th>Transaction</Th><Th>Processed</Th></tr></thead>
            <tbody>
              {payouts.map((p) => (
                <tr key={p.id}>
                  <Td>{date(p.requestedAt)}</Td>
                  <Td className="tabular text-right">{usd(p.amount.toString())}</Td>
                  <Td>{p.method}</Td>
                  <Td><StatusBadge status={p.status} />{p.failureReason && <p className="mt-1 text-xs text-bad">{p.failureReason}</p>}</Td>
                  <Td className="font-mono text-xs">{p.transactionId ?? "—"}</Td>
                  <Td>{date(p.processedAt)}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>

      <Card className="mt-6">
        <CardHeader title="Earnings ledger" description="Append-only record of every credit." />
        {ledger.items.length === 0 ? (
          <EmptyState title="No earnings yet" description="Credits appear here as views on approved clips are synced." />
        ) : (
          <Table>
            <thead><tr><Th>When</Th><Th>Campaign</Th><Th className="text-right">Views</Th><Th className="text-right">CPM</Th><Th className="text-right">Amount</Th></tr></thead>
            <tbody>
              {ledger.items.map((l) => (
                <tr key={l.id}>
                  <Td>{dateTime(l.createdAt)}</Td>
                  <Td>{l.campaign.name}</Td>
                  <Td className="tabular text-right">{num(l.views)}</Td>
                  <Td className="tabular text-right">{usd(l.ratePer1000.toString())}</Td>
                  <Td className="tabular text-right text-brand">{usd(l.amount.toString())}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
    </>
  );
}

function Row({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <div>
      <dt className="text-xs text-muted">{label}</dt>
      <dd className={`tabular mt-1 text-lg font-semibold ${accent ? "text-brand" : ""}`}>{value}</dd>
    </div>
  );
}
