import { z } from "zod";
import { requireApiUser } from "@/server/auth/guards";
import { handler, parseQuery, serialize } from "@/server/http";
import { clipperDashboard } from "@/server/services/stats";

const q = z.object({ days: z.coerce.number().pipe(z.union([z.literal(7), z.literal(30), z.literal(90)])).default(30) });

export const GET = handler(async (req) => {
  const user = await requireApiUser();
  const { days } = parseQuery(req, q);
  return serialize(await clipperDashboard(user.id, days));
});
