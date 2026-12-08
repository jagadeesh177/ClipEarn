import { AppShell, type NavSection } from "@/components/layout/app-shell";
import { DevBanner } from "@/components/layout/dev-banner";
import { requirePageRole, STAFF } from "@/server/auth/guards";

export const dynamic = "force-dynamic";

export default async function ManagerLayout({ children }: { children: React.ReactNode }) {
  const user = await requirePageRole(STAFF, "/manager/login");
  const isAdmin = user.role === "ADMIN";
  const nav: NavSection[] = [
    {
      title: "Manage",
      items: [
        { href: "/manager/dashboard", label: "Dashboard", icon: "dashboard" },
        { href: "/manager/campaigns", label: "Campaigns", icon: "campaigns" },
        { href: "/manager/submissions", label: "Submissions", icon: "submissions" },
        { href: "/manager/verifications", label: "Verifications", icon: "gauge" },
        { href: "/manager/clippers", label: "Clippers", icon: "clippers" },
        { href: "/manager/leaderboards", label: "Leaderboards", icon: "leaderboard" },
        { href: "/manager/earnings", label: "Earnings", icon: "earnings" },
        { href: "/manager/payouts", label: "Payouts", icon: "payouts" },
        { href: "/manager/fraud", label: "Fraud Flags", icon: "fraud" },
        { href: "/manager/notifications", label: "Notifications", icon: "notifications" },
        { href: "/manager/chat", label: "Support Chat", icon: "chat" },
      ],
    },
    {
      title: isAdmin ? "Admin" : "Account",
      items: [
        { href: "/manager/settings", label: "Settings", icon: "settings" },
        ...(isAdmin
          ? ([
              { href: "/admin/users", label: "Users & Staff", icon: "clippers" },
              { href: "/manager/audit-logs", label: "Audit Logs", icon: "audit" },
            ] as const)
          : []),
      ],
    },
  ];
  return (
    <AppShell
      nav={nav}
      user={{ username: user.username, avatarUrl: user.avatarUrl, role: user.role }}
      homeHref="/manager/dashboard"
      notificationsHref="/manager/notifications"
      devBanner={<DevBanner />}
    >
      {children}
    </AppShell>
  );
}
