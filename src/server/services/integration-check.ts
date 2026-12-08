import type { Platform } from "@prisma/client";
import { discordConfigured } from "@/server/auth/discord";
import { getProvider } from "@/server/providers/social";

/**
 * Live, server-side check of every social integration. Runs from the deployment's own
 * region, so results don't depend on the viewer's network. Never returns secrets —
 * only public client IDs (they appear in browser URLs anyway) and redirect URIs.
 */
export type CheckStatus = "ok" | "action_needed" | "not_configured" | "unknown";

export interface IntegrationResult {
  name: string;
  status: CheckStatus;
  detail: string;
  /** Exact value to register in the platform's developer portal. */
  redirectUri?: string;
  portal?: string;
  steps?: string[];
}

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36";

async function follow(url: string, hops = 8): Promise<{ finalUrl: string; status: number; body?: string }> {
  let u = url;
  for (let i = 0; i < hops; i++) {
    const res = await fetch(u, { redirect: "manual", headers: { "user-agent": UA, "accept-language": "en-US" }, signal: AbortSignal.timeout(12_000) });
    const loc = res.headers.get("location");
    if (!loc) return { finalUrl: u, status: res.status, body: (await res.text()).slice(0, 200_000) };
    u = new URL(loc, u).toString();
  }
  return { finalUrl: u, status: 0 };
}

const errorMessage = (url: string) => {
  const m = url.match(/[?&](?:message|error_message|error_description|error)=([^&]+)/);
  return m ? decodeURIComponent(m[1]!.replace(/\+/g, " ")) : null;
};

async function checkInstagram(): Promise<IntegrationResult> {
  const base: Omit<IntegrationResult, "status" | "detail"> = {
    name: "Instagram",
    redirectUri: process.env.META_REDIRECT_URI,
    portal: "https://developers.facebook.com/apps → your app → Instagram → API setup with Instagram login → Set up Instagram business login",
    steps: [
      "Under “Business login settings → OAuth redirect URIs”, add the redirect URI shown here exactly (https, no trailing slash) and save.",
      "While the app is in Development mode, add each creator under App roles → Roles → Instagram Testers, and they must accept the invite in Instagram (Settings → Website permissions → Tester invites).",
      "Request Advanced Access / App Review for instagram_business_basic and instagram_business_manage_insights before opening to the public.",
    ],
  };
  if (!process.env.META_APP_ID || !process.env.META_APP_SECRET || !process.env.META_REDIRECT_URI) {
    return { ...base, status: "not_configured", detail: "META_APP_ID / META_APP_SECRET / META_REDIRECT_URI are not all set." };
  }
  const url = getProvider("INSTAGRAM").authorizeUrl?.("integration-check");
  if (!url) return { ...base, status: "unknown", detail: "Provider did not produce an authorize URL." };
  try {
    const rejected = (finalUrl: string) => errorMessage(finalUrl) ?? (/\/error\/?(\?|$)/.test(finalUrl) ? "unknown error" : null);
    // Control: a redirect URI that is certainly NOT registered. If Instagram doesn't reject
    // it either, it validates later (in the browser) and this check can't tell — say so.
    const control = new URL(url);
    control.searchParams.set("redirect_uri", "https://clipearn-integration-check.invalid/never-registered");
    const [r, c] = await Promise.all([follow(url), follow(control.toString())]);
    const err = rejected(r.finalUrl);
    if (err) return { ...base, status: "action_needed", detail: `Instagram rejected the request: ${err}` };
    if (!rejected(c.finalUrl)) {
      return {
        ...base,
        status: "unknown",
        detail:
          "Instagram only validates the redirect URI after login, so the server can't confirm it. If “Continue with Instagram” shows “Invalid redirect_uri”, register the URI below in the Meta portal.",
      };
    }
    return { ...base, status: "ok", detail: "Instagram accepts the app ID and redirect URI (an unregistered control URI was rejected, this one wasn't)." };
  } catch (e) {
    return { ...base, status: "unknown", detail: `Could not reach Instagram: ${(e as Error).message}` };
  }
}

