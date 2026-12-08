import { z } from "zod";
import { requireApiRole, STAFF } from "@/server/auth/guards";
import { clientIp } from "@/server/auth/session";
import { handler, parseBody, parseQuery, serialize } from "@/server/http";
import { offsetQuery, skipTake } from "@/server/pagination";
import { campaignInputSchema, createCampaign, listCampaigns } from "@/server/services/campaigns";

const q = offsetQuery.extend({
  search: z.string().trim().max(100).optional(),
  platform: z.enum(["INSTAGRAM", "TIKTOK", "YOUTUBE"]).optional(),
  status: z.enum(["DRAFT", "ACTIVE", "PAUSED", "ENDED", "CANCELLED"]).optional(),
});

export const GET = handler(async (req) => {
  await requireApiRole(STAFF);
  const f = parseQuery(req, q);
  return serialize(await listCampaigns({ ...f, ...skipTake(f) }, { staff: true }));
});

export const POST = handler(async (req) => {
  const user = await requireApiRole(STAFF);
  const { publish, campaign } = await parseBody(req, z.object({ publish: z.boolean().default(false), campaign: campaignInputSchema }));
  const c = await createCampaign(user.id, campaign, publish, await clientIp());
  return serialize({ id: c.id, status: c.status });
}, { rateLimit: 20 });
