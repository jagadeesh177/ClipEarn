import ManagerLayout from "../manager/(app)/layout";
import { ADMIN, requirePageRole } from "@/server/auth/guards";

export const dynamic = "force-dynamic";

/** /admin/* reuses the staff shell but is restricted to ADMIN. */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requirePageRole(ADMIN, "/manager/login");
  return <ManagerLayout>{children}</ManagerLayout>;
}
