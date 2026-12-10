"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { PlatformIcon } from "@/components/ui/platform";
import { cn } from "@/lib/cn";
import { Cover } from "./cover";
import { CATEGORY_LABEL, money, type DiscoverCampaign } from "./types";

/** Horizontally scrolling Featured rail with snap, arrow buttons and position dots. */
export function FeaturedCarousel({ items }: { items: DiscoverCampaign[] }) {
  const track = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);

  // Index of the card whose left edge is closest to the track's left edge.
  const nearest = () => {
    const el = track.current;
    if (!el) return 0;
    const left = el.getBoundingClientRect().left;
    let best = 0;
    let bestDist = Infinity;
    Array.from(el.children).forEach((child, i) => {
      const d = Math.abs((child as HTMLElement).getBoundingClientRect().left - left);
      if (d < bestDist) [best, bestDist] = [i, d];
    });
    return best;
  };

  useEffect(() => {
    const el = track.current;
    if (!el) return;
    let raf = 0;
    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => setActive(nearest()));
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      el.removeEventListener("scroll", onScroll);
    };
  }, [items.length]);

  const go = (i: number) => {
    const el = track.current;
    const card = el?.children[Math.max(0, Math.min(items.length - 1, i))] as HTMLElement | undefined;
    if (!el || !card) return;
    const pad = parseFloat(getComputedStyle(el).paddingLeft) || 0;
    const delta = card.getBoundingClientRect().left - el.getBoundingClientRect().left - pad;
    el.scrollTo({ left: el.scrollLeft + delta, behavior: "smooth" });
  };

  return (
    <section aria-label="Featured campaigns" className="mb-10">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-lg font-semibold">Featured</h2>
        {items.length > 1 && (
          <div className="flex gap-1">
            <button onClick={() => go(nearest() - 1)} disabled={active === 0} aria-label="Previous" className="rounded-lg p-1.5 text-muted hover:bg-surface-2 hover:text-fg disabled:opacity-30">
              <ChevronLeft size={18} />
            </button>
            <button onClick={() => go(nearest() + 1)} disabled={active >= items.length - 1} aria-label="Next" className="rounded-lg p-1.5 text-muted hover:bg-surface-2 hover:text-fg disabled:opacity-30">
              <ChevronRight size={18} />
            </button>
          </div>
        )}
      </div>
      <div ref={track} className="-mx-1 flex snap-x snap-mandatory gap-4 overflow-x-auto px-1 pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {items.map((c) => (
          <Link
            key={c.id}
            href={`/clipper/campaigns/${c.id}`}
            className="group relative aspect-[16/10] w-[85%] shrink-0 snap-start overflow-hidden rounded-3xl border border-border bg-surface sm:w-[60%] xl:w-[46%] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            <Cover src={c.imageUrl} name={c.brandName} className="absolute inset-0 h-full w-full transition duration-500 group-hover:scale-[1.03]" letterClass="text-7xl opacity-60" />
            <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/40 to-black/10" />
            <span className="absolute left-4 top-4 rounded-full bg-black/50 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur">
              {CATEGORY_LABEL[c.category]}
            </span>
            {c.joined && <span className="absolute right-4 top-4 rounded-full bg-brand px-2.5 py-1 text-[11px] font-semibold text-brand-fg">Joined</span>}
            <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-4 p-5 text-white">
              <div className="min-w-0">
                <p className="text-xs text-white/70">{c.brandName}</p>
                <h3 className="mt-0.5 line-clamp-2 text-lg font-semibold leading-snug sm:text-xl">{c.name}</h3>
                <div className="mt-2 flex gap-1">{c.allowedPlatforms.map((p) => <PlatformIcon key={p} platform={p} className="h-5 w-5 text-[8px]" />)}</div>
              </div>
              <div className="shrink-0 text-right">
                <p className="tabular text-2xl font-bold leading-none sm:text-3xl">{money(c.payPerMillion)}</p>
                <p className="mt-1 text-xs text-white/70">per 1M views</p>
                <p className="tabular mt-2 text-xs font-medium text-white/90">{money(c.remaining)} left</p>
              </div>
            </div>
          </Link>
        ))}
      </div>
      {items.length > 1 && (
        <div className="mt-3 flex justify-center gap-1.5">
          {items.map((c, i) => (
            <button key={c.id} onClick={() => go(i)} aria-label={`Go to slide ${i + 1}`} className={cn("h-1.5 rounded-full transition-all", i === active ? "w-6 bg-brand" : "w-1.5 bg-border hover:bg-muted")} />
          ))}
        </div>
      )}
    </section>
  );
}
