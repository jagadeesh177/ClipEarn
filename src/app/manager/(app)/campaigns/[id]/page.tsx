import { Download, Pencil } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionButton } from "@/components/actions";
import { PerformanceChart } from "@/components/charts/performance-chart";
import { LeaderboardTable } from "@/components/leaderboard-table";
import { PlatformChip } from "@/components/ui/platform";
import { Card, CardHeader, LinkButton, PageHeader, Progress, StatCard, StatusBadge, Table, Td, Th, buttonClass } from "@/components/ui/primitives";
import { dateTime, num, usd } from "@/lib/format";
import { ELIGIBILITY_LABEL, PLATFORM_NAME } from "@/lib/labels";
import { db } from "@/server/db";
import { AppError } from "@/server/errors";
import { getCampaign } from "@/server/services/campaigns";
import { campaignLeaderboard } from "@/server/services/leaderboard";
import { campaignAnalytics } from "@/server/services/stats";

export const metadata: Metadata = { title: "Campaign" };

const ACTIONS: Record<string, { action: string; label: string; variant: "primary" | "secondary" | "danger"; confirm?: string }[]> = {
  DRAFT: [{ action: "publish", label: "Publish Campaign", variant: "primary" }, { action: "cancel", label: "Cancel", variant: "danger", confirm: "Cancel this draft?" }],
  ACTIVE: [{ action: "pause", label: "Pause Campaign", variant: "secondary" }, { action: "end", label: "End Campaign", variant: "danger", confirm: "End this campaign? Submissions close and earning stops." }],
  PAUSED: [{ action: "resume", label: "Resume", variant: "primary" }, { action: "end", label: "End Campaign", variant: "danger", confirm: "End this campaign?" }],
  ENDED: [],
  CANCELLED: [],
};

export default async function ManagerCampaign({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const campaign = await getCampaign(id, { staff: true }).catch((e) => {
    if (e instanceof AppError && e.status === 404) notFound();
    throw e;
  });
  const [a, board, rates] = await Promise.all([
    campaignAnalytics(id, 30),
    campaignLeaderboard(id, 0, 10),
    db.campaignRateVersion.findMany({ where: { campaignId: id }, orderBy: { effectiveFrom: "desc" }, include: { createdBy: { select: { username: true } } } }),
  ]);
  const pct = a.budget.gt(0) ? a.used.div(a.budget).mul(100).toNumber() : 0;

  return (
    <>
      <PageHeader
        title={<span className="flex flex-wrap items-center gap-3">{campaign.name} <StatusBadge status={campaign.status} /></span>}
        description={`${campaign.brandName} · ${usd(campaign.cpm.toString())} CPM · ${ELIGIBILITY_LABEL[campaign.viewEligibilityMode]}`}
        action={
          <div className="flex flex-wrap gap-2">
            {ACTIONS[campaign.status]!.map((x) => (
              <ActionButton key={x.action} endpoint={`/api/manager/campaigns/${id}/status`} body={{ action: x.action }} success={({ publish: "Campaign published", pause: "Campaign paused", resume: "Campaign resumed", end: "Campaign ended", cancel: "Campaign cancelled" } as Record<string, string>)[x.action]} variant={x.variant} size="md" confirm={x.confirm}>
                {x.label}
              </ActionButton>
            ))}
            {campaign.status !== "ENDED" && campaign.status !== "CANCELLED" && (
              <LinkButton href={`/manager/campaigns/${id}/edit`} variant="secondary"><Pencil size={14} /> Edit</LinkButton>
            )}
            <a href={`/api/manager/campaigns/${id}/export`} className={buttonClass({ variant: "secondary" })}><Download size={14} /> Export CSV</a>
          </div>
        }
      />
      {campaign.budgetExhaustedAt && <div className="mb-4 rounded-xl border border-bad/30 bg-bad/10 px-4 py-3 text-sm text-bad">Budget exhausted — no further earnings are generated. Raise the budget to resume earning.</div>}

      <Card className="mb-6 p-5">
        <div className="flex flex-wrap items-end justify-between gap-2 text-sm">
          <span>Budget: <b className="tabular">{usd(a.used.toFixed(2))}</b> used of {usd(a.budget.toFixed(2))}</span>
          <span className="text-muted">Remaining {usd(a.remaining.toFixed(2))} · max payable views {num(campaign.maxPayableViews)}</span>
        </div>
        <Progress className="mt-3" value={pct} tone={pct >= 90 ? "warn" : "brand"} />
      </Card>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total views" value={num(a.totalViews)} hint={`${num(a.eligibleViews)} eligible`} />
        <StatCard label="Submissions" value={num(a.totalSubmissions)} hint={`${a.pending} pending · ${a.approved} approved · ${a.rejected} rejected`} />
        <StatCard label="Active clippers" value={num(a.activeClippers)} />
        <StatCard label="Total earnings" value={usd(a.totalEarnings.toFixed(2))} />
        <StatCard label="Avg views / clip" value={num(a.avgViewsPerClip)} />
        <StatCard label="Avg earnings / clip" value={usd(a.avgEarningsPerClip.toFixed(2))} />
        <StatCard label="Cost per 1K views" value={usd(a.costPerView.mul(1000).toFixed(2))} />
        <StatCard label="Platforms" value={<span className="flex flex-wrap gap-1.5 text-sm">{campaign.allowedPlatforms.map((p) => <PlatformChip key={p} platform={p} />)}</span>} />
      </div>

      <Card className="mt-6">
        <CardHeader title="Last 30 days" description="Earnings, newly eligible views and submissions per day" action={<Link className="text-xs text-brand hover:underline" href={`/manager/submissions?campaignId=${id}`}>View submissions →</Link>} />
        <div className="p-4"><PerformanceChart data={a.series} showSubmissions /></div>
      </Card>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Leaderboard" description="Top 10 by eligible views" />
          <LeaderboardTable rows={board.items.map((r) => ({ ...r, earnings: r.earnings.toString() }))} />
        </Card>
        <div className="space-y-6">
          <Card>
            <CardHeader title="Platform breakdown" />
            <Table>
              <thead><tr><Th>Platform</Th><Th className="text-right">Approved clips</Th><Th className="text-right">Eligible views</Th></tr></thead>
              <tbody>
                {a.platforms.map((p) => <tr key={p.platform}><Td>{PLATFORM_NAME[p.platform]}</Td><Td className="tabular text-right">{num(p.clips)}</Td><Td className="tabular text-right">{num(p.views)}</Td></tr>)}
                {a.platforms.length === 0 && <tr><Td className="text-muted">No approved clips yet</Td><Td /><Td /></tr>}
              </tbody>
            </Table>
          </Card>
          <Card>
            <CardHeader title="CPM history" description="Ledger rows keep the rate in force when views became eligible." />
            <Table>
              <thead><tr><Th>Effective from</Th><Th className="text-right">CPM</Th><Th>Set by</Th></tr></thead>
              <tbody>{rates.map((r) => <tr key={r.id}><Td>{dateTime(r.effectiveFrom)}</Td><Td className="tabular text-right">{usd(r.cpm.toString())}</Td><Td>{r.createdBy.username}</Td></tr>)}</tbody>
            </Table>
          </Card>
        </div>
      </div>
    </>
  );
}
