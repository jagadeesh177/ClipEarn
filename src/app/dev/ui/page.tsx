import { notFound } from "next/navigation";
import { Suspense } from "react";
import { FeedbackGallery } from "@/components/dev/feedback-gallery";
import { CampaignTile } from "@/components/discover/campaign-tile";
import { DiscoverControls, SortSelect } from "@/components/discover/discover-controls";
import { FeaturedCarousel } from "@/components/discover/featured-carousel";
import type { DiscoverCampaign } from "@/components/discover/types";
import {
  CardGridSkeleton,
  ChartSkeleton,
  DetailSkeleton,
  FilterBarSkeleton,
  ListSkeleton,
  PageHeaderSkeleton,
  StatGridSkeleton,
  TableSkeleton,
} from "@/components/skeletons";

export const dynamic = "force-dynamic";

const day = 86_400_000;
const SAMPLE: DiscoverCampaign[] = [
  { id: "s1", name: "Summer Drop — Fan Edits", brandName: "Northwave Records", imageUrl: null, category: "MUSIC", createdAt: new Date(Date.now() - 5 * day).toISOString(), allowedPlatforms: ["TIKTOK", "INSTAGRAM"], payPerMillion: "1000.00", remaining: "1479.00", usedPct: 26, joined: false },
  { id: "s2", name: "Podcast Highlights [CLIPPING]", brandName: "Late Night Talks", imageUrl: null, category: "CLIPPING", createdAt: new Date(Date.now() - 10 * 3_600_000).toISOString(), allowedPlatforms: ["TIKTOK", "YOUTUBE", "INSTAGRAM"], payPerMillion: "2000.00", remaining: "850.00", usedPct: 57, joined: true },
  { id: "s3", name: "Logo Mid-roll Placement", brandName: "Arcfield", imageUrl: null, category: "LOGO", createdAt: new Date(Date.now() - 12 * day).toISOString(), allowedPlatforms: ["YOUTUBE"], payPerMillion: "350.00", remaining: "53.00", usedPct: 95, joined: false },
  { id: "s4", name: "Unboxing Reactions", brandName: "Kitecraft", imageUrl: null, category: "UGC", createdAt: new Date(Date.now() - 30 * day).toISOString(), allowedPlatforms: ["INSTAGRAM"], payPerMillion: "3250.50", remaining: "9516.00", usedPct: 4, joined: false },
];

/**
 * DEVELOPMENT ONLY component gallery for the three feedback levels (button spinner,
 * skeletons, toasts). Needs no database. Returns 404 in production.
 */
export default function DevUiGallery() {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <main className="mx-auto max-w-6xl space-y-10 px-4 py-10">
      <h1 className="text-2xl font-semibold">Feedback components (dev only)</h1>
      <FeedbackGallery />
      <section id="discover">
        <h2 className="mb-4 text-lg font-semibold">Discover</h2>
        <Suspense><DiscoverControls /></Suspense>
        <FeaturedCarousel items={SAMPLE} />
        <div className="mb-4 flex justify-end"><Suspense><SortSelect value="popular" /></Suspense></div>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{SAMPLE.map((c) => <CampaignTile key={c.id} c={c} />)}</div>
      </section>
      <section id="skeletons" className="space-y-6">
        <h2 className="text-lg font-semibold">Skeletons</h2>
        <PageHeaderSkeleton action />
        <StatGridSkeleton />
        <FilterBarSkeleton />
        <TableSkeleton rows={4} cols={5} />
        <CardGridSkeleton count={3} />
        <ListSkeleton count={2} />
        <ChartSkeleton />
        <DetailSkeleton />
      </section>
    </main>
  );
}
