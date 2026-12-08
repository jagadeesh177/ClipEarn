import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { assertActive, requireApiUser } from "@/server/auth/guards";
import { randomToken } from "@/server/crypto";
import { loadIntegrationConfig } from "@/server/integrations-config";
import { Errors } from "@/server/errors";
import { handler } from "@/server/http";
import { getProvider } from "@/server/providers/social";

const platformParam = z.enum(["instagram", "tiktok", "youtube"]);

/** Starts OAuth for platforms that require it (TikTok, Instagram). State is bound to user + cookie. */
export const GET = handler<{ platform: string }>(async (_req, { params }) => {
  const user = await requireApiUser();
  assertActive(user);
  await loadIntegrationConfig();
  const platform = platformParam.parse((await params).platform).toUpperCase() as "INSTAGRAM" | "TIKTOK" | "YOUTUBE";
  const provider = getProvider(platform);
  if (provider.connectMode !== "OAUTH" || !provider.authorizeUrl) throw Errors.validation("This platform connects by handle.");
  if (!provider.isConfigured()) throw Errors.providerUnavailable();
  const state = randomToken(24);
  (await cookies()).set("ce_social_state", `${platform}:${user.id}:${state}`, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 600,
  });
  return NextResponse.redirect(provider.authorizeUrl(state));
}, { rateLimit: 10 });
