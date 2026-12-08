import { requireApiUser } from "@/server/auth/guards";
import { clientIp } from "@/server/auth/session";
import { handler } from "@/server/http";
import { disconnectAccount } from "@/server/services/social-accounts";

export const POST = handler<{ id: string }>(async (_req, { params }) => {
  const user = await requireApiUser();
  const { id } = await params;
  await disconnectAccount(user.id, id, await clientIp());
  return { ok: true };
});
