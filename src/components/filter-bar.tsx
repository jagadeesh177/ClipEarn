import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { inputClass } from "@/components/ui/primitives";

/** Plain GET form: filters live in the URL and are applied server-side. Works without JS. */
export function FilterBar({ children, action }: { children: ReactNode; action?: string }) {
  return (
    <form method="get" action={action} className="mb-4 flex flex-wrap items-end gap-3">
      {children}
      <button type="submit" className="h-10 rounded-xl border border-border bg-transparent px-4 text-sm text-fg transition-colors hover:border-brand/50 hover:bg-surface-2">Apply</button>
    </form>
  );
}

export function SelectFilter({ name, value, options, label }: { name: string; value?: string; label: string; options: [string, string][] }) {
  return (
    <label className="block min-w-[140px]">
      <span className="mb-1 block text-xs text-muted">{label}</span>
      <select name={name} defaultValue={value ?? ""} className={inputClass}>
        <option value="">All</option>
        {options.map(([v, l]) => (
          <option key={v} value={v}>{l}</option>
        ))}
      </select>
    </label>
  );
}

export function SearchFilter({ name = "search", value, placeholder }: { name?: string; value?: string; placeholder: string }) {
  return (
    <label className="block min-w-[200px] flex-1">
      <span className="mb-1 block text-xs text-muted">Search</span>
      <input name={name} defaultValue={value} placeholder={placeholder} className={inputClass} />
    </label>
  );
}

/** Numbered pagination that preserves the current query string. */
export function Pagination({ page, pageSize, total, params }: { page: number; pageSize: number; total: number; params: Record<string, string | undefined> }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (pages <= 1) return null;
  const href = (p: number) => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) if (v) q.set(k, v);
    q.set("page", String(p));
    return `?${q.toString()}`;
  };
  const btn = "inline-flex h-8 min-w-8 items-center justify-center rounded-lg border border-border px-2 text-xs";
  return (
    <div className="flex items-center justify-between gap-2 px-4 py-3 text-xs text-muted">
      <span>
        Page {page} of {pages} · {total.toLocaleString("en-US")} total
      </span>
      <div className="flex gap-1">
        <Link aria-disabled={page <= 1} className={cn(btn, page <= 1 && "pointer-events-none opacity-40")} href={href(page - 1)}>Prev</Link>
        <Link aria-disabled={page >= pages} className={cn(btn, page >= pages && "pointer-events-none opacity-40")} href={href(page + 1)}>Next</Link>
      </div>
    </div>
  );
}

export function RangeTabs({ value, options, param = "days" }: { value: string; options: [string, string][]; param?: string }) {
  return (
    <div className="inline-flex rounded-xl border border-border bg-surface-2 p-0.5 text-xs">
      {options.map(([v, l]) => (
        <Link key={v} href={`?${param}=${v}`} scroll={false} className={cn("rounded-lg px-3 py-1.5", v === value ? "bg-surface font-medium text-fg shadow" : "text-muted hover:text-fg")}>
          {l}
        </Link>
      ))}
    </div>
  );
}
