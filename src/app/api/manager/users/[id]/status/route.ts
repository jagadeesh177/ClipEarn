import { z } from "zod";
import { requireApiRole, STAFF } from "@/server/auth/guards";
import { clientIp } from "@/server/auth/session";
import { handler, parseBody } from "@/server/http";
import { setUserStatus } from "@/server/services/users";

const body = z.object({ status: z.enum(["ACTIVE", "SUSPENDED", "BANNED"]), reason: z.string().trim().min(3).max(500) });

export const POST = handler<{ id: string }>(async (req, { params }) => {
  const user = await requireApiRole(STAFF);
  const { status, reason } = await parseBody(req, body);
  await setUserStatus(user, (await params).id, status, reason, await clientIp());
  return { ok: true };
});
