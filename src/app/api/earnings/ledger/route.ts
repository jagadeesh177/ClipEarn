import { requireApiUser } from "@/server/auth/guards";
import { handler, parseQuery, serialize } from "@/server/http";
import { cursorQuery } from "@/server/pagination";
import { listLedger } from "@/server/services/earnings";

export const GET = handler(async (req) => {
  const user = await requireApiUser();
  const { cursor, limit } = parseQuery(req, cursorQuery);
  return serialize(await listLedger(user.id, cursor, limit));
});
