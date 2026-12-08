import { z } from "zod";
import { requireApiRole, STAFF } from "@/server/auth/guards";
import { clientIp } from "@/server/auth/session";
import { handler, parseBody } from "@/server/http";
import { resolveFlag } from "@/server/services/fraud";

const body = z.object({ outcome: z.enum(["RESOLVED", "DISMISSED"]), resolution: z.string().trim().min(3).max(500) });

export const POST = handler<{ id: string }>(async (req, { params }) => {
  const user = await requireApiRole(STAFF);
  const { outcome, resolution } = await parseBody(req, body);
  await resolveFlag(user.id, (await params).id, outcome, resolution, await clientIp());
  return { ok: true };
});
