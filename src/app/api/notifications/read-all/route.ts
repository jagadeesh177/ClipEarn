import { requireApiUser } from "@/server/auth/guards";
import { handler } from "@/server/http";
import { markAllRead } from "@/server/services/notifications";

export const POST = handler(async () => {
  const user = await requireApiUser();
  await markAllRead(user.id);
  return { ok: true };
});
