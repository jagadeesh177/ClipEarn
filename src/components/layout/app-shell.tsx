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
  LogOut,
  Megaphone,
  Menu,
  MessageSquare,
  Moon,
  ScrollText,
  Settings,
  ShieldAlert,
  Sun,
  Trophy,
  UserCircle,
  Users,
  Wallet,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { LogoMark } from "@/components/brand/logo";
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

function Avatar({ user, size = 36 }: { user: ShellUser; size?: number }) {
  return user.avatarUrl ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={user.avatarUrl} alt="" width={size} height={size} className="rounded-full border border-border" />
  ) : (
    <span
      style={{ width: size, height: size }}
      className="inline-flex items-center justify-center rounded-full border border-border bg-surface-2 text-sm font-semibold"
    >
      {user.username.slice(0, 1).toUpperCase()}
    </span>
  );
}

function ThemeToggle() {
  const [light, setLight] = useState(false);
  useEffect(() => setLight(document.documentElement.classList.contains("light")), []);
  const toggle = () => {
    const next = !light;
    setLight(next);
    document.documentElement.classList.toggle("light", next);
    try {
      localStorage.setItem("ce-theme", next ? "light" : "dark");
    } catch {}
  };
  return (
    <button onClick={toggle} className="rounded-lg p-2 text-muted hover:bg-surface-2 hover:text-fg" aria-label="Toggle light/dark mode">
      {light ? <Moon size={16} /> : <Sun size={16} />}
    </button>
  );
}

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
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [pathname]);

  const logout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push(user.role === "CLIPPER" ? "/login" : "/manager/login");
    router.refresh();
  };

  const sidebar = (
    <div className="flex h-full flex-col">
      <Link href={homeHref} className="flex items-center gap-2.5 px-5 py-5 font-semibold">
        <LogoMark />
        <span className="text-lg">
          Clip<span className="text-brand">Earn</span>
        </span>
      </Link>
      <nav className="flex-1 space-y-6 overflow-y-auto px-3 py-2">
        {nav.map((section) => (
          <div key={section.title}>
            <p className="px-3 pb-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-subtle">{section.title}</p>
            <ul className="space-y-0.5">
              {section.items.map((item) => {
                const Icon = ICONS[item.icon];
                const active = pathname === item.href || pathname.startsWith(item.href + "/");
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      className={cn(
                        "flex items-center gap-3 rounded-xl px-3 py-2 text-sm transition",
                        active ? "bg-brand/10 font-medium text-brand" : "text-muted hover:bg-surface-2 hover:text-fg",
                      )}
                    >
                      <Icon size={17} />
                      {item.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>
      <div className="border-t border-border p-3">
        <div className="flex items-center gap-3 rounded-xl px-2 py-2">
          <Avatar user={user} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">{user.username}</p>
            <span className="text-[10px] font-semibold uppercase tracking-wider text-brand">{user.role}</span>
          </div>
          <ThemeToggle />
          <button onClick={logout} className="rounded-lg p-2 text-muted hover:bg-surface-2 hover:text-bad" aria-label="Log out">
            <LogOut size={16} />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 border-r border-border bg-surface lg:block">{sidebar}</aside>

      {/* Mobile drawer */}
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button className="absolute inset-0 bg-black/60" aria-label="Close menu" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-72 max-w-[85%] border-r border-border bg-surface">{sidebar}</aside>
        </div>
      )}

      <div className="lg:pl-64">
        {devBanner}
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-3 border-b border-border bg-bg/80 px-4 backdrop-blur lg:px-8">
          <button className="rounded-lg p-2 text-muted hover:bg-surface-2 lg:hidden" onClick={() => setOpen(true)} aria-label="Open menu">
            {open ? <X size={18} /> : <Menu size={18} />}
          </button>
          <div className="flex-1" />
          <NotificationBell href={notificationsHref} />
        </header>
        <main className="mx-auto w-full max-w-7xl px-4 py-6 lg:px-8 lg:py-8">{children}</main>
      </div>
    </div>
  );
}
