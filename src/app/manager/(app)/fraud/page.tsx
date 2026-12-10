import { ShieldCheck } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { ActionButton } from "@/components/actions";
import { Pagination } from "@/components/filter-bar";
import { Badge, Card, EmptyState, PageHeader, StatusBadge, Table, Td, Th } from "@/components/ui/primitives";
import { dateTime } from "@/lib/format";
import { cn } from "@/lib/cn";
import { listFlags } from "@/server/services/fraud";

export const metadata: Metadata = { title: "Fraud Flags" };
const PAGE = 25;

export default async function FraudPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const status = sp.status === "RESOLVED" || sp.status === "DISMISSED" ? sp.status : "OPEN";
  const page = Math.max(1, Number(sp.page) || 1);
  const data = await listFlags(status, (page - 1) * PAGE, PAGE);

  return (
    <>
      <PageHeader title="Fraud Flags" description="Signals for human review. Nothing here bans anyone automatically." />
      <div className="mb-4 inline-flex rounded-xl border border-border bg-surface-2 p-0.5 text-xs">
        {(["OPEN", "RESOLVED", "DISMISSED"] as const).map((s) => (
          <Link key={s} href={`?status=${s}`} className={cn("rounded-lg px-3 py-1.5", s === status ? "bg-surface font-medium shadow" : "text-muted")}>{s}</Link>
        ))}
      </div>
      <Card>
        {data.items.length === 0 ? (
          <EmptyState icon={<ShieldCheck size={22} />} title={status === "OPEN" ? "No open flags" : "Nothing here"} />
        ) : (
          <Table>
            <thead><tr><Th>Raised</Th><Th>Type</Th><Th>Severity</Th><Th>Subject</Th><Th>Details</Th><Th>{status === "OPEN" ? "Actions" : "Resolution"}</Th></tr></thead>
            <tbody>
              {data.items.map((f) => (
                <tr key={f.id}>
                  <Td className="whitespace-nowrap text-xs">{dateTime(f.createdAt)}</Td>
                  <Td><Badge tone="neutral">{f.type.replace(/_/g, " ").toLowerCase()}</Badge></Td>
                  <Td><StatusBadge status={f.severity} /></Td>
                  <Td>
                    {f.user && <Link href={`/manager/clippers?search=${encodeURIComponent(f.user.username)}`} className="hover:text-brand">{f.user.username}</Link>}
                    {f.submission && <p className="text-xs text-muted"><a href={f.submission.postUrl} target="_blank" rel="noopener noreferrer nofollow" className="hover:underline">{f.submission.campaign.name}</a></p>}
                  </Td>
                  <Td className="max-w-md text-sm text-muted">{f.description}</Td>
                  <Td>
                    {status === "OPEN" ? (
                      <div className="flex flex-wrap gap-1">
                        <ActionButton endpoint={`/api/admin/fraud-flags/${f.id}/resolve`} body={{ outcome: "RESOLVED" }} success="Flag resolved" promptReason="Resolution note (action taken):" reasonKey="resolution" variant="success">Resolve</ActionButton>
                        <ActionButton endpoint={`/api/admin/fraud-flags/${f.id}/resolve`} body={{ outcome: "DISMISSED" }} success="Flag dismissed" promptReason="Why is this a false positive?" reasonKey="resolution" variant="ghost">Dismiss</ActionButton>
                      </div>
                    ) : (
                      <p className="text-xs text-muted">{f.resolution}{f.resolvedBy && ` — ${f.resolvedBy.username}`}</p>
                    )}
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
        <Pagination page={page} pageSize={PAGE} total={data.total} params={{ status }} />
      </Card>
    </>
  );
}
