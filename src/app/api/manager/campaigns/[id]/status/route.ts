import { z } from "zod";
import { requireApiRole, STAFF } from "@/server/auth/guards";
import { clientIp } from "@/server/auth/session";
import { handler, parseBody } from "@/server/http";
import { changeCampaignStatus } from "@/server/services/campaigns";

const body = z.object({ action: z.enum(["publish", "pause", "resume", "end", "cancel"]) });

export const POST = handler<{ id: string }>(async (req, { params }) => {
  const user = await requireApiRole(STAFF);
  const { action } = await parseBody(req, body);
  const c = await changeCampaignStatus(user, (await params).id, action, await clientIp());
  return { status: c.status };
});
