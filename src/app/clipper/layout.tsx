import { ClipperShell } from "@/components/layout/clipper-shell";
import { DevBanner } from "@/components/layout/dev-banner";
import { requirePageRole } from "@/server/auth/guards";
import { getBalance } from "@/server/services/earnings";

export const dynamic = "force-dynamic";

/** "$1,234.5" style pill text; whole dollars drop the cents. */
function pill(v: string) {
  const [i, f = ""] = v.split(".");
  const int = (i || "0").replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const cents = (f + "00").slice(0, 2);
  return `$${int}${cents === "00" ? "" : `.${cents}`}`;
}

export default async function ClipperLayout({ children }: { children: React.ReactNode }) {
  const user = await requirePageRole(["CLIPPER"], "/login");
  const balance = await getBalance(user.id)
    .then((b) => pill(b.availableNet.toFixed(2)))
    .catch(() => "$—");
  return (
    <ClipperShell user={{ username: user.username, avatarUrl: user.avatarUrl, role: user.role }} balance={balance} devBanner={<DevBanner />}>
      {user.status !== "ACTIVE" && (
        <div className="mb-6 rounded-xl border border-warn/30 bg-warn/10 px-4 py-3 text-sm text-warn">
          Your account is {user.status.toLowerCase()}. You can view your history but can&apos;t join campaigns or submit clips.
        </div>
      )}
      {children}
    </ClipperShell>
  );
}
