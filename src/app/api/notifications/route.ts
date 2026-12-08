import { requireApiUser } from "@/server/auth/guards";
import { handler, parseQuery, serialize } from "@/server/http";
import { cursorQuery } from "@/server/pagination";
import { listNotifications, unreadCount } from "@/server/services/notifications";

export const GET = handler(async (req) => {
  const user = await requireApiUser();
  const { cursor, limit } = parseQuery(req, cursorQuery);
  const [page, unread] = await Promise.all([listNotifications(user.id, cursor, limit), unreadCount(user.id)]);
  return serialize({ ...page, unread });
}, { rateLimit: 240 });
