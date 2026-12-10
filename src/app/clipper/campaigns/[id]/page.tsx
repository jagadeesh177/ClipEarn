import { Ban, CalendarDays, Clock, Eye, ListChecks } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ActionButton } from "@/components/actions";
import { SubmitClipForm } from "@/components/clipper/submit-clip-form";
import { LeaderboardTable } from "@/components/leaderboard-table";
import { SubmissionCard, toSubmissionView } from "@/components/submission-row";
import { PlatformChip } from "@/components/ui/platform";
import { Badge, Card, CardHeader, EmptyState, Notice, PageHeader, Progress, StatCard, StatusBadge } from "@/components/ui/primitives";
import { date, hours, num, usd } from "@/lib/format";
import { ELIGIBILITY_LABEL } from "@/lib/labels";
import { requirePageUser } from "@/server/auth/guards";
import { parseRequirements, requirementRows } from "@/server/domain/requirements";
import { AppError } from "@/server/errors";
import { getCampaign } from "@/server/services/campaigns";
import { campaignLeaderboard } from "@/server/services/leaderboard";
import { listAccounts } from "@/server/services/social-accounts";
import { myCampaignStats } from "@/server/services/stats";
import { listMySubmissions } from "@/server/services/submissions";

export const metadata: Metadata = { title: "Campaign" };

