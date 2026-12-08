import { z } from "zod";
import { ADMIN, requireApiRole } from "@/server/auth/guards";
import { clientIp } from "@/server/auth/session";
import { handler, parseBody } from "@/server/http";
import { createManager } from "@/server/services/users";

const body = z.object({
  username: z.string().trim().min(2).max(60),
  loginEmail: z.string().trim().email().max(200),
  password: z.string().min(12, "Use at least 12 characters").max(200),
  role: z.enum(["MANAGER", "ADMIN"]),
});

export const POST = handler(async (req) => {
  const user = await requireApiRole(ADMIN);
  const input = await parseBody(req, body);
  const m = await createManager(user.id, input, await clientIp());
  return { id: m.id };
}, { rateLimit: 10 });
