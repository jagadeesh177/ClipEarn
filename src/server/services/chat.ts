import { db } from "@/server/db";
import { Errors } from "@/server/errors";
import type { SessionUser } from "@/server/auth/session";

/**
 * Simple persisted community/support chat. Clients poll today; the storage model
 * (channel + message rows) is ready for a WebSocket/SSE transport later.
 */
export const CHANNELS = ["general", "support"] as const;
export type Channel = (typeof CHANNELS)[number];

export async function listMessages(channel: Channel, after?: string) {
  const afterRow = after ? await db.chatMessage.findUnique({ where: { id: after }, select: { createdAt: true } }) : null;
  const rows = await db.chatMessage.findMany({
    where: { channel, ...(afterRow ? { createdAt: { gt: afterRow.createdAt } } : {}) },
    orderBy: { createdAt: afterRow ? "asc" : "desc" },
    take: 50,
    include: { user: { select: { username: true, avatarUrl: true, role: true } } },
  });
  return afterRow ? rows : rows.reverse();
}

export async function postMessage(user: SessionUser, channel: Channel, body: string) {
  if (user.status !== "ACTIVE") throw Errors.accountRestricted();
  const text = body.trim();
  if (!text) throw Errors.validation("Message can't be empty.");
  return db.chatMessage.create({
    data: { channel, userId: user.id, body: text.slice(0, 1000) },
    include: { user: { select: { username: true, avatarUrl: true, role: true } } },
  });
}
