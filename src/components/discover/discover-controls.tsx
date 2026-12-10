"use client";

import { Search } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { PlatformIcon } from "@/components/ui/platform";
import { Spinner } from "@/components/ui/primitives";
import { cn } from "@/lib/cn";
import { PLATFORM_NAME, PLATFORMS } from "@/lib/labels";
import { CATEGORY_LABEL } from "./types";

const CATEGORIES = ["", "CLIPPING", "MUSIC", "LOGO", "UGC"] as const;
export const SORTS: [string, string][] = [
  ["popular", "Popular"],
  ["newest", "Newest"],
  ["highest_pay", "Highest pay"],
  ["ending_soon", "Ending soon"],
];

/** Category tabs, platform pills, search and sort — all stored in the URL. */
export function DiscoverControls() {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const [pending, start] = useTransition();
  const [q, setQ] = useState(sp.get("search") ?? "");

  const update = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(sp.toString());
    for (const [k, v] of Object.entries(patch)) (v ? next.set(k, v) : next.delete(k));
    next.delete("page");
    start(() => router.push(`${pathname}${next.size ? `?${next}` : ""}`, { scroll: false }));
  };

  // Debounced search-as-you-type.
  useEffect(() => {
    if ((sp.get("search") ?? "") === q.trim()) return;
    const t = setTimeout(() => update({ search: q.trim() || null }), 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  const category = sp.get("category") ?? "";
  const platform = sp.get("platform") ?? "";
  const pill = "inline-flex h-9 items-center justify-center gap-1.5 rounded-lg px-3 text-sm transition";

  return (
    <div className="mb-8 space-y-4">
      <nav aria-label="Category" className="flex gap-6 overflow-x-auto overflow-y-hidden border-b border-border text-sm [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {CATEGORIES.map((c) => (
          <button
            key={c || "all"}
            onClick={() => update({ category: c || null })}
            aria-current={category === c ? "page" : undefined}
            className={cn("-mb-px shrink-0 border-b-2 pb-2.5 transition", category === c ? "border-brand font-semibold text-fg" : "border-transparent text-muted hover:text-fg")}
          >
            {c ? CATEGORY_LABEL[c] : "All"}
          </button>
        ))}
      </nav>
      <div className="flex flex-wrap items-center gap-3">
        <div role="group" aria-label="Platform" className="flex rounded-xl border border-border bg-surface p-1">
          <button onClick={() => update({ platform: null })} aria-pressed={!platform} className={cn(pill, !platform ? "bg-surface-2 font-medium text-fg" : "text-muted hover:text-fg")}>
            All
          </button>
          {PLATFORMS.map((p) => (
            <button key={p} onClick={() => update({ platform: p })} aria-pressed={platform === p} title={PLATFORM_NAME[p]} className={cn(pill, platform === p ? "bg-surface-2 text-fg" : "text-muted opacity-70 hover:opacity-100")}>
              <PlatformIcon platform={p} className="h-5 w-5 text-[8px]" />
              <span className="sr-only">{PLATFORM_NAME[p]}</span>
            </button>
          ))}
        </div>
        <label className="relative min-w-[220px] flex-1 sm:max-w-sm">
          <span className="sr-only">Search campaigns</span>
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search campaigns or brands"
            className="h-11 w-full rounded-xl border border-border bg-surface pl-9 pr-9 text-sm outline-none placeholder:text-subtle focus:border-brand/60"
          />
          {pending && <Spinner className="absolute right-3 top-1/2 -translate-y-1/2" />}
        </label>
      </div>
    </div>
  );
}

export function SortSelect({ value }: { value: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  return (
    <label className="flex items-center gap-2 text-sm text-muted">
      Sort by
      <select
        value={value}
        onChange={(e) => {
          const next = new URLSearchParams(sp.toString());
          next.set("sort", e.target.value);
          next.delete("page");
          router.push(`${pathname}?${next}`, { scroll: false });
        }}
        className="h-9 rounded-lg border border-border bg-surface px-2 text-sm text-fg outline-none focus:border-brand/60"
      >
        {SORTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
    </label>
  );
}
