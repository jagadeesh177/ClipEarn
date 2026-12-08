import { Wallet } from "lucide-react";
import type { Metadata } from "next";
import { FilterBar, Pagination, SelectFilter } from "@/components/filter-bar";
import { PayoutActions } from "@/components/manager/payout-actions";
import { Card, EmptyState, PageHeader, StatCard, StatusBadge, Table, Td, Th } from "@/components/ui/primitives";
import { date, num, usd } from "@/lib/format";
import { listPayoutsForStaff } from "@/server/services/payouts";

export const metadata: Metadata = { title: "Payouts" };
const STATUSES = ["PENDING", "PROCESSING", "PAID", "FAILED", "CANCELLED"] as const;
const PAGE = 25;

export default async function PayoutsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const status = STATUSES.find((s) => s === sp.status);
  const data = await listPayoutsForStaff(status, (page - 1) * PAGE, PAGE);

  return (
    <>
      <PageHeader title="Payouts" description="Amounts are computed by the server from each clipper's ledger. Record the external transaction ID when you pay." />
      <div className="mb-6 grid gap-4 sm:grid-cols-2">
        <StatCard label="Pending payouts" value={usd(data.pendingTotal.toString())} hint={`${num(data.pendingCount)} request(s) pending or processing`} icon={<Wallet size={18} />} />
      </div>
      <FilterBar>
        <SelectFilter name="status" label="Status" value={status} options={STATUSES.map((s) => [s, s])} />
      </FilterBar>
      <Card>
        {data.items.length === 0 ? (
          <EmptyState icon={<Wallet size={22} />} title="No payouts" />
        ) : (
          <Table>
            <thead><tr><Th>Requested</Th><Th>Clipper</Th><Th className="text-right">Net</Th><Th className="text-right">Gross / fee</Th><Th>Method</Th><Th>Destination</Th><Th>Status</Th><Th>Transaction</Th><Th>Actions</Th></tr></thead>
            <tbody>
              {data.items.map((p) => (
                <tr key={p.id}>
                  <Td className="whitespace-nowrap">{date(p.requestedAt)}</Td>
                  <Td>{p.user.username}{p.user.status !== "ACTIVE" && <span className="ml-1"><StatusBadge status={p.user.status} /></span>}</Td>
                  <Td className="tabular text-right font-medium">{usd(p.amount.toString())}</Td>
                  <Td className="tabular text-right text-xs text-muted">{usd(p.grossAmount.toString())} / {usd(p.feeAmount.toString())}</Td>
                  <Td>{p.method}</Td>
                  <Td className="max-w-[200px] break-all font-mono text-xs">{p.destination ?? "—"}</Td>
                  <Td><StatusBadge status={p.status} />{p.failureReason && <p className="mt-1 text-xs text-bad">{p.failureReason}</p>}</Td>
                  <Td className="font-mono text-xs">{p.transactionId ?? "—"}{p.processedBy && <p className="text-muted">by {p.processedBy.username}</p>}</Td>
                  <Td><PayoutActions id={p.id} status={p.status} /></Td>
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
