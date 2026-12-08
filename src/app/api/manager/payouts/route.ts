import { z } from "zod";
import { requireApiRole, STAFF } from "@/server/auth/guards";
import { handler, parseQuery, serialize } from "@/server/http";
import { offsetQuery, skipTake } from "@/server/pagination";
import { listPayoutsForStaff } from "@/server/services/payouts";

const q = offsetQuery.extend({ status: z.enum(["PENDING", "PROCESSING", "PAID", "FAILED", "CANCELLED"]).optional() });

export const GET = handler(async (req) => {
  await requireApiRole(STAFF);
  const f = parseQuery(req, q);
  const { skip, take } = skipTake(f);
  return serialize(await listPayoutsForStaff(f.status, skip, take));
});
