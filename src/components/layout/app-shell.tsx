"use client";

import {
  BarChart3,
  Bell,
  BookOpen,
  ClipboardList,
  Coins,
  Gauge,
  Gift,
  LayoutDashboard,
  ChevronDown,
  ChevronsLeft,
  ChevronsRight,
  LogOut,
  Megaphone,
  Menu,
  MessageSquare,
  Moon,
  ScrollText,
  Settings,
  ShieldAlert,
  Trophy,
  UserCircle,
  Users,
  Wallet,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { LogoMark, Wordmark } from "@/components/brand/logo";
import { cn } from "@/lib/cn";
import { NotificationBell } from "./notification-bell";

const ICONS = {
  dashboard: LayoutDashboard,
  campaigns: Megaphone,
  submissions: ClipboardList,
  notifications: Bell,
  profile: UserCircle,
  earnings: Coins,
  referrals: Gift,
  guidelines: BookOpen,
  leaderboard: Trophy,
  chat: MessageSquare,
  clippers: Users,
  payouts: Wallet,
  settings: Settings,
  audit: ScrollText,
  fraud: ShieldAlert,
  analytics: BarChart3,
  gauge: Gauge,
} as const;

export type NavIcon = keyof typeof ICONS;
export interface NavSection {
  title: string;
  items: { href: string; label: string; icon: NavIcon }[];
}

export interface ShellUser {
  username: string;
  avatarUrl: string | null;
  role: string;
}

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

function Switch({ on }: { on: boolean }) {
  return (
    <span aria-hidden className={cn("relative inline-flex h-5 w-9 shrink-0 rounded-full transition", on ? "bg-brand" : "bg-border")}>
      <span className={cn("absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all", on ? "left-[18px]" : "left-0.5")} />
    </span>
  );
}

const isActive = (pathname: string, href: string) => pathname === href || pathname.startsWith(href + "/");

/** Staff shell (managers / admins), same look as the clipper shell. */
export function AppShell({
  nav,
  user,
  homeHref,
  notificationsHref,
  devBanner,
  children,
}: {
  nav: NavSection[];
  user: ShellUser;
  homeHref: string;
  notificationsHref: string;
  devBanner?: ReactNode;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [drawer, setDrawer] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [menu, setMenu] = useState(false);
  const [dark, setDark] = useState(true);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setDark(!document.documentElement.classList.contains("light"));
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

  const toggleCollapsed = () =>
    setCollapsed((c) => {
      try {
        localStorage.setItem("ce-sidebar", c ? "open" : "collapsed");
      } catch {}
      return !c;
    });
  const toggleDark = () => {
    const next = !dark;
    setDark(next);
    document.documentElement.classList.toggle("light", !next);
    try {
      localStorage.setItem("ce-theme", next ? "dark" : "light");
    } catch {}
  };
  const logout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push(user.role === "CLIPPER" ? "/login" : "/manager/login");
    router.refresh();
  };

  // Highlight the longest matching nav item; show its label in the top bar only on that
  // exact page (detail pages keep their own heading, e.g. a campaign's name).
  const current = nav
    .flatMap((s) => s.items)
    .filter((i) => isActive(pathname, i.href))
    .sort((a, b) => b.href.length - a.href.length)[0];
  const title = current && pathname === current.href ? current.label : undefined;
  const rowBase = "flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition";

  const sidebar = (compact: boolean) => (
    <div className="flex h-full flex-col p-3">
      <div className={cn("mb-3 flex items-center px-2 py-2", compact ? "flex-col gap-3" : "justify-between")}>
        {compact ? (
          <Link href={homeHref} aria-label="ClipEarn home">
            <LogoMark className="h-11 w-11" />
          </Link>
        ) : (
          <Link href={homeHref} className="flex items-center">
            <Wordmark className="h-8" priority />
          </Link>
        )}
        <button onClick={toggleCollapsed} className="hidden rounded-lg p-1.5 text-muted hover:bg-surface-2 hover:text-fg lg:inline-flex" aria-label={compact ? "Expand sidebar" : "Collapse sidebar"}>
          {compact ? <ChevronsRight size={18} /> : <ChevronsLeft size={18} />}
        </button>
      </div>

      <nav className="flex-1 space-y-5 overflow-y-auto" aria-label="Main">
        {nav.map((section) => (
          <div key={section.title}>
            {!compact && <p className="px-3 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-subtle">{section.title}</p>}
            <ul className="space-y-0.5">
              {section.items.map((item) => {
                const Icon = ICONS[item.icon];
                const active = item.href === current?.href;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      title={compact ? item.label : undefined}
                      aria-current={active ? "page" : undefined}
                      className={cn(rowBase, "py-2", compact && "justify-center px-0", active ? "bg-surface-2 font-semibold text-fg" : "text-muted hover:bg-surface-2/60 hover:text-fg")}
                    >
                      <Icon size={18} className={active ? "text-brand" : undefined} />
                      {!compact && item.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className="space-y-1 pt-2">
        <button onClick={toggleDark} role="switch" aria-checked={dark} title={compact ? "Dark mode" : undefined} className={cn(rowBase, "text-muted hover:bg-surface-2/60 hover:text-fg", compact && "justify-center px-0")}>
          <Moon size={18} />
          {!compact && (
            <>
              <span className="flex-1 text-left">Dark mode</span>
              <Switch on={dark} />
            </>
          )}
        </button>
        <div ref={menuRef} className="relative">
          {menu && (
            <div className={cn("absolute bottom-full z-50 mb-2 overflow-hidden rounded-2xl border border-border bg-surface p-1.5 shadow-2xl", compact ? "left-0 w-56" : "inset-x-0")}>
              <p className="truncate px-3 pb-2 pt-1.5 text-xs text-muted">
                Signed in as <span className="font-medium text-fg">{user.username}</span> · <span className="text-brand-ink">{user.role.toLowerCase()}</span>
              </p>
              <Link href={notificationsHref} className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm text-muted hover:bg-surface-2 hover:text-fg">
                <Bell size={16} /> Notifications
              </Link>
              <Link href="/manager/settings" className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm text-muted hover:bg-surface-2 hover:text-fg">
                <Settings size={16} /> Settings
              </Link>
              <div className="my-1 border-t border-border" />
              <button onClick={logout} className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-muted hover:bg-surface-2 hover:text-bad">
                <LogOut size={16} /> Log out
              </button>
            </div>
          )}
          <button onClick={() => setMenu((m) => !m)} aria-expanded={menu} aria-haspopup="menu" className={cn("flex w-full items-center gap-3 rounded-xl px-2 py-2 hover:bg-surface-2/60", compact && "justify-center px-0")}>
            <Avatar user={user} />
            {!compact && (
              <>
                <span className="min-w-0 flex-1 text-left">
                  <span className="block truncate text-sm font-semibold">{user.username}</span>
                  <span className="block text-[10px] font-semibold uppercase tracking-wider text-brand-ink">{user.role}</span>
                </span>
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
          <NotificationBell href={notificationsHref} />
        </header>
        <main data-titled={title ? "" : undefined} className="mx-auto w-full max-w-7xl px-4 py-6 lg:px-8">
          {children}
        </main>
      </div>
    </div>
  );
}
