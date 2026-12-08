import { requireApiUser } from "@/server/auth/guards";
import { handler, serialize } from "@/server/http";
import { getReferralSummary } from "@/server/services/referrals";

export const GET = handler(async () => {
  const user = await requireApiUser();
  return serialize(await getReferralSummary(user.id));
});
