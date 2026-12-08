import { z } from "zod";
import { requireApiUser } from "@/server/auth/guards";
import { clientIp } from "@/server/auth/session";
import { handler, parseBody } from "@/server/http";
import { setPayoutMethod } from "@/server/services/payouts";

const body = z.object({ method: z.string().min(2).max(40), destination: z.string().trim().min(3).max(200) });

export const PUT = handler(async (req) => {
  const user = await requireApiUser();
  const { method, destination } = await parseBody(req, body);
  await setPayoutMethod(user.id, method, destination, await clientIp());
  return { ok: true };
}, { rateLimit: 10 });
