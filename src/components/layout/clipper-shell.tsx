"use client";

import {
  BookOpen,
  ChevronDown,
  ChevronsLeft,
  ChevronsRight,
  Compass,
  Gift,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  Moon,
  Trophy,
  UserCircle,
  Wallet,
  Bell,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { LogoMark, Wordmark } from "@/components/brand/logo";
import { cn } from "@/lib/cn";
import { NotificationBell } from "./notification-bell";
import type { ShellUser } from "./app-shell";

const MAIN = [
  { href: "/clipper/campaigns", label: "Discover", icon: Compass },
  { href: "/clipper/my-campaigns", label: "My Campaigns", icon: Megaphone },
  { href: "/clipper/earnings", label: "Balance", icon: Wallet },
] as const;

const MENU = [
  { href: "/clipper/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/clipper/profile", label: "Profile & accounts", icon: UserCircle },
  { href: "/clipper/notifications", label: "Notifications", icon: Bell },
  { href: "/clipper/leaderboard", label: "Leaderboard", icon: Trophy },
  { href: "/clipper/guidelines", label: "Guidelines", icon: BookOpen },
] as const;

/** Title shown in the top bar for the main sections (other pages carry their own header). */
const TITLES: [string, string][] = [
  ["/clipper/campaigns/", ""], // campaign detail has its own heading
  ["/clipper/campaigns", "Discover"],
  ["/clipper/my-campaigns", "My Campaigns"],
  ["/clipper/earnings", "Balance"],
  ["/clipper/referrals", "Invite & Earn"],
  ["/clipper/dashboard", "Dashboard"],
  ["/clipper/profile", "Profile & accounts"],
  ["/clipper/notifications", "Notifications"],
  ["/clipper/leaderboard", "Leaderboard"],
  ["/clipper/guidelines", "Guidelines"],
  ["/clipper/submissions", "Clip details"],
];

const isActive = (pathname: string, href: string) => pathname === href || pathname.startsWith(href + "/");

function Avatar({ user, size = 32 }: { user: ShellUser; size?: number }) {
  return user.avatarUrl ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={user.avatarUrl} alt="" width={size} height={size} className="shrink-0 rounded-full" />
  ) : (
    <span style={{ width: size, height: size }} className="inline-flex shrink-0 items-center justify-center rounded-full bg-brand text-sm font-bold text-brand-fg">
      {user.username.slice(0, 1).toUpperCase()}
    </span>
  );
}

function useDarkMode() {
  const [dark, setDark] = useState(true);
  useEffect(() => setDark(!document.documentElement.classList.contains("light")), []);
  const toggle = () => {
    const next = !dark;
    setDark(next);
    document.documentElement.classList.toggle("light", !next);
    try {
      localStorage.setItem("ce-theme", next ? "dark" : "light");
    } catch {}
  };
  return [dark, toggle] as const;
}

function Switch({ on }: { on: boolean }) {
  return (
    <span aria-hidden className={cn("relative inline-flex h-5 w-9 shrink-0 rounded-full transition", on ? "bg-brand" : "bg-border")}>
      <span className={cn("absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all", on ? "left-[18px]" : "left-0.5")} />
    </span>
  );
}

