import { z } from "zod";
import { requireApiRole, STAFF } from "@/server/auth/guards";
import { handler, parseQuery, serialize } from "@/server/http";
import { offsetQuery, skipTake } from "@/server/pagination";
import { listClippers } from "@/server/services/users";

const q = offsetQuery.extend({
  search: z.string().trim().max(100).optional(),
  status: z.enum(["ACTIVE", "SUSPENDED", "BANNED"]).optional(),
});

export const GET = handler(async (req) => {
  await requireApiRole(STAFF);
  const f = parseQuery(req, q);
  return serialize(await listClippers({ ...f, ...skipTake(f) }));
});
