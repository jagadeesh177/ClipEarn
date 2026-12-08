import { z } from "zod";
import { requireApiRole, STAFF } from "@/server/auth/guards";
import { handler, parseQuery, serialize } from "@/server/http";
import { offsetQuery, skipTake } from "@/server/pagination";
import { listForReview } from "@/server/services/submissions";

const reviewQuery = offsetQuery.extend({
  campaignId: z.string().max(40).optional(),
  platform: z.enum(["INSTAGRAM", "TIKTOK", "YOUTUBE"]).optional(),
  status: z.enum(["PENDING", "APPROVED", "REJECTED", "PAUSED", "REMOVED"]).optional(),
  clipper: z.string().trim().max(100).optional(),
  search: z.string().trim().max(200).optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
});

/** Server-side filtered + paginated — never loads the full table into the browser (spec §79). */
export const GET = handler(async (req) => {
  await requireApiRole(STAFF);
  const f = parseQuery(req, reviewQuery);
  return serialize(await listForReview({ ...f, ...skipTake(f) }));
});
