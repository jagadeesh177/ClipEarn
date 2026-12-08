import type { Metadata } from "next";
import Link from "next/link";
import { PerformanceChart } from "@/components/charts/performance-chart";
import { RangeTabs } from "@/components/filter-bar";
import { Card, CardHeader, PageHeader, StatCard, StatusBadge, Table, Td, Th } from "@/components/ui/primitives";
import { num, usd } from "@/lib/format";
import { D } from "@/server/domain/money";
import { db } from "@/server/db";
import { dailySeries } from "@/server/services/earnings";

export const metadata: Metadata = { title: "Earnings" };

export default async function ManagerEarnings({ searchParams }: { searchParams: Promise<{ days?: string }> }) {
  const d = (await searchParams).days;
  const days = d === "7" ? 7 : d === "90" ? 90 : 30;
  const [series, campaigns, ledgerTotal, paid] = await Promise.all([
    dailySeries({}, days),
    db.campaign.findMany({ where: { status: { not: "DRAFT" } }, orderBy: { usedBudget: "desc" }, take: 50, select: { id: true, name: true, status: true, cpm: true, totalBudget: true, usedBudget: true } }),
    db.earningsLedger.aggregate({ _sum: { amount: true, views: true } }),
    db.payout.aggregate({ where: { status: "PAID" }, _sum: { amount: true, feeAmount: true } }),
  ]);
  return (
    <>
      <PageHeader title="Earnings" description="Platform-wide accruals from the earnings ledger." />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total accrued (ledger)" value={usd(D(ledgerTotal._sum.amount).toFixed(2))} />
        <StatCard label="Eligible views credited" value={num(ledgerTotal._sum.views ?? 0)} />
        <StatCard label="Paid to clippers" value={usd(D(paid._sum.amount).toString())} />
        <StatCard label="Platform fees collected" value={usd(D(paid._sum.feeAmount).toString())} />
      </div>
      <Card className="mt-6">
        <CardHeader title="Daily accruals" action={<RangeTabs value={String(days)} options={[["7", "7d"], ["30", "30d"], ["90", "90d"]]} />} />
        <div className="p-4"><PerformanceChart data={series} /></div>
      </Card>
      <Card className="mt-6">
        <CardHeader title="Spend by campaign" />
        <Table>
          <thead><tr><Th>Campaign</Th><Th>Status</Th><Th className="text-right">CPM</Th><Th className="text-right">Used</Th><Th className="text-right">Budget</Th><Th className="text-right">Remaining</Th></tr></thead>
          <tbody>
            {campaigns.map((c) => (
              <tr key={c.id}>
                <Td><Link href={`/manager/campaigns/${c.id}`} className="hover:text-brand">{c.name}</Link></Td>
                <Td><StatusBadge status={c.status} /></Td>
                <Td className="tabular text-right">{usd(c.cpm.toString())}</Td>
                <Td className="tabular text-right">{usd(c.usedBudget.toFixed(2))}</Td>
                <Td className="tabular text-right">{usd(c.totalBudget.toFixed(2))}</Td>
                <Td className="tabular text-right">{usd(c.totalBudget.sub(c.usedBudget).toFixed(2))}</Td>
              </tr>
            ))}
          </tbody>
        </Table>
      </Card>
    </>
  );
}
