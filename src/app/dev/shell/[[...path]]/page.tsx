import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CampaignTile } from "@/components/discover/campaign-tile";
import { DiscoverControls, SortSelect } from "@/components/discover/discover-controls";
import { FeaturedCarousel } from "@/components/discover/featured-carousel";
import type { DiscoverCampaign } from "@/components/discover/types";
import { AppShell } from "@/components/layout/app-shell";
import { ClipperShell } from "@/components/layout/clipper-shell";
import { PageHeader, StatCard } from "@/components/ui/primitives";

export const dynamic = "force-dynamic";

const day = 86_400_000;
const SAMPLE: DiscoverCampaign[] = [
  { id: "s1", name: "Summer Drop — Fan Edits", brandName: "Northwave Records", imageUrl: null, category: "MUSIC", createdAt: new Date(Date.now() - 5 * day).toISOString(), allowedPlatforms: ["TIKTOK", "INSTAGRAM"], payPerMillion: "1000.00", remaining: "1479.00", usedPct: 26, joined: false },
  { id: "s2", name: "Podcast Highlights [CLIPPING]", brandName: "Late Night Talks", imageUrl: null, category: "CLIPPING", createdAt: new Date(Date.now() - 10 * 3_600_000).toISOString(), allowedPlatforms: ["TIKTOK", "YOUTUBE", "INSTAGRAM"], payPerMillion: "2000.00", remaining: "850.00", usedPct: 57, joined: true },
  { id: "s3", name: "Logo Mid-roll Placement", brandName: "Arcfield", imageUrl: null, category: "LOGO", createdAt: new Date(Date.now() - 12 * day).toISOString(), allowedPlatforms: ["YOUTUBE"], payPerMillion: "350.00", remaining: "53.00", usedPct: 95, joined: false },
  { id: "s4", name: "Unboxing Reactions", brandName: "Kitecraft", imageUrl: null, category: "UGC", createdAt: new Date(Date.now() - 30 * day).toISOString(), allowedPlatforms: ["INSTAGRAM"], payPerMillion: "3250.50", remaining: "9516.00", usedPct: 4, joined: false },
];

/** DEVELOPMENT ONLY: the clipper shell + Discover with sample data, no login or database. */
export default async function DevShell({ searchParams }: { searchParams: Promise<{ staff?: string }> }) {
  if (process.env.NODE_ENV === "production") notFound();
  if ((await searchParams).staff) {
    return (
      <AppShell
        nav={[
          { title: "Manage", items: [{ href: "/dev/shell", label: "Dashboard", icon: "dashboard" }, { href: "/manager/campaigns", label: "Campaigns", icon: "campaigns" }, { href: "/manager/submissions", label: "Submissions", icon: "submissions" }, { href: "/manager/payouts", label: "Payouts", icon: "payouts" }] },
          { title: "Admin", items: [{ href: "/manager/settings", label: "Settings", icon: "settings" }] },
        ]}
        user={{ username: "demo_admin", avatarUrl: null, role: "ADMIN" }}
        homeHref="/dev/shell"
        notificationsHref="/manager/notifications"
      >
        <PageHeader title="Dashboard" description="Overview of all campaigns." />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard label="Live campaigns" value="4" />
          <StatCard label="Pending review" value="12" />
          <StatCard label="Views this week" value="1.2M" />
          <StatCard label="Paid out" value="$3,420" />
        </div>
      </AppShell>
    );
  }
  return (
    <ClipperShell user={{ username: "demo_clipper", avatarUrl: null, role: "CLIPPER" }} balance="$0">
      <Suspense><DiscoverControls /></Suspense>
      <FeaturedCarousel items={SAMPLE} />
      <section className="mb-10">
        <h2 className="mb-3 text-lg font-semibold">For You</h2>
        <div className="-mx-1 flex gap-4 overflow-x-auto px-1 pb-2">{SAMPLE.map((c) => <CampaignTile key={c.id} c={c} className="w-[280px] shrink-0 sm:w-[300px]" />)}</div>
      </section>
      <div className="mb-4 flex items-center justify-between"><h2 className="text-lg font-semibold">All campaigns <span className="ml-1 text-sm font-normal text-muted">4</span></h2><Suspense><SortSelect value="popular" /></Suspense></div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{SAMPLE.map((c) => <CampaignTile key={c.id} c={c} />)}</div>
    </ClipperShell>
  );
}
