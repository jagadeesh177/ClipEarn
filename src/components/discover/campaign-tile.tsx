import Link from "next/link";
import { PlatformIcon } from "@/components/ui/platform";
import { cn } from "@/lib/cn";
import { Cover } from "./cover";
import { CATEGORY_LABEL, age, money, type DiscoverCampaign } from "./types";

/** Compact Discover card: artwork, category · age, title, platforms, pay per 1M views, budget left. */
export function CampaignTile({ c, className }: { c: DiscoverCampaign; className?: string }) {
  const low = c.usedPct >= 90;
  return (
    <Link
      href={`/clipper/campaigns/${c.id}`}
      className={cn(
        "group flex flex-col gap-4 rounded-2xl border border-border bg-surface p-4 transition hover:-translate-y-0.5 hover:border-brand/50 hover:shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand",
        className,
      )}
    >
      <div className="flex gap-3">
        <Cover src={c.imageUrl} name={c.brandName} className="h-20 w-20 shrink-0 rounded-xl border border-border" />
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-1.5 text-[11px] text-muted">
            <span className="font-medium text-fg/80">{CATEGORY_LABEL[c.category]}</span>
            <span aria-hidden>·</span>
            <span>{age(c.createdAt)}</span>
            {c.joined && <span className="ml-auto rounded-full bg-brand/15 px-2 py-0.5 text-[10px] font-semibold text-brand">Joined</span>}
          </p>
          <h3 className="mt-1 line-clamp-2 text-sm font-semibold leading-snug group-hover:text-brand">{c.name}</h3>
          <p className="mt-0.5 truncate text-xs text-muted">{c.brandName}</p>
        </div>
      </div>
      <div className="mt-auto">
        <div className="flex items-end justify-between gap-2">
          <div className="flex gap-1">{c.allowedPlatforms.map((p) => <PlatformIcon key={p} platform={p} className="h-5 w-5 text-[8px]" />)}</div>
          <div className="text-right">
            <p className="tabular text-lg font-bold leading-none">{money(c.payPerMillion)}</p>
            <p className="mt-0.5 text-[11px] text-muted">per 1M views</p>
          </div>
        </div>
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-valuenow={Math.round(c.usedPct)} aria-valuemin={0} aria-valuemax={100} aria-label="Budget used">
          <div className={cn("h-full rounded-full", low ? "bg-warn" : "bg-brand")} style={{ width: `${Math.min(100, Math.max(2, c.usedPct))}%` }} />
        </div>
        <p className={cn("tabular mt-1.5 text-xs", low ? "text-warn" : "text-muted")}>{money(c.remaining)} left</p>
      </div>
    </Link>
  );
}
