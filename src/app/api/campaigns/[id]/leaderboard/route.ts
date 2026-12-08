import { requireApiUser } from "@/server/auth/guards";
import { handler, parseQuery, serialize } from "@/server/http";
import { offsetQuery, skipTake } from "@/server/pagination";
import { campaignLeaderboard } from "@/server/services/leaderboard";

export const GET = handler<{ id: string }>(async (req, { params }) => {
  await requireApiUser();
  const p = parseQuery(req, offsetQuery);
  const { skip, take } = skipTake(p);
  return serialize(await campaignLeaderboard((await params).id, skip, take));
});
