import { ScrollText } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { FilterBar, SelectFilter } from "@/components/filter-bar";
import { Card, EmptyState, PageHeader, Table, Td, Th, buttonClass } from "@/components/ui/primitives";
import { dateTime } from "@/lib/format";
import { ADMIN, requirePageRole } from "@/server/auth/guards";
import { db } from "@/server/db";

export const metadata: Metadata = { title: "Audit Logs" };

const ACTIONS = [
  "LOGIN", "USER_CREATED", "CAMPAIGN_CREATED", "CAMPAIGN_EDITED", "CAMPAIGN_STATUS_CHANGED", "CAMPAIGN_CPM_CHANGED", "CAMPAIGN_BUDGET_CHANGED",
  "CAMPAIGN_JOINED", "SUBMISSION_CREATED", "SUBMISSION_APPROVED", "SUBMISSION_REJECTED", "SOCIAL_ACCOUNT_CONNECTED", "SOCIAL_ACCOUNT_VERIFIED",
  "SOCIAL_ACCOUNT_DISCONNECTED", "PAYOUT_CREATED", "PAYOUT_PROCESSING", "PAYOUT_PAID", "PAYOUT_FAILED", "PAYOUT_METHOD_CHANGED", "USER_STATUS_CHANGED",
  "USER_ROLE_CHANGED", "MANAGER_CREATED", "FRAUD_FLAG_RESOLVED", "SETTING_CHANGED", "CREDENTIALS_CHANGED", "CAMPAIGN_EXPORTED",
];

function summarize(v: unknown): string {
  if (v == null) return "";
  const s = JSON.stringify(v);
  return s.length > 160 ? s.slice(0, 157) + "…" : s;
}

export default async function AuditLogs({ searchParams }: { searchParams: Promise<{ action?: string; cursor?: string }> }) {
  await requirePageRole(ADMIN, "/manager/login");
  const sp = await searchParams;
  const action = ACTIONS.find((a) => a === sp.action);
  const rows = await db.auditLog.findMany({
    where: action ? { action } : {},
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: 51,
    ...(sp.cursor ? { cursor: { id: sp.cursor }, skip: 1 } : {}),
    include: { actor: { select: { username: true, role: true } } },
  });
  const next = rows.length > 50 ? rows[49]!.id : null;
  const items = rows.slice(0, 50);

  return (
    <>
      <PageHeader title="Audit Logs" description="Every sensitive operation, with before/after values. Rows cannot be deleted." />
      <FilterBar>
        <SelectFilter name="action" label="Action" value={action} options={ACTIONS.map((a) => [a, a.replace(/_/g, " ").toLowerCase()])} />
      </FilterBar>
      <Card>
        {items.length === 0 ? (
          <EmptyState icon={<ScrollText size={22} />} title="No audit entries" />
        ) : (
          <Table>
            <thead><tr><Th>When</Th><Th>Actor</Th><Th>Action</Th><Th>Target</Th><Th>Old → New</Th><Th>IP</Th></tr></thead>
            <tbody>
              {items.map((l) => (
                <tr key={l.id} className="align-top">
                  <Td className="whitespace-nowrap text-xs">{dateTime(l.createdAt)}</Td>
                  <Td>{l.actor ? `${l.actor.username}` : <span className="text-muted">system</span>}{l.actor && <p className="text-[10px] uppercase text-muted">{l.actor.role}</p>}</Td>
                  <Td className="font-mono text-xs">{l.action}</Td>
                  <Td className="text-xs">{l.targetType}<p className="font-mono text-muted">{l.targetId}</p></Td>
                  <Td className="max-w-md break-all font-mono text-[11px] text-muted">
                    {l.oldValue != null && <p>− {summarize(l.oldValue)}</p>}
                    {l.newValue != null && <p className="text-fg/80">+ {summarize(l.newValue)}</p>}
                  </Td>
                  <Td className="font-mono text-xs text-muted">{l.ip ?? "—"}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
      {next && (
        <div className="mt-4 text-center">
          <Link className={buttonClass({ variant: "secondary" })} href={`?${new URLSearchParams({ ...(action ? { action } : {}), cursor: next })}`}>Older</Link>
        </div>
      )}
    </>
  );
}
