import { requireApiUser } from "@/server/auth/guards";
import { handler } from "@/server/http";
import { markRead } from "@/server/services/notifications";

export const POST = handler<{ id: string }>(async (_req, { params }) => {
  const user = await requireApiUser();
  await markRead(user.id, (await params).id);
  return { ok: true };
});
