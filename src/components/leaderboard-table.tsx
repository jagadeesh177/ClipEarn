import { Trophy } from "lucide-react";
import { EmptyState, Table, Td, Th } from "@/components/ui/primitives";
import { num, usd } from "@/lib/format";
import { cn } from "@/lib/cn";

export interface LeaderRow {
  rank: number;
  userId: string;
  username: string;
  avatarUrl: string | null;
  views: number;
  clips: number;
  earnings: string;
}

export function LeaderboardTable({ rows, highlightUserId }: { rows: LeaderRow[]; highlightUserId?: string }) {
  if (rows.length === 0) {
    return <EmptyState icon={<Trophy size={22} />} title="No rankings yet" description="Rankings appear once approved clips start earning eligible views." />;
  }
  return (
    <Table>
      <thead>
        <tr>
          <Th className="w-16">Rank</Th>
          <Th>Clipper</Th>
          <Th className="text-right">Eligible views</Th>
          <Th className="text-right">Clips</Th>
          <Th className="text-right">Earnings</Th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.userId} className={cn(r.userId === highlightUserId && "bg-brand/5")}>
            <Td>
              <span className={cn("font-semibold", r.rank === 1 && "text-warn", r.rank === 2 && "text-muted", r.rank === 3 && "text-[#cd7f32]")}>#{r.rank}</span>
            </Td>
            <Td>
              <span className="flex items-center gap-2">
                {r.avatarUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={r.avatarUrl} alt="" className="h-7 w-7 rounded-full" />
                ) : (
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-surface-2 text-xs">{r.username.slice(0, 1)}</span>
                )}
                {r.username}
                {r.userId === highlightUserId && <span className="text-xs text-brand">(you)</span>}
              </span>
            </Td>
            <Td className="tabular text-right">{num(r.views)}</Td>
            <Td className="tabular text-right">{num(r.clips)}</Td>
            <Td className="tabular text-right">{usd(r.earnings)}</Td>
          </tr>
        ))}
      </tbody>
    </Table>
  );
}
