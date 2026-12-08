import { z } from "zod";
import { ADMIN, requireApiRole } from "@/server/auth/guards";
import { clientIp } from "@/server/auth/session";
import { handler, parseBody } from "@/server/http";
import { setUserRole } from "@/server/services/users";

export const POST = handler<{ id: string }>(async (req, { params }) => {
  const user = await requireApiRole(ADMIN);
  const { role } = await parseBody(req, z.object({ role: z.enum(["CLIPPER", "MANAGER", "ADMIN"]) }));
  await setUserRole(user.id, (await params).id, role, await clientIp());
  return { ok: true };
});
