import { z } from "zod";
import { requireApiUser } from "@/server/auth/guards";
import { handler, parseQuery, serialize } from "@/server/http";
import { cursorQuery } from "@/server/pagination";
import { listMySubmissions } from "@/server/services/submissions";

const q = cursorQuery.extend({
  campaignId: z.string().max(40).optional(),
  status: z.enum(["PENDING", "APPROVED", "REJECTED", "PAUSED", "REMOVED"]).optional(),
});

export const GET = handler(async (req) => {
  const user = await requireApiUser();
  return serialize(await listMySubmissions(user.id, parseQuery(req, q)));
});