async function checkTikTok(): Promise<IntegrationResult> {
  const base: Omit<IntegrationResult, "status" | "detail"> = {
    name: "TikTok",
    redirectUri: process.env.TIKTOK_REDIRECT_URI,
    portal: "https://developers.tiktok.com/apps → your app → Login Kit",
    steps: [
      "In Login Kit → Redirect URI, add the redirect URI shown here exactly.",
      "Add products Login Kit + Display API (scopes user.info.basic, user.info.profile, video.list).",
      "While in Sandbox, add creators under Sandbox → Target users. Submit for review to go public.",
    ],
  };
  if (!process.env.TIKTOK_CLIENT_KEY || !process.env.TIKTOK_CLIENT_SECRET || !process.env.TIKTOK_REDIRECT_URI) {
    return { ...base, status: "not_configured", detail: "TIKTOK_CLIENT_KEY / TIKTOK_CLIENT_SECRET / TIKTOK_REDIRECT_URI are not all set." };
  }
  const url = getProvider("TIKTOK").authorizeUrl?.("integration-check");
  if (!url) return { ...base, status: "unknown", detail: "Provider did not produce an authorize URL." };
  try {
    const r = await follow(url);
    const err = errorMessage(r.finalUrl);
    if (err) return { ...base, status: "action_needed", detail: `TikTok rejected the request: ${err}` };
    const body = r.body ?? "";
    if (/redirect_uri/i.test(body) && /(invalid|mismatch|not\s+match)/i.test(body)) {
      return { ...base, status: "action_needed", detail: "TikTok reports a redirect_uri problem." };
    }
    if (/client_key/i.test(body) && /invalid/i.test(body)) return { ...base, status: "action_needed", detail: "TikTok reports an invalid client key." };
    return { ...base, status: "unknown", detail: "TikTok's consent page loads in the browser, so the redirect URI can only be confirmed by trying “Continue with TikTok” once." };
  } catch (e) {
    return { ...base, status: "unknown", detail: `Could not reach TikTok: ${(e as Error).message}` };
  }
}

async function checkYouTube(): Promise<IntegrationResult> {
  const base: Omit<IntegrationResult, "status" | "detail"> = {
    name: "YouTube",
    portal: "https://console.cloud.google.com/apis → YouTube Data API v3",
    steps: ["Enable “YouTube Data API v3” for the project that owns GOOGLE_API_KEY.", "Creators connect by entering their channel handle — no OAuth redirect needed."],
  };
  if (!process.env.GOOGLE_API_KEY) return { ...base, status: "not_configured", detail: "GOOGLE_API_KEY is not set." };
  try {
    const res = await fetch(
      `https://www.googleapis.com/youtube/v3/channels?part=snippet&forHandle=%40YouTube&key=${encodeURIComponent(process.env.GOOGLE_API_KEY)}`,
      { signal: AbortSignal.timeout(12_000) },
    );
    const data = (await res.json()) as { items?: unknown[]; error?: { message?: string } };
    if (res.ok && data.items?.length) return { ...base, status: "ok", detail: "API key works — channel lookups and view counts are live." };
    return { ...base, status: "action_needed", detail: `YouTube API error: ${data.error?.message ?? res.status}` };
  } catch (e) {
    return { ...base, status: "unknown", detail: `Could not reach YouTube: ${(e as Error).message}` };
  }
}

function checkDiscord(): IntegrationResult {
  return {
    name: "Discord (login)",
    status: discordConfigured() ? "ok" : "not_configured",
    detail: discordConfigured() ? "Configured." : "DISCORD_CLIENT_ID / SECRET / REDIRECT_URI are not all set.",
    redirectUri: process.env.DISCORD_REDIRECT_URI,
    portal: "https://discord.com/developers/applications → your app → OAuth2 → Redirects",
  };
}

export async function checkIntegrations(): Promise<IntegrationResult[]> {
  const [ig, tt, yt] = await Promise.all([checkInstagram(), checkTikTok(), checkYouTube()]);
  return [ig, tt, yt, checkDiscord()];
}

export const PLATFORM_FOR: Record<string, Platform> = { Instagram: "INSTAGRAM", TikTok: "TIKTOK", YouTube: "YOUTUBE" };
