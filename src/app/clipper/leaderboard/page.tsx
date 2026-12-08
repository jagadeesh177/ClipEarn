import type { Metadata } from "next";
import { LeaderboardPage } from "@/components/leaderboard-page";
import { requirePageUser } from "@/server/auth/guards";

export const metadata: Metadata = { title: "Leaderboard" };

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const user = await requirePageUser();
  return <LeaderboardPage sp={await searchParams} highlightUserId={user.id} />;
}
