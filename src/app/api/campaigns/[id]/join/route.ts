import { assertActive, CLIPPER, requireApiRole } from "@/server/auth/guards";
import { clientIp } from "@/server/auth/session";
import { handler, serialize } from "@/server/http";
import { joinCampaign } from "@/server/services/campaigns";

export const POST = handler<{ id: string }>(async (_req, { params }) => {
  const user = await requireApiRole(CLIPPER);
  assertActive(user);
  return serialize(await joinCampaign(user.id, (await params).id, await clientIp()));
}, { rateLimit: 30 });