export function ClipperShell({ user, balance, devBanner, children }: { user: ShellUser; balance: string; devBanner?: ReactNode; children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [drawer, setDrawer] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [menu, setMenu] = useState(false);
  const [dark, toggleDark] = useDarkMode();
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      setCollapsed(localStorage.getItem("ce-sidebar") === "collapsed");
    } catch {}
  }, []);
  useEffect(() => {
    setDrawer(false);
    setMenu(false);
  }, [pathname]);
  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenu(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const toggleCollapsed = () => {
    setCollapsed((c) => {
      try {
        localStorage.setItem("ce-sidebar", c ? "open" : "collapsed");
      } catch {}
      return !c;
    });
  };

  const logout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  };

  const title = TITLES.find(([p]) => (p.endsWith("/") ? pathname.startsWith(p) : isActive(pathname, p)))?.[1];
  const rowBase = "flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition";

  const sidebar = (compact: boolean) => (
    <div className="flex h-full flex-col p-3">
      <div className={cn("mb-4 flex items-center px-2 py-2", compact ? "flex-col gap-3" : "justify-between")}>
        {compact && (
          <Link href="/clipper/campaigns" aria-label="ClipEarn home">
            <LogoMark className="h-11 w-11" />
          </Link>
        )}
        {!compact && (
          <Link href="/clipper/campaigns" className="flex items-center">
            <Wordmark className="h-8" priority />
          </Link>
        )}
        <button onClick={toggleCollapsed} className="hidden rounded-lg p-1.5 text-muted hover:bg-surface-2 hover:text-fg lg:inline-flex" aria-label={compact ? "Expand sidebar" : "Collapse sidebar"}>
          {compact ? <ChevronsRight size={18} /> : <ChevronsLeft size={18} />}
        </button>
      </div>

      <nav className="flex-1 space-y-1" aria-label="Main">
        {MAIN.map(({ href, label, icon: Icon }) => {
          const active = isActive(pathname, href);
          return (
            <Link
              key={href}
              href={href}
              title={compact ? label : undefined}
              aria-current={active ? "page" : undefined}
              className={cn(rowBase, compact && "justify-center px-0", active ? "bg-surface-2 font-semibold text-fg" : "text-muted hover:bg-surface-2/60 hover:text-fg")}
            >
              <Icon size={20} className={active ? "text-brand" : undefined} />
              {!compact && label}
            </Link>
          );
        })}
      </nav>

      <div className="space-y-1">
        <Link
          href="/clipper/referrals"
          title={compact ? "Invite & Earn" : undefined}
          className={cn(rowBase, compact && "justify-center px-0", isActive(pathname, "/clipper/referrals") ? "bg-surface-2 font-semibold text-fg" : "text-muted hover:bg-surface-2/60 hover:text-fg")}
        >
          <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-brand/15 text-brand"><Gift size={14} /></span>
          {!compact && "Invite & Earn"}
        </Link>
        <button onClick={toggleDark} role="switch" aria-checked={dark} title={compact ? "Dark mode" : undefined} className={cn(rowBase, "text-muted hover:bg-surface-2/60 hover:text-fg", compact && "justify-center px-0")}>
          <Moon size={20} />
          {!compact && (
            <>
              <span className="flex-1 text-left">Dark mode</span>
              <Switch on={dark} />
            </>
          )}
        </button>

        <div ref={menuRef} className="relative pt-2">
          {menu && (
            <div className={cn("absolute bottom-full z-50 mb-2 w-60 overflow-hidden rounded-2xl border border-border bg-surface p-1.5 shadow-2xl", compact ? "left-0" : "inset-x-0 w-auto")}>
              <p className="truncate px-3 pb-2 pt-1.5 text-xs text-muted">Signed in as <span className="font-medium text-fg">{user.username}</span></p>
              {MENU.map(({ href, label, icon: Icon }) => (
                <Link key={href} href={href} className={cn("flex items-center gap-3 rounded-lg px-3 py-2 text-sm hover:bg-surface-2", isActive(pathname, href) ? "text-fg" : "text-muted hover:text-fg")}>
                  <Icon size={16} /> {label}
                </Link>
              ))}
              <div className="my-1 border-t border-border" />
              <button onClick={logout} className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-muted hover:bg-surface-2 hover:text-bad">
                <LogOut size={16} /> Log out
              </button>
            </div>
          )}
          <button
            onClick={() => setMenu((m) => !m)}
            aria-expanded={menu}
            aria-haspopup="menu"
            className={cn("flex w-full items-center gap-3 rounded-xl px-2 py-2 hover:bg-surface-2/60", compact && "justify-center px-0")}
          >
            <Avatar user={user} />
            {!compact && (
              <>
                <span className="min-w-0 flex-1 truncate text-left text-sm font-semibold">{user.username}</span>
                <ChevronDown size={16} className={cn("text-muted transition", menu && "rotate-180")} />
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen">
      <aside className={cn("fixed inset-y-0 left-0 z-30 hidden border-r border-border bg-surface transition-[width] duration-200 lg:block", collapsed ? "w-20" : "w-64")}>
        {sidebar(collapsed)}
      </aside>

      {drawer && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button className="absolute inset-0 bg-black/60" aria-label="Close menu" onClick={() => setDrawer(false)} />
          <aside className="absolute inset-y-0 left-0 w-72 max-w-[85%] border-r border-border bg-surface">{sidebar(false)}</aside>
        </div>
      )}

      <div className={cn("transition-[padding] duration-200", collapsed ? "lg:pl-20" : "lg:pl-64")}>
        {devBanner}
        <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-border bg-bg/85 px-4 backdrop-blur lg:px-8">
          <button className="rounded-lg p-2 text-muted hover:bg-surface-2 lg:hidden" onClick={() => setDrawer(true)} aria-label="Open menu">
            <Menu size={20} />
          </button>
          <p className="flex-1 truncate text-xl font-bold tracking-tight">{title}</p>
          <Link href="/clipper/earnings" className="tabular inline-flex h-9 items-center rounded-xl border border-border px-3.5 text-sm font-semibold hover:border-brand/60" title="Available balance">
            {balance}
          </Link>
          <NotificationBell href="/clipper/notifications" />
        </header>
        <main data-titled={title ? "" : undefined} className="mx-auto w-full max-w-7xl px-4 py-6 lg:px-8">{children}</main>
      </div>
    </div>
  );
}
