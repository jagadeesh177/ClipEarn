import { ClipboardList } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { FilterBar, SelectFilter } from "@/components/filter-bar";
import { SubmissionCard, toSubmissionView } from "@/components/submission-row";
import { Card, EmptyState, LinkButton, PageHeader, buttonClass } from "@/components/ui/primitives";
import { requirePageUser } from "@/server/auth/guards";
import { listMySubmissions } from "@/server/services/submissions";

export const metadata: Metadata = { title: "My Submissions" };

const STATUSES = ["PENDING", "APPROVED", "REJECTED", "PAUSED", "REMOVED"] as const;

export default async function MySubmissions({ searchParams }: { searchParams: Promise<{ status?: string; cursor?: string }> }) {
  const user = await requirePageUser();
  const sp = await searchParams;
  const status = STATUSES.find((s) => s === sp.status);
  const data = await listMySubmissions(user.id, { status, cursor: sp.cursor, limit: 20 });

  return (
    <>
      <PageHeader title="My Submissions" description="Every clip you've submitted, with live status, views and earnings." />
      <FilterBar>
        <SelectFilter name="status" label="Status" value={status} options={STATUSES.map((s) => [s, s.charAt(0) + s.slice(1).toLowerCase()])} />
      </FilterBar>
      {data.items.length === 0 ? (
        <Card>
          <EmptyState
            icon={<ClipboardList size={22} />}
            title="No submissions yet."
            description="Join a campaign and submit your first clip to start earning."
            action={<LinkButton href="/clipper/campaigns">Browse campaigns</LinkButton>}
          />
        </Card>
      ) : (
        <div className="space-y-3">
          {data.items.map((s) => <SubmissionCard key={s.id} s={toSubmissionView(s)} />)}
          {data.nextCursor && (
            <div className="pt-2 text-center">
              <Link href={`?${new URLSearchParams({ ...(status ? { status } : {}), cursor: data.nextCursor })}`} className={buttonClass({ variant: "secondary" })}>
                Load older
              </Link>
            </div>
          )}
        </div>
      )}
    </>
  );
}
