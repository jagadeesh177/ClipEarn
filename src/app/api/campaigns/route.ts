import { z } from "zod";
import { requireApiUser } from "@/server/auth/guards";
import { handler, parseQuery, serialize } from "@/server/http";
import { offsetQuery, skipTake } from "@/server/pagination";
import { CAMPAIGN_SORTS, CATEGORIES, listCampaigns } from "@/server/services/campaigns";

const q = offsetQuery.extend({
  search: z.string().trim().max(100).optional(),
  platform: z.enum(["INSTAGRAM", "TIKTOK", "YOUTUBE"]).optional(),
  status: z.enum(["ACTIVE", "PAUSED", "ENDED"]).optional(),
  category: z.enum(CATEGORIES).optional(),
  sort: z.enum(CAMPAIGN_SORTS).optional(),
});

export const GET = handler(async (req) => {
  const user = await requireApiUser();
  const f = parseQuery(req, q);
  return serialize(await listCampaigns({ ...f, ...skipTake(f) }, { forClipperId: user.id }));
});
