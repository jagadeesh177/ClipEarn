import { requireApiUser } from "@/server/auth/guards";
import { db } from "@/server/db";
import { Errors } from "@/server/errors";
import { handler, serialize } from "@/server/http";

export const GET = handler<{ id: string }>(async (_req, { params }) => {
  const user = await requireApiUser();
  const p = await db.payout.findUnique({ where: { id: (await params).id } });
  if (!p || p.userId !== user.id) throw Errors.notFound("Payout");
  return serialize(p);
});
