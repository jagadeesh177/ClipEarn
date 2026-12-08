import { z } from "zod";
import { requireApiRole, STAFF } from "@/server/auth/guards";
import { clientIp } from "@/server/auth/session";
import { handler, parseBody, serialize } from "@/server/http";
import { campaignInputSchema, getCampaign, updateCampaign } from "@/server/services/campaigns";
import { campaignAnalytics } from "@/server/services/stats";

export const GET = handler<{ id: string }>(async (_req, { params }) => {
  await requireApiRole(STAFF);
  const { id } = await params;
  const [campaign, analytics] = await Promise.all([getCampaign(id, { staff: true }), campaignAnalytics(id)]);
  return serialize({ campaign, analytics });
});

export const PUT = handler<{ id: string }>(async (req, { params }) => {
  const user = await requireApiRole(STAFF);
  const { campaign } = await parseBody(req, z.object({ campaign: campaignInputSchema }));
  const c = await updateCampaign(user.id, (await params).id, campaign, await clientIp());
  return serialize({ id: c.id });
});