export default async function CampaignDetail({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePageUser();
  const { id } = await params;
  const campaign = await getCampaign(id).catch((e) => {
    if (e instanceof AppError && e.status === 404) notFound();
    throw e;
  });
  const [stats, accounts, subs, board] = await Promise.all([
    myCampaignStats(user.id, id, campaign.minimumViewsForPayout),
    listAccounts(user.id),
    listMySubmissions(user.id, { campaignId: id, limit: 50 }),
    campaignLeaderboard(id, 0, 10),
  ]);
  const req = parseRequirements(campaign.requirements);
  const rows = requirementRows(req);
  const budgetPct = campaign.totalBudget.gt(0) ? campaign.usedBudget.div(campaign.totalBudget).mul(100).toNumber() : 0;
  const accepting = campaign.status === "ACTIVE" && campaign.usedBudget.lt(campaign.totalBudget);
  const progressCopy = campaign.payoutProgressCopy
    ? campaign.payoutProgressCopy.replace("{remaining}", num(stats.progress.remaining)).replace("{required}", num(stats.progress.required)).replace("{current}", num(stats.progress.current))
    : `${num(stats.progress.current)} / ${num(stats.progress.required)} approved views required for payout`;

  return (
    <>
      <PageHeader
        title={
          <span className="flex flex-wrap items-center gap-3">
            {campaign.name} <StatusBadge status={campaign.status} />
          </span>
        }
        description={campaign.brandName}
        action={
          stats.joined ? (
            <Badge tone="ok">Already Joined</Badge>
          ) : campaign.status === "ACTIVE" && user.status === "ACTIVE" ? (
            <ActionButton endpoint={`/api/campaigns/${id}/join`} success="Joined campaign" variant="primary" size="md">
              + Join Campaign
            </ActionButton>
          ) : null
        }
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card className="p-6">
            <p className="whitespace-pre-line text-sm leading-relaxed text-muted">{campaign.description}</p>
            <dl className="mt-6 grid grid-cols-2 gap-4 text-sm md:grid-cols-3">
              <Info label="CPM rate" value={<span className="text-brand">{usd(campaign.cpm.toString())} / 1K views</span>} />
              <Info label="Total budget" value={usd(campaign.totalBudget.toFixed(2))} />
              <Info label="Min. views for payout" value={num(campaign.minimumViewsForPayout)} />
              <Info label="Campaign dates" value={<span className="flex items-center gap-1"><CalendarDays size={13} />{date(campaign.startDate)} – {campaign.endDate ? date(campaign.endDate) : "open"}</span>} />
              <Info label="Average review time" value={<span className="flex items-center gap-1"><Clock size={13} />{hours(campaign.avgReviewHours)}</span>} />
              <Info label="Views counted" value={ELIGIBILITY_LABEL[campaign.viewEligibilityMode]} />
              {campaign.maximumViewsPerClip && <Info label="Max views per clip" value={num(campaign.maximumViewsPerClip)} />}
              {campaign.maxSubmissionsPerUser && <Info label="Max clips per clipper" value={num(campaign.maxSubmissionsPerUser)} />}
            </dl>
            <div className="mt-6">
              <p className="mb-2 text-xs text-muted">Allowed platforms</p>
              <div className="flex flex-wrap gap-2">{campaign.allowedPlatforms.map((p) => <PlatformChip key={p} platform={p} />)}</div>
            </div>
            <div className="mt-6">
              <Progress value={budgetPct} tone={budgetPct >= 90 ? "warn" : "brand"} />
              <p className="tabular mt-1 text-xs text-muted">{usd(campaign.usedBudget.toFixed(2))} / {usd(campaign.totalBudget.toFixed(2))} budget used · {num(campaign.views)} / {num(campaign.maxPayableViews)} views</p>
            </div>
          </Card>

          <Card>
            <CardHeader title={<span className="flex items-center gap-2"><ListChecks size={16} /> Campaign requirements</span>} />
            <div className="divide-y divide-border p-2">
              {rows.length === 0 && <p className="p-4 text-sm text-muted">No specific requirements beyond the description.</p>}
              {rows.map((r) => (
                <div key={r.label} className="grid gap-1 px-4 py-3 sm:grid-cols-[180px_1fr]">
                  <p className="text-xs font-semibold uppercase tracking-wider text-muted">{r.label}</p>
                  <ul className="space-y-1 text-sm">{r.items.map((i) => <li key={i}>{i}</li>)}</ul>
                </div>
              ))}
              {campaign.prohibitedContent.length > 0 && (
                <div className="grid gap-1 px-4 py-3 sm:grid-cols-[180px_1fr]">
                  <p className="flex items-center gap-1 text-xs font-semibold uppercase tracking-wider text-bad"><Ban size={12} /> Prohibited</p>
                  <ul className="space-y-1 text-sm">{campaign.prohibitedContent.map((i) => <li key={i}>{i}</li>)}</ul>
                </div>
              )}
            </div>
          </Card>

          {stats.joined && (
            <Card id="submit" className="scroll-mt-24">
              <CardHeader title="Submit a clip" description="Post the clip on your verified account first, then paste the link here." />
              <div className="p-5">
                {accepting && user.status === "ACTIVE" ? (
                  <SubmitClipForm campaignId={id} accounts={accounts} allowed={campaign.allowedPlatforms} />
                ) : (
                  <Notice tone="warn">{campaign.status !== "ACTIVE" ? "This campaign is no longer accepting submissions." : user.status !== "ACTIVE" ? "Your account can't submit clips right now." : "The campaign budget has been exhausted."}</Notice>
                )}
              </div>
            </Card>
          )}

          {stats.joined && (
            <div>
              <h2 className="mb-3 text-sm font-semibold">Your clips in this campaign</h2>
              {subs.items.length === 0 ? (
                <Card><EmptyState title="No submissions yet." description="Submit your first clip to start earning." /></Card>
              ) : (
                <div className="space-y-3">{subs.items.map((s) => <SubmissionCard key={s.id} s={toSubmissionView(s)} />)}</div>
              )}
            </div>
          )}
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader title="My Stats" />
            <div className="grid grid-cols-2 gap-3 p-4">
              <StatCard label="Total views" value={num(stats.totalViews)} icon={<Eye size={16} />} />
              <StatCard label="Total earnings" value={usd(stats.totalEarnings.toString())} />
              <StatCard label="Clips submitted" value={num(stats.clipsSubmitted)} />
              <StatCard label="Approved" value={num(stats.approved)} />
            </div>
            <div className="px-5 pb-5">
              <Progress value={stats.progress.percent} />
              <p className="tabular mt-2 text-xs text-muted">{stats.progress.reached ? "Payout threshold reached — earnings available." : progressCopy}</p>
            </div>
          </Card>
          <Card>
            <CardHeader title="Leaderboard" description="Ranked by eligible views" />
            <LeaderboardTable rows={board.items.map((r) => ({ ...r, earnings: r.earnings.toString() }))} highlightUserId={user.id} />
          </Card>
        </div>
      </div>
    </>
  );
}

function Info({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <dt className="text-[11px] uppercase tracking-wider text-muted">{label}</dt>
      <dd className="mt-1 font-medium">{value}</dd>
    </div>
  );
}
