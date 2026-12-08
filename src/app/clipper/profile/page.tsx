import type { Metadata } from "next";
import { AccountRow, AddAccount } from "@/components/clipper/social-accounts";
import { Card, CardHeader, EmptyState, Notice, PageHeader, StatCard, StatusBadge } from "@/components/ui/primitives";
import { date, num, usd } from "@/lib/format";
import { requirePageUser } from "@/server/auth/guards";
import { loadIntegrationConfig } from "@/server/integrations-config";
import { providerStatus } from "@/server/providers/social";
import { listAccounts } from "@/server/services/social-accounts";
import { getProfile } from "@/server/services/users";

export const metadata: Metadata = { title: "Profile & Accounts" };

export default async function ProfilePage({ searchParams }: { searchParams: Promise<{ error?: string; connected?: string }> }) {
  const user = await requirePageUser();
  const sp = await searchParams;
  const [profile, accounts] = await Promise.all([getProfile(user.id), listAccounts(user.id)]);
  await loadIntegrationConfig();
  const providers = providerStatus();

  return (
    <>
      <PageHeader title="Profile & Accounts" description="Your ClipEarn profile and connected social accounts." />
      {sp.error && <div className="mb-4"><Notice tone="bad">{sp.error}</Notice></div>}
      {sp.connected && <div className="mb-4"><Notice tone="ok">Account linked. Add the verification code to your bio and click Verify.</Notice></div>}

      <Card className="p-6">
        <div className="flex flex-wrap items-center gap-4">
          {profile.avatarUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={profile.avatarUrl} alt="" className="h-16 w-16 rounded-full border border-border" />
          ) : (
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-surface-2 text-xl font-semibold">{profile.username.slice(0, 1)}</div>
          )}
          <div className="flex-1">
            <p className="text-lg font-semibold">{profile.username}</p>
            <p className="text-xs text-muted">Discord connected · member since {date(profile.createdAt)}</p>
          </div>
          <StatusBadge status={profile.status} />
        </div>
        <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard label="Total views" value={num(profile.totalViews)} />
          <StatCard label="Total earnings" value={usd(profile.totalEarnings.toString())} />
          <StatCard label="Approved clips" value={`${num(profile.approvedClips)} / ${num(profile.submittedClips)}`} />
          <StatCard label="Campaigns joined" value={num(profile.campaignsJoined)} />
        </div>
      </Card>

      <Card className="mt-6">
        <CardHeader title="Connected Accounts" description="You can only submit clips from verified accounts." />
        <div className="space-y-3 p-5">
          {accounts.length === 0 ? (
            <EmptyState title="No connected accounts" description="Connect a TikTok, Instagram or YouTube account to start submitting clips." />
          ) : (
            accounts.map((a) => (
              <AccountRow
                key={a.id}
                canEdit={user.status === "ACTIVE"}
                a={{ ...a, verifiedAt: a.verifiedAt?.toISOString() ?? null, verificationRequestedAt: a.verificationRequestedAt?.toISOString() ?? null, manual: providers.find((p) => p.platform === a.platform)?.manual }}
              />
            ))
          )}
          {user.status === "ACTIVE" && (
            <div className="border-t border-border pt-5">
              <AddAccount providers={providers} />
            </div>
          )}
        </div>
      </Card>
    </>
  );
}
