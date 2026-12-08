import { AppShell, type NavSection } from "@/components/layout/app-shell";
import { DevBanner } from "@/components/layout/dev-banner";
import { requirePageRole } from "@/server/auth/guards";

export const dynamic = "force-dynamic";

const nav: NavSection[] = [
  {
    title: "Personal",
    items: [
      { href: "/clipper/dashboard", label: "Dashboard", icon: "dashboard" },
      { href: "/clipper/campaigns", label: "Browse Campaigns", icon: "campaigns" },
      { href: "/clipper/submissions", label: "My Submissions", icon: "submissions" },
      { href: "/clipper/notifications", label: "Notifications", icon: "notifications" },
      { href: "/clipper/profile", label: "Profile & Accounts", icon: "profile" },
      { href: "/clipper/earnings", label: "Earnings", icon: "earnings" },
      { href: "/clipper/referrals", label: "Referrals", icon: "referrals" },
    ],
  },
  {
    title: "All",
    items: [
      { href: "/clipper/guidelines", label: "Guidelines", icon: "guidelines" },
      { href: "/clipper/leaderboard", label: "Leaderboard", icon: "leaderboard" },
      { href: "/clipper/chat", label: "ClipEarn Chat", icon: "chat" },
    ],
  },
];

export default async function ClipperLayout({ children }: { children: React.ReactNode }) {
  const user = await requirePageRole(["CLIPPER"], "/login");
  return (
    <AppShell
      nav={nav}
      user={{ username: user.username, avatarUrl: user.avatarUrl, role: user.role }}
      homeHref="/clipper/dashboard"
      notificationsHref="/clipper/notifications"
      devBanner={<DevBanner />}
    >
      {user.status !== "ACTIVE" && (
        <div className="mb-6 rounded-xl border border-warn/30 bg-warn/10 px-4 py-3 text-sm text-warn">
          Your account is {user.status.toLowerCase()}. You can view your history but can&apos;t join campaigns or submit clips.
        </div>
      )}
      {children}
    </AppShell>
  );
}
