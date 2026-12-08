import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUser, clientIp } from "@/server/auth/session";
import { AppError } from "@/server/errors";
import { logger } from "@/server/logger";
import { connectFromOAuth } from "@/server/services/social-accounts";

export async function GET(req: NextRequest, { params }: { params: Promise<{ platform: string }> }) {
  const back = (msg?: string) =>
    NextResponse.redirect(new URL(`/clipper/profile${msg ? `?error=${encodeURIComponent(msg)}` : "?connected=1"}`, req.url));
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.redirect(new URL("/login", req.url));
    const platform = (await params).platform.toUpperCase();
    const jar = await cookies();
    const saved = jar.get("ce_social_state")?.value;
    jar.delete("ce_social_state");
    const [p, uid, state] = saved?.split(":") ?? [];
    const code = req.nextUrl.searchParams.get("code");
    if (!saved || p !== platform || uid !== user.id || state !== req.nextUrl.searchParams.get("state") || !code) {
      return back("Connection expired. Please try again.");
    }
    if (platform !== "TIKTOK" && platform !== "INSTAGRAM") return back("Unsupported platform.");
    await connectFromOAuth(user.id, platform, code, await clientIp());
    return back();
  } catch (e) {
    logger.warn("social oauth callback failed", { error: e });
    return back(e instanceof AppError ? e.message : "Could not connect that account.");
  }
}
