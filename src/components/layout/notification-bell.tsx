"use client";

import { Bell } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Skeleton } from "@/components/ui/primitives";
import { toast } from "@/components/ui/toast";
import { api } from "@/lib/api-client";
import { timeAgo } from "@/lib/format";
import { cn } from "@/lib/cn";

interface Item {
  id: string;
  title: string;
  message: string;
  link: string | null;
  readAt: string | null;
  createdAt: string;
}

/** Bell with unread indicator + dropdown (spec §42, §78). Polls every 60s. */
export function NotificationBell({ href }: { href: string }) {
  const [open, setOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const [items, setItems] = useState<Item[] | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const router = useRouter();

  const load = async () => {
    try {
      const r = await api<{ items: Item[]; unread: number }>("/api/notifications?limit=8");
      setItems(r.items);
      setUnread(r.unread);
    } catch {
      /* non-critical */
    }
  };

  useEffect(() => {
    load();
    const t = setInterval(load, 60_000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const readAll = async () => {
    try {
      await api("/api/notifications/read-all", { method: "POST", body: {} });
      toast.success("All notifications marked as read");
      await load();
      router.refresh();
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const openItem = async (n: Item) => {
    if (!n.readAt) await api(`/api/notifications/${n.id}/read`, { method: "POST", body: {} }).catch(() => {});
    setOpen(false);
    load();
    if (n.link) router.push(n.link);
  };

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen((o) => !o)}
        className="relative rounded-lg p-2 text-muted hover:bg-surface-2 hover:text-fg"
        aria-label={`Notifications${unread ? ` (${unread} unread)` : ""}`}
      >
        <Bell size={18} />
        {unread > 0 && (
          <span className="absolute -right-0.5 -top-0.5 min-w-[18px] rounded-full bg-brand px-1 text-center text-[10px] font-bold leading-[18px] text-brand-fg">
            {unread > 99 ? "99+" : unread}
          </span>
        )}
      </button>
      {open && (
        <div className="absolute right-0 mt-2 w-[min(22rem,calc(100vw-2rem))] overflow-hidden rounded-2xl border border-border bg-surface shadow-2xl">
          <div className="flex items-center justify-between border-b border-border px-4 py-3">
            <p className="text-sm font-semibold">Notifications</p>
            {unread > 0 && (
              <button onClick={readAll} className="text-xs text-brand hover:underline">
                Mark all as read
              </button>
            )}
          </div>
          <ul className="max-h-96 overflow-y-auto">
            {items === null &&
              [0, 1, 2].map((i) => (
                <li key={i} className="flex gap-3 px-4 py-3" aria-hidden>
                  <Skeleton className="mt-1.5 h-2 w-2" />
                  <span className="flex-1">
                    <Skeleton className="h-3.5 w-1/2" />
                    <Skeleton className="mt-2 h-3 w-5/6" />
                  </span>
                </li>
              ))}
            {items?.length === 0 && <li className="px-4 py-6 text-center text-sm text-muted">You're all caught up.</li>}
            {items?.map((n) => (
              <li key={n.id}>
                <button onClick={() => openItem(n)} className={cn("flex w-full gap-3 px-4 py-3 text-left hover:bg-surface-2", !n.readAt && "bg-brand/5")}>
                  <span className={cn("mt-1.5 h-2 w-2 shrink-0 rounded-full", n.readAt ? "bg-transparent" : "bg-brand")} />
                  <span className="min-w-0">
                    <span className="block text-sm font-medium">{n.title}</span>
                    <span className="block text-xs text-muted line-clamp-2">{n.message}</span>
                    <span className="mt-1 block text-[11px] text-subtle">{timeAgo(n.createdAt)}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <Link href={href} onClick={() => setOpen(false)} className="block border-t border-border px-4 py-2.5 text-center text-xs text-muted hover:text-fg">
            View all notifications
          </Link>
        </div>
      )}
    </div>
  );
}
