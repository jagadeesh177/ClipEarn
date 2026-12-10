import type { Metadata } from "next";
import { ActionButton } from "@/components/actions";
import { FilterBar, Pagination, SearchFilter, SelectFilter } from "@/components/filter-bar";
import { CreateStaffForm } from "@/components/manager/settings-form";
import { Card, CardHeader, PageHeader, StatusBadge, Table, Td, Th } from "@/components/ui/primitives";
import { date } from "@/lib/format";
import type { Prisma } from "@prisma/client";
import { getCurrentUser } from "@/server/auth/session";
import { db } from "@/server/db";

export const metadata: Metadata = { title: "Users & Staff" };
const PAGE = 25;
const ROLES = ["CLIPPER", "MANAGER", "ADMIN"] as const;

export default async function AdminUsers({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const me = await getCurrentUser();
  const page = Math.max(1, Number(sp.page) || 1);
  const role = ROLES.find((r) => r === sp.role);
  const search = sp.search?.slice(0, 100) || undefined;
  const where: Prisma.UserWhereInput = {
    ...(role ? { role } : {}),
    ...(search ? { OR: [{ username: { contains: search, mode: "insensitive" } }, { loginEmail: { contains: search, mode: "insensitive" } }, { discordId: search }] } : {}),
  };
  const [users, total] = await Promise.all([
    db.user.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * PAGE, take: PAGE, select: { id: true, username: true, loginEmail: true, discordId: true, role: true, status: true, createdAt: true, lastLoginAt: true, isDevData: true } }),
    db.user.count({ where }),
  ]);

  return (
    <>
      <PageHeader title="Users & Staff" description="Manage roles and account status. Role changes sign the user out everywhere." />
      <Card className="mb-6">
        <CardHeader title="Create manager / admin" />
        <div className="p-5"><CreateStaffForm /></div>
      </Card>
      <FilterBar>
        <SearchFilter value={search} placeholder="Name, email or Discord ID" />
        <SelectFilter name="role" label="Role" value={role} options={ROLES.map((r) => [r, r])} />
      </FilterBar>
      <Card>
        <Table>
          <thead><tr><Th>User</Th><Th>Login</Th><Th>Role</Th><Th>Status</Th><Th>Joined</Th><Th>Last login</Th><Th>Actions</Th></tr></thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id}>
                <Td>{u.username}{u.isDevData && <span className="ml-2 text-[10px] uppercase text-warn">dev seed</span>}</Td>
                <Td className="text-xs text-muted">{u.loginEmail ?? (u.discordId ? `Discord ${u.discordId}` : "—")}</Td>
                <Td><StatusBadge status={u.role} /></Td>
                <Td><StatusBadge status={u.status} /></Td>
                <Td className="text-xs">{date(u.createdAt)}</Td>
                <Td className="text-xs">{date(u.lastLoginAt)}</Td>
                <Td>
                  {u.id !== me?.id && (
                    <div className="flex flex-wrap gap-1">
                      {ROLES.filter((r) => r !== u.role).map((r) => (
                        <ActionButton key={r} endpoint={`/api/admin/users/${u.id}/role`} body={{ role: r }} success={`Role changed to ${r.toLowerCase()}`} confirm={`Change ${u.username}'s role to ${r}?`} variant="ghost">→ {r.toLowerCase()}</ActionButton>
                      ))}
                      {u.status !== "BANNED" ? (
                        <ActionButton endpoint={`/api/manager/users/${u.id}/status`} body={{ status: "BANNED" }} success="User banned" promptReason="Ban reason:" variant="danger">Ban</ActionButton>
                      ) : (
                        <ActionButton endpoint={`/api/manager/users/${u.id}/status`} body={{ status: "ACTIVE" }} success="Ban lifted" promptReason="Reason for lifting the ban:">Unban</ActionButton>
                      )}
                    </div>
                  )}
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
        <Pagination page={page} pageSize={PAGE} total={total} params={{ search, role }} />
      </Card>
    </>
  );
}
