import { ADMIN, requireApiRole, STAFF } from "@/server/auth/guards";
import { clientIp } from "@/server/auth/session";
import { handler, parseBody } from "@/server/http";
import { getSettings, settingsSchema, updateSettings } from "@/server/services/settings";

export const GET = handler(async () => {
  await requireApiRole(STAFF);
  return getSettings();
});

export const PUT = handler(async (req) => {
  const user = await requireApiRole(ADMIN);
  const patch = await parseBody(req, settingsSchema.partial());
  return updateSettings(user.id, patch, await clientIp());
});
