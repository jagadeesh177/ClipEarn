import { ArrowLeft, CalendarDays, Check, Clock, Eye, Info, ListChecks, X } from "lucide-react";
import Link from "next/link";
import { Cover } from "@/components/discover/cover";
import { CATEGORY_LABEL, age, money } from "@/components/discover/types";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ActionButton } from "@/components/actions";
import { SubmitClipForm } from "@/components/clipper/submit-clip-form";
import { LeaderboardTable } from "@/components/leaderboard-table";
import { SubmissionCard, toSubmissionView } from "@/components/submission-row";
import { PlatformChip } from "@/components/ui/platform";
import { Card, EmptyState, Notice, Progress, StatCard, StatusBadge, buttonClass } from "@/components/ui/primitives";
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

  const payPerMillion = money(campaign.cpm.mul(1000).toFixed(2));
  const maxPerPost = campaign.maximumViewsPerClip ? money(campaign.cpm.mul(campaign.maximumViewsPerClip).div(1000).toFixed(2)) : null;
  const left = campaign.totalBudget.sub(campaign.usedBudget);
  const leftStr = money((left.isNegative() ? left.mul(0) : left).toFixed(2));
  const canSubmit = stats.joined && accepting && user.status === "ACTIVE";

  return (
    <>
      <Link href="/clipper/campaigns" className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted hover:text-fg">
        <ArrowLeft size={16} /> Back to Discover
      </Link>

      <div className="overflow-hidden rounded-3xl border border-border bg-surface lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        {/* Artwork panel */}
        <div className="relative aspect-[4/3] bg-black lg:aspect-auto lg:min-h-[640px]">
          <Cover src={campaign.imageUrl} name={campaign.brandName} className="absolute inset-0 h-full w-full" letterClass="text-8xl opacity-50" />
          <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-black/20" />
          <div className="absolute bottom-4 left-4 right-4 flex flex-wrap gap-2">
            {campaign.allowedPlatforms.map((p) => <PlatformChip key={p} platform={p} />)}
          </div>
        </div>

        {/* Details panel */}
        <div className="flex max-h-none flex-col lg:max-h-[780px]">
          <div className="flex-1 space-y-6 overflow-y-auto p-5 sm:p-7">
            <div className="flex items-start gap-4">
              <Cover src={campaign.imageUrl} name={campaign.brandName} className="h-16 w-16 shrink-0 rounded-xl border border-border" />
              <div className="min-w-0 flex-1">
                <p className="text-xs text-muted">
                  {CATEGORY_LABEL[campaign.category]} · {age(campaign.createdAt.toISOString())} · {campaign.brandName}
                </p>
                <h1 className="mt-1 text-xl font-bold leading-snug sm:text-2xl">{campaign.name}</h1>
              </div>
              <StatusBadge status={campaign.status} />
            </div>

            <div>
              <div className="flex items-end justify-between gap-4">
                <p>
                  <span className="tabular text-3xl font-bold">{payPerMillion}</span>
                  <span className="ml-1.5 text-sm text-muted">per 1M views</span>
                </p>
                {maxPerPost && (
                  <div className="text-right">
                    <p className="text-xs text-muted">Max per post</p>
                    <p className="tabular text-lg font-bold">{maxPerPost}</p>
                  </div>
                )}
              </div>
              <div className="mt-3 h-2 overflow-hidden rounded-full bg-surface-2">
                <div className={budgetPct >= 90 ? "h-full rounded-full bg-warn" : "h-full rounded-full bg-brand"} style={{ width: `${Math.min(100, Math.max(2, budgetPct))}%` }} />
              </div>
              <p className="tabular mt-2 text-sm text-muted">
                <span className="font-semibold text-fg">{leftStr} left</span> of {money(campaign.totalBudget.toFixed(2))}
              </p>
              <ul className="mt-3 space-y-1.5 text-xs text-muted">
                {campaign.minimumViewsForPayout > 0 && (
                  <li className="flex items-center gap-1.5"><Info size={13} /> Clips are paid once they pass {num(campaign.minimumViewsForPayout)} views</li>
                )}
                <li className="flex items-center gap-1.5"><Eye size={13} /> Views counted: {ELIGIBILITY_LABEL[campaign.viewEligibilityMode]}</li>
                <li className="flex items-center gap-1.5"><Clock size={13} /> Average review time: {hours(campaign.avgReviewHours)}</li>
                <li className="flex items-center gap-1.5"><CalendarDays size={13} /> {date(campaign.startDate)} – {campaign.endDate ? date(campaign.endDate) : "open-ended"}</li>
                {campaign.maxSubmissionsPerUser && <li className="flex items-center gap-1.5"><ListChecks size={13} /> Up to {num(campaign.maxSubmissionsPerUser)} clips per clipper</li>}
              </ul>
            </div>

            <div>
              <h2 className="mb-2 text-base font-semibold">About</h2>
              <p className="whitespace-pre-line text-sm leading-relaxed text-muted">{campaign.description}</p>
            </div>

            <div>
              <h2 className="mb-3 text-base font-semibold">Requirements</h2>
              {rows.length === 0 && campaign.prohibitedContent.length === 0 ? (
                <p className="text-sm text-muted">No specific requirements beyond the description.</p>
              ) : (
                <ul className="space-y-2.5 text-sm">
                  {rows.flatMap((r) =>
                    r.items.map((i) => (
                      <li key={r.label + i} className="flex gap-2.5">
                        <Check size={16} className="mt-0.5 shrink-0 text-ok" aria-label="Required" />
                        <span>
                          <span className="text-muted">{r.label}: </span>
                          {i}
                        </span>
                      </li>
                    )),
                  )}
                  {campaign.prohibitedContent.map((i) => (
                    <li key={"x" + i} className="flex gap-2.5">
                      <X size={16} className="mt-0.5 shrink-0 text-bad" aria-label="Not allowed" />
                      <span>{i}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {stats.joined && (
              <div id="submit" className="scroll-mt-24 rounded-2xl border border-border bg-surface-2/50 p-4">
                <h2 className="mb-1 text-base font-semibold">Submit content</h2>
                <p className="mb-4 text-xs text-muted">Post the clip on your verified account first, then paste the link here.</p>
                {canSubmit ? (
                  <SubmitClipForm campaignId={id} accounts={accounts} allowed={campaign.allowedPlatforms} />
                ) : (
                  <Notice tone="warn">{campaign.status !== "ACTIVE" ? "This campaign is no longer accepting submissions." : user.status !== "ACTIVE" ? "Your account can't submit clips right now." : "The campaign budget has been exhausted."}</Notice>
                )}
              </div>
            )}
          </div>

          {/* Sticky action bar */}
          <div className="border-t border-border bg-surface p-4 sm:px-7">
            {!stats.joined ? (
              campaign.status === "ACTIVE" && user.status === "ACTIVE" ? (
                <ActionButton endpoint={`/api/campaigns/${id}/join`} success="Joined campaign — you can submit clips now" variant="primary" size="lg" className="w-full">
                  Join campaign
                </ActionButton>
              ) : (
                <p className="text-center text-sm text-muted">This campaign isn&apos;t accepting new clippers.</p>
              )
            ) : canSubmit ? (
              <a href="#submit" className={buttonClass({ size: "lg" }) + " w-full"}>Submit content</a>
            ) : (
              <p className="text-center text-sm text-muted">You&apos;ve joined this campaign.</p>
            )}
          </div>
        </div>
      </div>

      {stats.joined && (
        <div className="mt-8 grid gap-6 lg:grid-cols-3">
          <div className="space-y-4 lg:col-span-2">
            <h2 className="text-lg font-semibold">Your clips</h2>
            {subs.items.length === 0 ? (
              <Card><EmptyState title="No clips yet." description="Submit your first clip to start earning." /></Card>
            ) : (
              <div className="space-y-3">{subs.items.map((s) => <SubmissionCard key={s.id} s={toSubmissionView(s)} />)}</div>
            )}
          </div>
          <div className="space-y-4">
            <h2 className="text-lg font-semibold">Your stats</h2>
            <Card className="p-4">
              <div className="grid grid-cols-2 gap-3">
                <StatCard label="Views" value={num(stats.totalViews)} />
                <StatCard label="Earned" value={usd(stats.totalEarnings.toString())} />
                <StatCard label="Clips" value={num(stats.clipsSubmitted)} />
                <StatCard label="Approved" value={num(stats.approved)} />
              </div>
              <div className="mt-4">
                <Progress value={stats.progress.percent} />
                <p className="tabular mt-2 text-xs text-muted">{stats.progress.reached ? "Payout threshold reached — earnings available." : progressCopy}</p>
              </div>
            </Card>
          </div>
        </div>
      )}

      <div className="mt-8">
        <h2 className="mb-4 text-lg font-semibold">Leaderboard</h2>
        <Card>
          <LeaderboardTable rows={board.items.map((r) => ({ ...r, earnings: r.earnings.toString() }))} highlightUserId={user.id} />
        </Card>
      </div>
    </>
  );
}
