import { Trophy } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { SubmissionCard, toSubmissionView } from "@/components/submission-row";
import { Badge, Card, EmptyState, LinkButton, PageHeader, buttonClass } from "@/components/ui/primitives";
import { date, num, usd } from "@/lib/format";
import { requirePageUser } from "@/server/auth/guards";
import { listMyCompletedCampaigns } from "@/server/services/submissions";

export const metadata: Metadata = { title: "Completed Campaigns" };

export default async function CompletedCampaigns({ searchParams }: { searchParams: Promise<{ cursor?: string }> }) {
  const user = await requirePageUser();
  const sp = await searchParams;
  const data = await listMyCompletedCampaigns(user.id, { cursor: sp.cursor, limit: 10 });

  return (
    <>
      <PageHeader
        title="Completed Campaigns"
        description="Campaigns you took part in that have finished, with every clip you submitted to them. Clips for live campaigns are on each campaign's page."
      />
      {data.items.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Trophy size={22} />}
            title="No completed campaigns yet."
            description="When a campaign you joined ends or runs out of budget, it moves here with all your clips."
            action={<LinkButton href="/clipper/campaigns">Discover campaigns</LinkButton>}
          />
        </Card>
      ) : (
        <div className="space-y-6">
          {data.items.map((m) => {
            const c = m.campaign;
            const ended = c.status === "CANCELLED" ? "Cancelled" : c.status === "ENDED" ? "Ended" : "Budget used up";
            const endedOn = c.status === "ENDED" ? c.endDate : c.status === "CANCELLED" ? null : c.budgetExhaustedAt;
            return (
              <Card key={m.id} className="p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <Link href={`/clipper/campaigns/${c.id}`} className="block truncate text-base font-semibold hover:text-brand">
                      {c.name}
                    </Link>
                    <p className="text-sm text-muted">
                      {c.brandName} · {usd(c.cpm)} CPM{endedOn ? ` · ${ended.toLowerCase()} ${date(endedOn)}` : ""}
                    </p>
                  </div>
                  <Badge tone={c.status === "CANCELLED" ? "bad" : "neutral"}>{ended}</Badge>
                </div>
                <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <Stat label="Clips submitted" value={num(m.submittedClips)} />
                  <Stat label="Approved" value={num(m.approvedClips)} />
                  <Stat label="Eligible views" value={num(m.eligibleViews)} />
                  <Stat label="Earned" value={usd(m.grossEarnings)} accent />
                </dl>
                <div className="mt-5 space-y-3">
                  {c.submissions.length === 0 ? (
                    <p className="text-sm text-muted">You joined but didn&apos;t submit any clips.</p>
                  ) : (
                    c.submissions.map((s) => <SubmissionCard key={s.id} s={toSubmissionView(s)} />)
                  )}
                </div>
              </Card>
            );
          })}
          {data.nextCursor && (
            <div className="pt-2 text-center">
              <Link href={`?${new URLSearchParams({ cursor: data.nextCursor })}`} className={buttonClass({ variant: "secondary" })}>
                Load older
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
