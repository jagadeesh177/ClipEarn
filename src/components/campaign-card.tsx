import { Clock, Eye } from "lucide-react";
import Link from "next/link";
import { PlatformIcon } from "@/components/ui/platform";
import { Card, Progress, StatusBadge, buttonClass } from "@/components/ui/primitives";
import { hours, num, usd } from "@/lib/format";
import type { PlatformKey } from "@/lib/labels";

export interface CampaignCardData {
  id: string;
  name: string;
  brandName: string;
  imageUrl: string | null;
  status: string;
  cpm: string;
  totalBudget: string;
  usedBudget: string;
  allowedPlatforms: PlatformKey[];
  views: number;
  maxPayableViews: number;
  avgReviewHours: number | null;
  joined: boolean;
}

export function CampaignCard({ c, href }: { c: CampaignCardData; href: string }) {
  const budgetPct = Number(c.totalBudget) > 0 ? (Number(c.usedBudget) / Number(c.totalBudget)) * 100 : 0;
  const viewPct = c.maxPayableViews > 0 ? (c.views / c.maxPayableViews) * 100 : 0;
  return (
    <Card className="flex flex-col overflow-hidden transition hover:border-brand/40">
      <div className="flex items-start gap-3 p-5">
        {c.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={c.imageUrl} alt="" className="h-12 w-12 rounded-xl border border-border object-cover" />
        ) : (
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-surface border border-border text-brand text-lg font-semibold">
            {c.brandName.slice(0, 1)}
          </div>
        )}
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h3 className="truncate font-semibold">{c.name}</h3>
          </div>
          <p className="truncate text-xs text-muted">{c.brandName}</p>
        </div>
        <StatusBadge status={c.status} />
      </div>
      <div className="flex items-center justify-between px-5">
        <p className="text-2xl font-semibold text-brand">
          {usd(c.cpm)} <span className="text-xs font-normal text-muted">CPM</span>
        </p>
        <div className="flex gap-1">{c.allowedPlatforms.map((p) => <PlatformIcon key={p} platform={p} />)}</div>
      </div>
      <div className="mt-4 space-y-3 px-5">
        <div>
          <Progress value={budgetPct} tone={budgetPct >= 90 ? "warn" : "brand"} />
          <p className="tabular mt-1 text-xs text-muted">{usd(c.usedBudget)} / {usd(c.totalBudget)} used</p>
        </div>
        <div>
          <Progress value={viewPct} />
          <p className="tabular mt-1 flex items-center gap-1 text-xs text-muted">
            <Eye size={12} /> {num(c.views)} / {num(c.maxPayableViews)} views
          </p>
        </div>
        <p className="flex items-center gap-1 text-xs text-muted">
          <Clock size={12} /> Avg. review time: {hours(c.avgReviewHours)}
        </p>
      </div>
      <div className="mt-auto p-5">
        <Link href={href} className={buttonClass({ variant: c.joined ? "secondary" : "primary", size: "md" }) + " w-full"}>
          {c.joined ? "Already Joined — Open" : "+ Join Campaign"}
        </Link>
      </div>
    </Card>
  );
}
