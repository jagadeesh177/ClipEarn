import { Gift } from "lucide-react";
import type { Metadata } from "next";
import { CopyButton } from "@/components/actions";
import { Card, CardHeader, EmptyState, PageHeader, StatCard, StatusBadge, Table, Td, Th } from "@/components/ui/primitives";
import { date, num } from "@/lib/format";
import { requirePageUser } from "@/server/auth/guards";
import { env } from "@/server/env";
import { getReferralSummary } from "@/server/services/referrals";

export const metadata: Metadata = { title: "Referrals" };

export default async function ReferralsPage() {
  const user = await requirePageUser();
  const r = await getReferralSummary(user.id);
  const link = `${env().APP_URL}/login?ref=${r.code}`;
  return (
    <>
      <PageHeader title="Invite & Earn" description="Invite clippers. A referral qualifies once they sign up with your link and get a clip approved." />
      <Card className="p-6">
        <p className="text-xs font-semibold uppercase tracking-wider text-muted">Your referral code</p>
        <p className="mt-1 font-mono text-2xl font-semibold text-brand">{r.code}</p>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <code className="max-w-full truncate rounded-lg border border-border bg-surface-2 px-3 py-2 text-xs">{link}</code>
          <CopyButton value={link} label="Copy link" />
        </div>
        <p className="mt-3 text-xs text-muted">Self-referrals don&apos;t count.</p>
      </Card>
      <div className="mt-6 grid gap-4 sm:grid-cols-3">
        <StatCard label="Link clicks" value={num(r.clicks)} />
        <StatCard label="Sign-ups" value={num(r.signups)} />
        <StatCard label="Qualified referrals" value={num(r.qualified)} />
      </div>
      <Card className="mt-6">
        <CardHeader title="People you referred" />
        {r.referrals.length === 0 ? (
          <EmptyState icon={<Gift size={22} />} title="No referrals yet" description="Share your link — sign-ups appear here." />
        ) : (
          <Table>
            <thead><tr><Th>Clipper</Th><Th>Joined</Th><Th>Status</Th><Th>Qualified</Th></tr></thead>
            <tbody>
              {r.referrals.map((x) => (
                <tr key={x.id}>
                  <Td>{x.referredUser.username}</Td>
                  <Td>{date(x.createdAt)}</Td>
                  <Td><StatusBadge status={x.status} /></Td>
                  <Td>{date(x.qualifiedAt)}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
    </>
  );
}
