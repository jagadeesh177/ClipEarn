import { requireApiUser } from "@/server/auth/guards";
import { clientIp } from "@/server/auth/session";
import { handler } from "@/server/http";
import { rateLimit } from "@/server/rate-limit";
import { verifyAccount } from "@/server/services/social-accounts";

export const POST = handler<{ id: string }>(async (_req, { params }) => {
  const user = await requireApiUser();
  const { id } = await params;
  await rateLimit(`verify:${user.id}`, 10, 300); // platform APIs are quota-limited
  return { account: await verifyAccount(user.id, id, await clientIp()) };
});
