import { Megaphone, Wallet } from "lucide-react";
import type { Metadata } from "next";
import { CampaignCard } from "@/components/campaign-card";
import { FilterBar, Pagination, SearchFilter, SelectFilter } from "@/components/filter-bar";
import { Card, EmptyState, PageHeader, StatCard } from "@/components/ui/primitives";
import { num, usd } from "@/lib/format";
import { PLATFORM_NAME, PLATFORMS, type PlatformKey } from "@/lib/labels";
import { requirePageUser } from "@/server/auth/guards";
import { listCampaigns } from "@/server/services/campaigns";

export const metadata: Metadata = { title: "Browse Campaigns" };

const PAGE_SIZE = 12;

export default async function BrowseCampaigns({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const user = await requirePageUser();
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const platform = PLATFORMS.includes(sp.platform as PlatformKey) ? (sp.platform as PlatformKey) : undefined;
  const status = sp.status === "PAUSED" || sp.status === "ENDED" ? sp.status : undefined;
  const search = sp.search?.slice(0, 100) || undefined;

  const data = await listCampaigns(
    { search, platform, status, skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE },
    { forClipperId: user.id },
  );

  return (
    <>
      <PageHeader title="Browse Campaigns" description="Discover and join campaigns that match your content style." />
      <div className="mb-6 grid gap-4 sm:grid-cols-2">
        <StatCard label="Active campaigns" value={num(data.activeCount)} icon={<Megaphone size={18} />} />
        <StatCard label="Total available budget" value={usd(data.availableBudget.toFixed(2))} icon={<Wallet size={18} />} />
      </div>
      <FilterBar>
        <SearchFilter value={search} placeholder="Search campaigns or brands" />
        <SelectFilter name="platform" label="Platform" value={platform} options={PLATFORMS.map((p) => [p, PLATFORM_NAME[p]])} />
        <SelectFilter name="status" label="Status" value={status} options={[["PAUSED", "Paused"], ["ENDED", "Ended"]]} />
      </FilterBar>
      {data.items.length === 0 ? (
        <Card>
          <EmptyState icon={<Megaphone size={22} />} title="No active campaigns available right now." description="Check back soon." />
        </Card>
      ) : (
        <>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {data.items.map((c) => (
              <CampaignCard
                key={c.id}
                href={`/clipper/campaigns/${c.id}`}
                c={{
                  id: c.id,
                  name: c.name,
                  brandName: c.brandName,
                  imageUrl: c.imageUrl,
                  status: c.status,
                  cpm: c.cpm.toString(),
                  totalBudget: c.totalBudget.toString(),
                  usedBudget: c.usedBudget.toString(),
                  allowedPlatforms: c.allowedPlatforms,
                  views: c.views,
                  maxPayableViews: c.maxPayableViews,
                  avgReviewHours: c.avgReviewHours,
                  joined: c.joined,
                }}
              />
            ))}
          </div>
          <Pagination page={page} pageSize={PAGE_SIZE} total={data.total} params={{ search, platform, status }} />
        </>
      )}
    </>
  );
}
