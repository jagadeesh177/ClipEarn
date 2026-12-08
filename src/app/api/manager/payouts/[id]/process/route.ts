import { z } from "zod";
import { requireApiRole, STAFF } from "@/server/auth/guards";
import { clientIp } from "@/server/auth/session";
import { handler, parseBody, serialize } from "@/server/http";
import { processPayout } from "@/server/services/payouts";

const body = z.object({
  action: z.enum(["PROCESSING", "PAID", "FAILED", "CANCELLED"]),
  transactionId: z.string().trim().max(200).optional(),
  failureReason: z.string().trim().max(500).optional(),
});

export const POST = handler<{ id: string }>(async (req, { params }) => {
  const user = await requireApiRole(STAFF);
  const input = await parseBody(req, body);
  return serialize({ payout: await processPayout(user.id, (await params).id, input, await clientIp()) });
});
