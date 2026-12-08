import { requireApiUser } from "@/server/auth/guards";
import { handler, serialize } from "@/server/http";
import { getBalance } from "@/server/services/earnings";

export const GET = handler(async () => {
  const user = await requireApiUser();
  return serialize(await getBalance(user.id));
});
