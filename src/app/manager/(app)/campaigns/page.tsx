import { Megaphone, Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { FilterBar, Pagination, SearchFilter, SelectFilter } from "@/components/filter-bar";
import { PlatformIcon } from "@/components/ui/platform";
import { Card, EmptyState, LinkButton, PageHeader, Progress, StatusBadge, Table, Td, Th } from "@/components/ui/primitives";
import { num, usd } from "@/lib/format";
import { PLATFORM_NAME, PLATFORMS, type PlatformKey } from "@/lib/labels";
import { listCampaigns } from "@/server/services/campaigns";

export const metadata: Metadata = { title: "Campaigns" };
const STATUSES = ["DRAFT", "ACTIVE", "PAUSED", "ENDED", "CANCELLED"] as const;
const PAGE = 25;

export default async function ManagerCampaigns({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const status = STATUSES.find((s) => s === sp.status);
  const platform = PLATFORMS.find((p) => p === sp.platform) as PlatformKey | undefined;
  const search = sp.search?.slice(0, 100) || undefined;
  const data = await listCampaigns({ search, status, platform, skip: (page - 1) * PAGE, take: PAGE }, { staff: true });

  return (
    <>
      <PageHeader title="Campaigns" action={<LinkButton href="/manager/campaigns/create"><Plus size={16} /> Create campaign</LinkButton>} />
      <FilterBar>
        <SearchFilter value={search} placeholder="Campaign or brand" />
        <SelectFilter name="status" label="Status" value={status} options={STATUSES.map((s) => [s, s])} />
        <SelectFilter name="platform" label="Platform" value={platform} options={PLATFORMS.map((p) => [p, PLATFORM_NAME[p]])} />
      </FilterBar>
      <Card>
        {data.items.length === 0 ? (
          <EmptyState icon={<Megaphone size={22} />} title="No campaigns" action={<LinkButton href="/manager/campaigns/create">Create the first one</LinkButton>} />
        ) : (
          <Table>
            <thead><tr><Th>Campaign</Th><Th>Status</Th><Th className="text-right">CPM</Th><Th className="w-48">Budget</Th><Th className="text-right">Eligible views</Th><Th className="text-right">Clippers</Th><Th>Platforms</Th></tr></thead>
            <tbody>
              {data.items.map((c) => (
                <tr key={c.id} className="hover:bg-surface-2/50">
                  <Td><Link href={`/manager/campaigns/${c.id}`} className="font-medium hover:text-brand">{c.name}</Link><p className="text-xs text-muted">{c.brandName}</p></Td>
                  <Td><StatusBadge status={c.status} />{c.budgetExhaustedAt && <p className="mt-1 text-[11px] text-bad">Budget exhausted</p>}</Td>
                  <Td className="tabular text-right">{usd(c.cpm.toString())}</Td>
                  <Td>
                    <Progress value={c.totalBudget.gt(0) ? c.usedBudget.div(c.totalBudget).mul(100).toNumber() : 0} />
                    <p className="tabular mt-1 text-xs text-muted">{usd(c.usedBudget.toFixed(2))} / {usd(c.totalBudget.toFixed(2))}</p>
                  </Td>
                  <Td className="tabular text-right">{num(c.views)}</Td>
                  <Td className="tabular text-right">{num(c.clippers)}</Td>
                  <Td><span className="flex gap-1">{c.allowedPlatforms.map((p) => <PlatformIcon key={p} platform={p} />)}</span></Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
        <Pagination page={page} pageSize={PAGE} total={data.total} params={{ search, status, platform }} />
      </Card>
    </>
  );
}
