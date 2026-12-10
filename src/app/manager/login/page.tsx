import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { DevLogin } from "@/components/auth/dev-login";
import { ManagerLoginForm } from "@/components/auth/manager-login-form";
import { Wordmark } from "@/components/brand/logo";
import { discordConfigured } from "@/server/auth/discord";
import { getCurrentUser, isStaff } from "@/server/auth/session";
import { devLoginEnabled } from "@/server/env";

export const metadata: Metadata = { title: "Manager login" };
export const dynamic = "force-dynamic";

export default async function ManagerLogin() {
  const user = await getCurrentUser();
  if (user && isStaff(user.role)) redirect("/manager/dashboard");
  return (
    <div className="bg-grid flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-sm">
        <div className="rounded-3xl border border-border bg-surface p-8 shadow-2xl">
          <div className="flex flex-col items-center text-center">
            <Link href="/"><Wordmark className="mx-auto h-14" priority /></Link>
            <h1 className="mt-5 text-2xl font-semibold">Manager Login</h1>
            <span className="mt-2 rounded-full border border-accent/30 bg-accent/10 px-3 py-1 text-xs font-medium text-accent">Campaign Manager / Admin</span>
          </div>
          {user && !isStaff(user.role) && (
            <p className="mt-6 text-center text-xs text-muted">You&apos;re signed in as a clipper. Clipper accounts can&apos;t access manager tools.</p>
          )}
          {discordConfigured() && (
            <>
              <a
                href="/api/auth/discord"
                className="mt-6 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#5865F2] text-sm font-medium text-white transition hover:brightness-110"
              >
                Continue with Discord
              </a>
              <p className="mt-2 text-center text-xs text-muted">For staff whose Discord account has manager or admin access.</p>
              <div className="mt-6 flex items-center gap-3 text-xs text-muted">
                <span className="h-px flex-1 bg-border" /> or use email <span className="h-px flex-1 bg-border" />
              </div>
            </>
          )}
          <ManagerLoginForm />
          <p className="mt-3 text-center text-xs text-muted">
            No password yet? Sign in with Discord, then set one in Settings → Your login.
          </p>
          {devLoginEnabled() && <DevLogin roles={["MANAGER", "ADMIN"]} />}
        </div>
        <p className="mt-6 text-center text-sm text-muted">
          Clipper? <Link href="/login" className="text-brand hover:underline">Log in with Discord</Link>
        </p>
      </div>
    </div>
  );
}
