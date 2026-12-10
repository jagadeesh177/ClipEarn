import { BadgeCheck, ExternalLink } from "lucide-react";
import type { Metadata } from "next";
import { ActionButton, CopyButton } from "@/components/actions";
import { PlatformIcon } from "@/components/ui/platform";
import { Badge, Card, CardHeader, EmptyState, Notice, PageHeader, Table, Td, Th } from "@/components/ui/primitives";
import { timeAgo } from "@/lib/format";
import { manualPlatforms } from "@/server/providers/social";
import { listPendingVerifications } from "@/server/services/social-accounts";

export const metadata: Metadata = { title: "Verifications" };

/** Staff bio-check queue for manager-verified platforms (Instagram / TikTok without API access). */
export default async function VerificationsPage() {
  const rows = await listPendingVerifications();
  const requested = rows.filter((r) => r.verificationRequestedAt);
  const waiting = rows.filter((r) => !r.verificationRequestedAt);
  const platforms = manualPlatforms();

  const table = (items: typeof rows) => (
    <Table>
      <thead>
        <tr><Th>Account</Th><Th>Clipper</Th><Th>Code to find in bio</Th><Th>Requested</Th><Th>Actions</Th></tr>
      </thead>
      <tbody>
        {items.map((a) => (
          <tr key={a.id}>
            <Td>
              <span className="flex items-center gap-2">
                <PlatformIcon platform={a.platform} />
                {a.profileUrl ? (
                  <a href={a.profileUrl} target="_blank" rel="noopener noreferrer nofollow" className="flex items-center gap-1 text-brand hover:underline">
                    @{a.username} <ExternalLink size={12} />
                  </a>
                ) : (
                  <span>@{a.username}</span>
                )}
              </span>
              {a.lastVerificationError && <p className="mt-1 text-xs text-bad">Last note: {a.lastVerificationError}</p>}
            </Td>
            <Td>
              {a.user.username}
              {a.user.status !== "ACTIVE" && <Badge tone="warn" className="ml-2">{a.user.status.toLowerCase()}</Badge>}
            </Td>
            <Td>
              {a.verificationCode ? (
                <span className="flex items-center gap-2">
                  <code className="rounded-lg border border-brand/30 bg-brand/10 px-2 py-1 font-mono text-xs text-brand">{a.verificationCode}</code>
                  <CopyButton value={a.verificationCode} />
                </span>
              ) : (
                "—"
              )}
            </Td>
            <Td className="whitespace-nowrap text-xs text-muted">{a.verificationRequestedAt ? timeAgo(a.verificationRequestedAt) : "not yet"}</Td>
            <Td>
              <div className="flex flex-wrap gap-1">
                <ActionButton
                  endpoint={`/api/manager/social-accounts/${a.id}/review`}
                  body={{ approve: true }} success="Account verified"
                  variant="success"
                  confirm={`Confirm you opened @${a.username} and saw ${a.verificationCode} in the bio?`}
                >
                  Verify
                </ActionButton>
                <ActionButton
                  endpoint={`/api/manager/social-accounts/${a.id}/review`}
                  body={{ approve: false }} success="Verification rejected — the clipper was notified"
                  variant="danger"
                  promptReason="Note for the clipper (e.g. code not found in bio):"
                >
                  Reject
                </ActionButton>
              </div>
            </Td>
          </tr>
        ))}
      </tbody>
    </Table>
  );

  return (
    <>
      <PageHeader
        title="Verifications"
        description="Instagram and TikTok accounts are verified by staff until their platform APIs are connected. Open the profile, check the code is in the bio, then verify."
      />
      <div className="mb-6">
        <Notice tone="info">
          Manager-verified platforms: {platforms.length ? platforms.join(", ") : "none"}. Only verify when you can see the exact code in the bio of that exact handle — this is what prevents
          people claiming someone else&apos;s account.
        </Notice>
      </div>
      <Card>
        <CardHeader title={`Waiting for review (${requested.length})`} description="The clipper added the code and asked for a check." />
        {requested.length ? table(requested) : <EmptyState icon={<BadgeCheck size={22} />} title="Nothing to review" />}
      </Card>
      {waiting.length > 0 && (
        <Card className="mt-6">
          <CardHeader title={`Connected, not yet requested (${waiting.length})`} description="The clipper hasn't clicked “Request verification” yet." />
          {table(waiting)}
        </Card>
      )}
    </>
  );
}
