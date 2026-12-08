import { requireApiUser } from "@/server/auth/guards";
import { handler, serialize } from "@/server/http";
import { getProfile } from "@/server/services/users";

export const GET = handler(async () => {
  const user = await requireApiUser();
  return serialize(await getProfile(user.id));
});
