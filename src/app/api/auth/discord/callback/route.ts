import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { exchangeDiscordCode } from "@/server/auth/discord";
import { clientIp, createSession } from "@/server/auth/session";
import { AppError } from "@/server/errors";
import { logger } from "@/server/logger";
import { rateLimit } from "@/server/rate-limit";
import { upsertDiscordUser } from "@/server/services/users";

/**
 * Discord OAuth callback: validates state, exchanges the code server-side,
 * creates/updates the profile by Discord ID and starts a session.
 * Redirects only to fixed internal paths (no user-controlled redirect targets).
 */
export async function GET(req: NextRequest) {
  const fail = (reason: string) => NextResponse.redirect(new URL(`/login?error=${encodeURIComponent(reason)}`, req.url));
  try {
    await rateLimit(`discord-callback:${(await clientIp()) ?? "local"}`, 20, 60);
    const jar = await cookies();
    const expected = jar.get("ce_oauth_state")?.value;
    const state = req.nextUrl.searchParams.get("state");
    const code = req.nextUrl.searchParams.get("code");
    jar.delete("ce_oauth_state");
    if (req.nextUrl.searchParams.get("error")) return fail("Discord login was cancelled.");
    if (!expected || !state || state !== expected || !code) return fail("Login session expired. Please try again.");

    const identity = await exchangeDiscordCode(code);
    const ref = jar.get("ce_ref")?.value ?? null;
    const { user } = await upsertDiscordUser(identity, ref, await clientIp());
    jar.delete("ce_ref");
    if (user.status === "BANNED") return fail("This account has been banned.");
    await createSession(user.id);
    const dest = user.role === "CLIPPER" ? "/clipper/campaigns" : "/manager/dashboard";
    return NextResponse.redirect(new URL(dest, req.url));
  } catch (e) {
    logger.warn("discord callback failed", { error: e });
    return fail(e instanceof AppError ? e.message : "Discord login failed. Please try again.");
  }
}
