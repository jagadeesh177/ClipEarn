import { Users } from "lucide-react";
import type { Metadata } from "next";
import { ActionButton } from "@/components/actions";
import { FilterBar, Pagination, SearchFilter, SelectFilter } from "@/components/filter-bar";
import { PlatformIcon } from "@/components/ui/platform";
import { Card, EmptyState, PageHeader, StatusBadge, Table, Td, Th } from "@/components/ui/primitives";
import { num, usd } from "@/lib/format";
import { getCurrentUser } from "@/server/auth/session";
import { listClippers } from "@/server/services/users";

export const metadata: Metadata = { title: "Clippers" };
const PAGE = 25;

export default async function ClippersPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const me = await getCurrentUser();
  const page = Math.max(1, Number(sp.page) || 1);
  const status = (["ACTIVE", "SUSPENDED", "BANNED"] as const).find((s) => s === sp.status);
  const search = sp.search?.slice(0, 100) || undefined;
  const data = await listClippers({ search, status, skip: (page - 1) * PAGE, take: PAGE });

  return (
    <>
      <PageHeader title="Clippers" description="Search clippers, review their activity, and suspend accounts when necessary." />
      <FilterBar>
        <SearchFilter value={search} placeholder="Username or Discord ID" />
        <SelectFilter name="status" label="Account status" value={status} options={[["ACTIVE", "Active"], ["SUSPENDED", "Suspended"], ["BANNED", "Banned"]]} />
      </FilterBar>
      <Card>
        {data.items.length === 0 ? (
          <EmptyState icon={<Users size={22} />} title="No clippers found" />
        ) : (
          <Table>
            <thead><tr><Th>Clipper</Th><Th>Discord ID</Th><Th>Accounts</Th><Th className="text-right">Campaigns</Th><Th className="text-right">Clips (approved)</Th><Th className="text-right">Eligible views</Th><Th className="text-right">Earnings</Th><Th>Status</Th><Th>Actions</Th></tr></thead>
            <tbody>
              {data.items.map((u) => (
                <tr key={u.id}>
                  <Td className="font-medium">{u.username}</Td>
                  <Td className="font-mono text-xs text-muted">{u.discordId ?? "—"}</Td>
                  <Td>
                    <span className="flex flex-wrap gap-1">
                      {u.socialAccounts.map((a) => (
                        <span key={a.platform + a.username} title={`@${a.username} (${a.verificationStatus})`} className={a.verificationStatus === "VERIFIED" ? "" : "opacity-40"}>
                          <PlatformIcon platform={a.platform} />
                        </span>
                      ))}
                      {u.socialAccounts.length === 0 && <span className="text-xs text-muted">none</span>}
                    </span>
                  </Td>
                  <Td className="tabular text-right">{num(u._count.memberships)}</Td>
                  <Td className="tabular text-right">{num(u._count.submissions)} ({num(u.approvedClips)})</Td>
                  <Td className="tabular text-right">{num(u.totalViews)}</Td>
                  <Td className="tabular text-right">{usd(u.totalEarnings.toString())}</Td>
                  <Td><StatusBadge status={u.status} /></Td>
                  <Td>
                    <div className="flex flex-wrap gap-1">
                      {u.status === "ACTIVE" ? (
                        <ActionButton endpoint={`/api/manager/users/${u.id}/status`} body={{ status: "SUSPENDED" }} success="User suspended" promptReason={`Reason for suspending ${u.username}:`} variant="danger">Suspend</ActionButton>
                      ) : (
                        (u.status === "SUSPENDED" || me?.role === "ADMIN") && (
                          <ActionButton endpoint={`/api/manager/users/${u.id}/status`} body={{ status: "ACTIVE" }} success="Account reactivated" promptReason={`Reason for reactivating ${u.username}:`}>Reactivate</ActionButton>
                        )
                      )}
                      {me?.role === "ADMIN" && u.status !== "BANNED" && (
                        <ActionButton endpoint={`/api/manager/users/${u.id}/status`} body={{ status: "BANNED" }} success="User banned" promptReason={`Reason for banning ${u.username} (history is kept):`} variant="danger">Ban</ActionButton>
                      )}
                    </div>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
        <Pagination page={page} pageSize={PAGE} total={data.total} params={{ search, status }} />
      </Card>
    </>
  );
}
