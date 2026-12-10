import { Megaphone, Trophy } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Cover } from "@/components/discover/cover";
import { CATEGORY_LABEL, money } from "@/components/discover/types";
import { SubmissionCard, toSubmissionView } from "@/components/submission-row";
import { Badge, Card, EmptyState, LinkButton, buttonClass } from "@/components/ui/primitives";
import { cn } from "@/lib/cn";
import { date, num, usd } from "@/lib/format";
import { requirePageUser } from "@/server/auth/guards";
import { listMyCampaigns } from "@/server/services/submissions";

export const metadata: Metadata = { title: "My Campaigns" };

const TABS = [
  ["active", "Active"],
  ["completed", "Completed"],
] as const;

export default async function MyCampaigns({ searchParams }: { searchParams: Promise<{ tab?: string; cursor?: string }> }) {
  const user = await requirePageUser();
  const sp = await searchParams;
  const tab = sp.tab === "completed" ? "completed" : "active";
  const data = await listMyCampaigns(user.id, tab, { cursor: sp.cursor, limit: 10 });

  return (
    <>
      <nav aria-label="Campaign status" className="mb-6 flex gap-6 border-b border-border text-sm">
        {TABS.map(([k, l]) => (
          <Link
            key={k}
            href={k === "active" ? "/clipper/my-campaigns" : "/clipper/my-campaigns?tab=completed"}
            aria-current={tab === k ? "page" : undefined}
            className={cn("-mb-px border-b-2 pb-2.5 transition", tab === k ? "border-brand font-semibold text-fg" : "border-transparent text-muted hover:text-fg")}
          >
            {l}
          </Link>
        ))}
      </nav>

      {data.items.length === 0 ? (
        <Card>
          {tab === "active" ? (
            <EmptyState
              icon={<Megaphone size={22} />}
              title="You haven't joined any live campaigns."
              description="Join a campaign on Discover, post your clip, and track it here."
              action={<LinkButton href="/clipper/campaigns">Discover campaigns</LinkButton>}
            />
          ) : (
            <EmptyState
              icon={<Trophy size={22} />}
              title="No completed campaigns yet."
              description="When a campaign you joined ends or runs out of budget, it moves here with all your clips."
            />
          )}
        </Card>
      ) : (
        <div className="space-y-5">
          {data.items.map((m) => {
            const c = m.campaign;
            const state =
              c.status === "CANCELLED" ? "Cancelled" : c.status === "ENDED" ? "Ended" : c.budgetExhaustedAt ? "Budget used up" : c.status === "PAUSED" ? "Paused" : "Live";
            const endedOn = c.status === "ENDED" ? c.endDate : c.status === "CANCELLED" ? null : c.budgetExhaustedAt;
            const left = c.totalBudget.sub(c.usedBudget);
            return (
              <Card key={m.id} className="p-5">
                <div className="flex flex-wrap items-start gap-4">
                  <Cover src={c.imageUrl} name={c.brandName} className="h-16 w-16 shrink-0 rounded-xl border border-border" />
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] text-muted">
                      <span className="font-medium text-fg/80">{CATEGORY_LABEL[c.category]}</span> · {c.brandName}
                      {endedOn ? ` · ${state.toLowerCase()} ${date(endedOn)}` : ""}
                    </p>
                    <Link href={`/clipper/campaigns/${c.id}`} className="mt-0.5 block truncate text-base font-semibold hover:text-brand">
                      {c.name}
                    </Link>
                    <p className="mt-1 text-sm">
                      <span className="tabular font-semibold">{money(c.cpm.mul(1000).toFixed(2))}</span>
                      <span className="text-muted"> per 1M views</span>
                      {tab === "active" && <span className="text-muted"> · {money((left.isNegative() ? left.mul(0) : left).toFixed(2))} left</span>}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge tone={state === "Live" ? "ok" : state === "Cancelled" ? "bad" : state === "Paused" ? "warn" : "neutral"}>{state}</Badge>
                    {tab === "active" && state === "Live" && (
                      <Link href={`/clipper/campaigns/${c.id}#submit`} className={buttonClass({ size: "sm" })}>
                        Submit clip
                      </Link>
                    )}
                  </div>
                </div>
                <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <Stat label="Clips submitted" value={num(m.submittedClips)} />
                  <Stat label="Approved" value={num(m.approvedClips)} />
                  <Stat label="Eligible views" value={num(m.eligibleViews)} />
                  <Stat label="Earned" value={usd(m.grossEarnings)} accent />
                </dl>
                <div className="mt-5 space-y-3">
                  {c.submissions.length === 0 ? (
                    <p className="text-sm text-muted">{tab === "active" ? "No clips yet — submit your first one." : "You joined but didn't submit any clips."}</p>
                  ) : (
                    c.submissions.map((s) => <SubmissionCard key={s.id} s={toSubmissionView(s)} />)
                  )}
                </div>
              </Card>
            );
          })}
          {data.nextCursor && (
            <div className="pt-2 text-center">
              <Link href={`?${new URLSearchParams({ ...(tab === "completed" ? { tab } : {}), cursor: data.nextCursor })}`} className={buttonClass({ variant: "secondary" })}>
                Load more
              </Link>
            </div>
          )}
        </div>
      )}
    </>
  );
}

function Stat({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <div className="rounded-xl bg-surface-2 px-3 py-2">
      <dt className="text-[11px] uppercase tracking-wider text-muted">{label}</dt>
      <dd className={`tabular mt-0.5 font-semibold ${accent ? "text-brand" : ""}`}>{value}</dd>
    </div>
  );
}

