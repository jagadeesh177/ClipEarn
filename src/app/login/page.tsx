import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { DevLogin } from "@/components/auth/dev-login";
import { Wordmark } from "@/components/brand/logo";
import { Notice } from "@/components/ui/primitives";
import { discordConfigured } from "@/server/auth/discord";
import { getCurrentUser } from "@/server/auth/session";
import { devLoginEnabled } from "@/server/env";
import { recordReferralClick } from "@/server/services/referrals";

export const metadata: Metadata = { title: "Log in" };
export const dynamic = "force-dynamic";

function DiscordGlyph() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor" aria-hidden>
      <path d="M19.6 5.3A17 17 0 0 0 15.4 4l-.5 1a15.7 15.7 0 0 0-5.8 0L8.6 4a17 17 0 0 0-4.2 1.3C1.7 9.3 1 13.2 1.3 17a17 17 0 0 0 5.2 2.6l1.1-1.8a11 11 0 0 1-1.7-.8l.4-.3a12.2 12.2 0 0 0 11.4 0l.4.3-1.7.8 1.1 1.8a17 17 0 0 0 5.2-2.6c.4-4.4-.7-8.3-2.9-11.7ZM8.7 14.7c-1 0-1.9-1-1.9-2.1s.8-2.1 1.9-2.1 1.9 1 1.9 2.1-.8 2.1-1.9 2.1Zm6.6 0c-1 0-1.9-1-1.9-2.1s.8-2.1 1.9-2.1 1.9 1 1.9 2.1-.8 2.1-1.9 2.1Z" />
    </svg>
  );
}

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ ref?: string; error?: string }> }) {
  const { ref, error } = await searchParams;
  const user = await getCurrentUser();
  if (user) redirect(user.role === "CLIPPER" ? "/clipper/campaigns" : "/manager/dashboard");
  if (ref) await recordReferralClick(ref).catch(() => {});
  const configured = discordConfigured();

  return (
    <div className="bg-grid flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-sm">
        <div className="rounded-3xl border border-border bg-surface p-8 shadow-2xl">
          <div className="flex flex-col items-center text-center">
            <Link href="/"><Wordmark className="mx-auto h-14" priority /></Link>
            <h1 className="mt-6 text-2xl font-bold tracking-tight">Get paid for every view</h1>
            <p className="mt-2 text-sm text-muted">Post clips for brands on TikTok, Instagram and YouTube.</p>
          </div>
          {error && <div className="mt-6"><Notice tone="bad">{error}</Notice></div>}
          {ref && <p className="mt-6 text-center text-xs text-muted">Invited with code <span className="font-mono text-fg">{ref.toUpperCase()}</span></p>}
          {configured ? (
            <a
              href={`/api/auth/discord${ref ? `?ref=${encodeURIComponent(ref)}` : ""}`}
              className="mt-6 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#5865F2] font-medium text-white transition hover:brightness-110"
            >
              <DiscordGlyph /> Continue with Discord
            </a>
          ) : (
            <div className="mt-6"><Notice tone="warn">Discord login isn&apos;t configured on this server yet (DISCORD_CLIENT_ID / SECRET / REDIRECT_URI).</Notice></div>
          )}
          <p className="mt-4 text-center text-xs text-muted">New here? Continuing creates your ClipEarn profile automatically. By continuing you agree to our <Link href="/guidelines" className="underline hover:text-fg">Guidelines</Link>.</p>
          {devLoginEnabled() && <DevLogin roles={["CLIPPER"]} />}
        </div>
        <p className="mt-6 text-center text-sm text-muted">
          Campaign manager? <Link href="/manager/login" className="text-brand hover:underline">Manager login</Link>
        </p>
      </div>
    </div>
  );
}
