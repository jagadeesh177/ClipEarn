import { CheckCircle2, ClipboardList, Coins, LineChart, Megaphone } from "lucide-react";
import type { Metadata } from "next";
import { PerformanceChart } from "@/components/charts/performance-chart";
import { RangeTabs } from "@/components/filter-bar";
import { Card, CardHeader, EmptyState, LinkButton, PageHeader, StatCard } from "@/components/ui/primitives";
import { num, usd } from "@/lib/format";
import { requirePageUser } from "@/server/auth/guards";
import { clipperDashboard } from "@/server/services/stats";

export const metadata: Metadata = { title: "Dashboard" };

export default async function ClipperDashboard({ searchParams }: { searchParams: Promise<{ days?: string }> }) {
  const user = await requirePageUser();
  const daysParam = (await searchParams).days;
  const days = daysParam === "7" ? 7 : daysParam === "90" ? 90 : 30;
  const s = await clipperDashboard(user.id, days);
  const hasData = s.series.some((d) => d.earnings > 0 || d.views > 0);

  return (
    <>
      <PageHeader title={`Welcome back, ${user.username}!`} description="Here's an overview of your performance." />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total submissions" value={num(s.totalSubmissions)} icon={<ClipboardList size={18} />} />
        <StatCard label="Approved" value={num(s.approved)} icon={<CheckCircle2 size={18} />} />
        <StatCard label="Total earnings" value={usd(s.totalEarnings.toString())} hint={`${num(s.totalViews)} eligible views`} icon={<Coins size={18} />} />
        <StatCard label="Active campaigns" value={num(s.activeCampaigns)} icon={<Megaphone size={18} />} />
      </div>

      <Card className="mt-6">
        <CardHeader
          title="Performance"
          description="Daily earnings and newly eligible views (UTC days)"
          action={<RangeTabs value={String(days)} options={[["7", "7 days"], ["30", "30 days"], ["90", "90 days"]]} />}
        />
        <div className="p-4">
          {hasData ? (
            <PerformanceChart data={s.series} />
          ) : (
            <EmptyState
              icon={<LineChart size={22} />}
              title="Your earnings chart will appear once you start earning."
              description="Join a campaign, submit a clip and get it approved — views sync about every 8 hours."
              action={<LinkButton href="/clipper/campaigns">Discover campaigns</LinkButton>}
            />
          )}
        </div>
      </Card>
    </>
  );
}
