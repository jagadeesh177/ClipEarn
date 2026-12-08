import { CLIPPER, requireApiRole, requireApiUser } from "@/server/auth/guards";
import { clientIp } from "@/server/auth/session";
import { handler, serialize } from "@/server/http";
import { listMyPayouts, requestPayout } from "@/server/services/payouts";

export const GET = handler(async () => {
  const user = await requireApiUser();
  return serialize({ items: await listMyPayouts(user.id) });
});

/** No body: the amount is always the server-computed available balance. */
export const POST = handler(async () => {
  const user = await requireApiRole(CLIPPER);
  return serialize({ payout: await requestPayout(user, await clientIp()) });
}, { rateLimit: 5 });
