import { Compass } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";
import { CampaignTile } from "@/components/discover/campaign-tile";
import { DiscoverControls, SortSelect } from "@/components/discover/discover-controls";
import { FeaturedCarousel } from "@/components/discover/featured-carousel";
import type { DiscoverCampaign } from "@/components/discover/types";
import { Pagination } from "@/components/filter-bar";
import { Card, EmptyState, PageHeader } from "@/components/ui/primitives";
import { PLATFORMS, type PlatformKey } from "@/lib/labels";
import { requirePageUser } from "@/server/auth/guards";
import { CAMPAIGN_SORTS, CATEGORIES, discoverRails, listCampaigns, type CampaignSort } from "@/server/services/campaigns";
import type { Prisma } from "@prisma/client";

export const metadata: Metadata = { title: "Discover" };

const PAGE_SIZE = 12;

type Row = {
  id: string;
  name: string;
  brandName: string;
  imageUrl: string | null;
  category: DiscoverCampaign["category"];
  createdAt: Date;
  allowedPlatforms: PlatformKey[];
  cpm: Prisma.Decimal;
  totalBudget: Prisma.Decimal;
  usedBudget: Prisma.Decimal;
  joined: boolean;
};

function toView(c: Row): DiscoverCampaign {
  const remaining = c.totalBudget.sub(c.usedBudget);
  return {
    id: c.id,
    name: c.name,
    brandName: c.brandName,
    imageUrl: c.imageUrl,
    category: c.category,
    createdAt: c.createdAt.toISOString(),
    allowedPlatforms: c.allowedPlatforms,
    payPerMillion: c.cpm.mul(1000).toFixed(2),
    remaining: (remaining.isNegative() ? remaining.mul(0) : remaining).toFixed(2),
    usedPct: c.totalBudget.gt(0) ? c.usedBudget.div(c.totalBudget).mul(100).toNumber() : 0,
    joined: c.joined,
  };
}

export default async function Discover({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const user = await requirePageUser();
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const platform = PLATFORMS.includes(sp.platform as PlatformKey) ? (sp.platform as PlatformKey) : undefined;
  const category = CATEGORIES.find((c) => c === sp.category);
  const sort: CampaignSort = CAMPAIGN_SORTS.find((s) => s === sp.sort) ?? "popular";
  const search = sp.search?.slice(0, 100) || undefined;
  const browsing = !search && !category && !platform && page === 1;

  const [data, rails] = await Promise.all([
    listCampaigns({ search, platform, category, sort, skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE }, { forClipperId: user.id }),
    browsing ? discoverRails(user.id) : null,
  ]);
  const items = data.items.map(toView);

  return (
    <>
      <PageHeader title="Discover" description="Find campaigns that fit your content, post clips, get paid for views." />
      <Suspense>
        <DiscoverControls />
      </Suspense>

      {rails && rails.featured.length > 0 && <FeaturedCarousel items={rails.featured.map(toView)} />}

      {rails && rails.forYou.length > 0 && (
        <section aria-label="For you" className="mb-10">
          <h2 className="mb-3 text-lg font-semibold">For You</h2>
          <div className="-mx-1 flex snap-x gap-4 overflow-x-auto px-1 pb-2 [scrollbar-width:thin]">
            {rails.forYou.map((c) => (
              <CampaignTile key={c.id} c={toView(c)} className="w-[280px] shrink-0 snap-start sm:w-[300px]" />
            ))}
          </div>
        </section>
      )}

      <section aria-label="All campaigns">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">
            {browsing ? "All campaigns" : "Results"} <span className="ml-1 text-sm font-normal text-muted">{data.total.toLocaleString("en-US")}</span>
          </h2>
          <Suspense>
            <SortSelect value={sort} />
          </Suspense>
        </div>
        {items.length === 0 ? (
          <Card>
            <EmptyState
              icon={<Compass size={22} />}
              title={browsing ? "No live campaigns right now." : "No campaigns match those filters."}
              description={browsing ? "New campaigns are added often — check back soon." : "Try another category, platform or search."}
            />
          </Card>
        ) : (
          <>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {items.map((c) => <CampaignTile key={c.id} c={c} />)}
            </div>
            <Pagination page={page} pageSize={PAGE_SIZE} total={data.total} params={{ search, platform, category, sort }} />
          </>
        )}
      </section>
    </>
  );
}
