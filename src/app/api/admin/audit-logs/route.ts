import { z } from "zod";
import { ADMIN, requireApiRole } from "@/server/auth/guards";
import { db } from "@/server/db";
import { handler, parseQuery, serialize } from "@/server/http";
import { cursorQuery, page } from "@/server/pagination";

const q = cursorQuery.extend({ action: z.string().max(60).optional(), targetType: z.string().max(60).optional() });

export const GET = handler(async (req) => {
  await requireApiRole(ADMIN);
  const { cursor, limit, action, targetType } = parseQuery(req, q);
  const rows = await db.auditLog.findMany({
    where: { ...(action ? { action } : {}), ...(targetType ? { targetType } : {}) },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: limit + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    include: { actor: { select: { username: true, role: true } } },
  });
  return serialize(page(rows, limit));
});
