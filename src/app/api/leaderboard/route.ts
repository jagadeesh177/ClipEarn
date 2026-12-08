import { z } from "zod";
import { requireApiUser } from "@/server/auth/guards";
import { handler, parseQuery, serialize } from "@/server/http";
import { globalLeaderboard } from "@/server/services/leaderboard";

const q = z.object({
  metric: z.enum(["views", "earnings", "clips"]).default("views"),
  period: z.enum(["7", "30", "90", "all"]).default("30"),
});

export const GET = handler(async (req) => {
  await requireApiUser();
  const { metric, period } = parseQuery(req, q);
  return serialize({ items: await globalLeaderboard(metric, period === "all" ? null : Number(period)) });
});
