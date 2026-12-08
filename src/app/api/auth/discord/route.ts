import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { discordAuthorizeUrl } from "@/server/auth/discord";
import { randomToken } from "@/server/crypto";
import { handler } from "@/server/http";

/** Starts Discord OAuth. The `state` value is bound to an HTTP-only cookie and checked on callback. */
export const GET = handler(async (req: NextRequest) => {
  const state = randomToken(24);
  const jar = await cookies();
  const opts = { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax" as const, path: "/", maxAge: 600 };
  jar.set("ce_oauth_state", state, opts);
  const ref = req.nextUrl.searchParams.get("ref") ?? jar.get("ce_ref")?.value;
  if (ref && /^[A-Z0-9]{4,16}$/i.test(ref)) jar.set("ce_ref", ref.toUpperCase(), { ...opts, maxAge: 7 * 86_400 });
  return NextResponse.redirect(discordAuthorizeUrl(state));
}, { rateLimit: 30 });
