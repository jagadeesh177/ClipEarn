import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SubmissionCard, toSubmissionView } from "@/components/submission-row";
import { Card, CardHeader, EmptyState, PageHeader, Table, Td, Th } from "@/components/ui/primitives";
import { dateTime, num, usd } from "@/lib/format";
import { requirePageUser } from "@/server/auth/guards";
import { AppError } from "@/server/errors";
import { getMySubmission } from "@/server/services/submissions";

export const metadata: Metadata = { title: "Submission" };

export default async function SubmissionDetail({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePageUser();
  const s = await getMySubmission(user.id, (await params).id).catch((e) => {
    if (e instanceof AppError && e.status === 404) notFound();
    throw e;
  });

  return (
    <>
      <PageHeader
        title="Submission"
        description={<Link href={`/clipper/campaigns/${s.campaign.id}`} className="hover:text-brand">{s.campaign.name}</Link>}
      />
      <SubmissionCard s={toSubmissionView(s)} />
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="View history" description="Every sync is stored — nothing is overwritten." />
          {s.snapshots.length === 0 ? (
            <EmptyState title="No view readings yet" description="Views are recorded at submission and then about every 8 hours once approved." />
          ) : (
            <Table>
              <thead><tr><Th>Captured</Th><Th className="text-right">Views</Th><Th>Source</Th></tr></thead>
              <tbody>
                {s.snapshots.map((v) => (
                  <tr key={v.id}>
                    <Td>{dateTime(v.capturedAt)}</Td>
                    <Td className="tabular text-right">{num(v.views)}</Td>
                    <Td className="text-xs text-muted">{v.source === "MOCK_PROVIDER" ? "Development mock" : "Platform API"}</Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </Card>
        <Card>
          <CardHeader title="Earnings ledger" description="Credits for newly eligible views, at the rate in force at the time." />
          {s.ledger.length === 0 ? (
            <EmptyState title="No earnings yet" description={s.status === "APPROVED" ? "Earnings appear after the next view sync." : "Only approved clips earn."} />
          ) : (
            <Table>
              <thead><tr><Th>When</Th><Th className="text-right">Views</Th><Th className="text-right">CPM</Th><Th className="text-right">Amount</Th></tr></thead>
              <tbody>
                {s.ledger.map((l) => (
                  <tr key={l.id}>
                    <Td>{dateTime(l.createdAt)}</Td>
                    <Td className="tabular text-right">{num(l.views)}</Td>
                    <Td className="tabular text-right">{usd(l.ratePer1000.toString())}</Td>
                    <Td className="tabular text-right text-brand">{usd(l.amount.toString())}</Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </Card>
      </div>
    </>
  );
}
