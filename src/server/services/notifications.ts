import type { NotificationType } from "@prisma/client";
import { db, type DbOrTx } from "@/server/db";

export interface NotifyInput {
  type: NotificationType;
  title: string;
  message: string;
  link?: string;
}

export async function notify(userId: string, n: NotifyInput, client: DbOrTx = db) {
  await client.notification.create({ data: { userId, ...n } });
}

/** Notifies all admins plus (optionally) a specific manager, e.g. the campaign creator. */
export async function notifyStaff(n: NotifyInput, opts: { alsoUserId?: string } = {}, client: DbOrTx = db) {
  const admins = await client.user.findMany({ where: { role: "ADMIN", status: "ACTIVE" }, select: { id: true } });
  const ids = new Set(admins.map((a) => a.id));
  if (opts.alsoUserId) ids.add(opts.alsoUserId);
  if (ids.size === 0) return;
  await client.notification.createMany({ data: [...ids].map((userId) => ({ userId, ...n })) });
}

/** True if the user already received this type of notification within the window — used to avoid spam. */
export async function recentlyNotified(userId: string, type: NotificationType, hours: number, client: DbOrTx = db) {
  const found = await client.notification.findFirst({
    where: { userId, type, createdAt: { gte: new Date(Date.now() - hours * 3_600_000) } },
    select: { id: true },
  });
  return !!found;
}

export async function listNotifications(userId: string, cursor: string | undefined, limit: number) {
  const rows = await db.notification.findMany({
    where: { userId },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: limit + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
  });
  const hasMore = rows.length > limit;
  const items = hasMore ? rows.slice(0, limit) : rows;
  return { items, nextCursor: hasMore ? items[items.length - 1]!.id : null };
}

export const unreadCount = (userId: string) => db.notification.count({ where: { userId, readAt: null } });

export async function markRead(userId: string, id: string) {
  // Scoped by userId so nobody can mark someone else's notification.
  await db.notification.updateMany({ where: { id, userId, readAt: null }, data: { readAt: new Date() } });
}

export async function markAllRead(userId: string) {
  await db.notification.updateMany({ where: { userId, readAt: null }, data: { readAt: new Date() } });
}
