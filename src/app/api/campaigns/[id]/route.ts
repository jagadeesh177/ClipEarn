import { requireApiUser } from "@/server/auth/guards";
import { isStaff } from "@/server/auth/session";
import { handler, serialize } from "@/server/http";
import { getCampaign } from "@/server/services/campaigns";

export const GET = handler<{ id: string }>(async (_req, { params }) => {
  const user = await requireApiUser();
  return serialize(await getCampaign((await params).id, { staff: isStaff(user.role) }));
});
