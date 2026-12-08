import { ClipboardList, Coins, Eye, Megaphone, ShieldAlert, Timer, Users, Wallet } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Card, CardHeader, EmptyState, PageHeader, StatCard, Table, Td, Th } from "@/components/ui/primitives";
import { PlatformIcon } from "@/components/ui/platform";
import { compact, num, timeAgo, usd } from "@/lib/format";
import { db } from "@/server/db";
import { managerOverview } from "@/server/services/stats";

export const metadata: Metadata = { title: "Manager Dashboard" };

export default async function ManagerDashboard() {
  const [o, pending, flags] = await Promise.all([
    managerOverview(),
    db.submission.findMany({
      where: { status: "PENDING" },
      orderBy: { submittedAt: "asc" },
      take: 8,
      include: { user: { select: { username: true } }, campaign: { select: { name: true } } },
    }),
    db.fraudFlag.count({ where: { status: "OPEN" } }),
  ]);
  return (
    <>
      <PageHeader title="Dashboard" description="Platform overview" />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Active campaigns" value={num(o.activeCampaigns)} icon={<Megaphone size={18} />} />
        <StatCard label="Total clippers" value={num(o.totalClippers)} icon={<Users size={18} />} />
        <StatCard label="Total submissions" value={num(o.totalSubmissions)} icon={<ClipboardList size={18} />} />
        <StatCard label="Pending reviews" value={num(o.pendingReviews)} icon={<Timer size={18} />} />
        <StatCard label="Total views" value={compact(o.totalViews)} hint={`${num(o.eligibleViews)} eligible`} icon={<Eye size={18} />} />
        <StatCard label="Total earnings" value={usd(o.totalEarnings.toFixed(2))} icon={<Coins size={18} />} />
        <StatCard label="Pending payouts" value={usd(o.pendingPayouts.toString())} hint={`${o.pendingPayoutCount} request(s)`} icon={<Wallet size={18} />} />
        <Link href="/manager/fraud"><StatCard label="Open fraud flags" value={num(flags)} icon={<ShieldAlert size={18} />} /></Link>
      </div>
      <Card className="mt-6">
        <CardHeader title="Oldest pending submissions" action={<Link href="/manager/submissions?status=PENDING" className="text-xs text-brand hover:underline">Review queue →</Link>} />
        {pending.length === 0 ? (
          <EmptyState title="Review queue is empty" description="New submissions will appear here." />
        ) : (
          <Table>
            <thead><tr><Th>Clipper</Th><Th>Campaign</Th><Th>Platform</Th><Th>Waiting</Th></tr></thead>
            <tbody>
              {pending.map((s) => (
                <tr key={s.id}>
                  <Td>{s.user.username}</Td>
                  <Td>{s.campaign.name}</Td>
                  <Td><PlatformIcon platform={s.platform} /></Td>
                  <Td className="text-muted">{timeAgo(s.submittedAt)}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
    </>
  );
}
