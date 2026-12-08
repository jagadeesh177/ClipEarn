import Link from "next/link";
import { LeaderboardTable } from "@/components/leaderboard-table";
import { Card, CardHeader, PageHeader } from "@/components/ui/primitives";
import { cn } from "@/lib/cn";
import { db } from "@/server/db";
import { campaignLeaderboard, globalLeaderboard, type GlobalMetric } from "@/server/services/leaderboard";

/** Global leaderboard (period + metric) and per-campaign leaderboards. Shared by clipper and manager areas. */
export async function LeaderboardPage({
  sp,
  highlightUserId,
}: {
  sp: { metric?: string; period?: string; campaign?: string };
  highlightUserId?: string;
}) {
  const metric: GlobalMetric = sp.metric === "earnings" || sp.metric === "clips" ? sp.metric : "views";
  const period = ["7", "30", "90", "all"].includes(sp.period ?? "") ? sp.period! : "30";
  const campaigns = await db.campaign.findMany({ where: { status: { in: ["ACTIVE", "PAUSED", "ENDED"] } }, select: { id: true, name: true }, orderBy: { createdAt: "desc" }, take: 50 });
  const campaignId = campaigns.find((c) => c.id === sp.campaign)?.id;

  const rows = campaignId
    ? (await campaignLeaderboard(campaignId, 0, 100)).items
    : await globalLeaderboard(metric, period === "all" ? null : Number(period), 100);

  const tab = (q: Record<string, string>, label: string, active: boolean) => (
    <Link key={label} href={`?${new URLSearchParams(q)}`} className={cn("rounded-lg px-3 py-1.5 text-xs", active ? "bg-surface font-medium shadow" : "text-muted hover:text-fg")}>
      {label}
    </Link>
  );

  return (
    <>
      <PageHeader title="Leaderboard" description="Rankings use eligible views from approved clips only." />
      <div className="mb-4 flex flex-wrap gap-3">
        <div className="inline-flex rounded-xl border border-border bg-surface-2 p-0.5">
          {tab({ metric, period }, "Global", !campaignId)}
          {campaigns.slice(0, 6).map((c) => tab({ campaign: c.id }, c.name, c.id === campaignId))}
        </div>
        {!campaignId && (
          <>
            <div className="inline-flex rounded-xl border border-border bg-surface-2 p-0.5">
              {(["views", "earnings", "clips"] as const).map((m) => tab({ metric: m, period }, m === "views" ? "Eligible views" : m === "earnings" ? "Earnings" : "Approved clips", m === metric))}
            </div>
            <div className="inline-flex rounded-xl border border-border bg-surface-2 p-0.5">
              {[["7", "7d"], ["30", "30d"], ["90", "90d"], ["all", "All time"]].map(([p, l]) => tab({ metric, period: p! }, l!, p === period))}
            </div>
          </>
        )}
      </div>
      <Card>
        <CardHeader title={campaignId ? campaigns.find((c) => c.id === campaignId)!.name : "Global leaderboard"} />
        <LeaderboardTable rows={rows.map((r) => ({ ...r, earnings: r.earnings.toString() }))} highlightUserId={highlightUserId} />
      </Card>
    </>
  );
}
