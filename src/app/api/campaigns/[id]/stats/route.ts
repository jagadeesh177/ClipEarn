import { requireApiUser } from "@/server/auth/guards";
import { db } from "@/server/db";
import { Errors } from "@/server/errors";
import { handler, serialize } from "@/server/http";
import { myCampaignStats } from "@/server/services/stats";

/** The caller's own "My Stats" for a campaign. */
export const GET = handler<{ id: string }>(async (_req, { params }) => {
  const user = await requireApiUser();
  const c = await db.campaign.findUnique({ where: { id: (await params).id }, select: { id: true, minimumViewsForPayout: true } });
  if (!c) throw Errors.notFound("Campaign");
  return serialize(await myCampaignStats(user.id, c.id, c.minimumViewsForPayout));
});
