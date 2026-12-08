import type { Role, User } from "@prisma/client";
import { cookies, headers } from "next/headers";
import { cache } from "react";
import { randomToken, sha256 } from "@/server/crypto";
import { db } from "@/server/db";

export const SESSION_COOKIE = "ce_session";
const SESSION_DAYS = 30;

export type SessionUser = Pick<User, "id" | "username" | "avatarUrl" | "role" | "status" | "referralCode" | "discordId">;

export async function clientIp(): Promise<string | null> {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? h.get("x-real-ip") ?? null;
}

/** Creates a DB-backed session and sets an HTTP-only, Secure (in prod), SameSite=Lax cookie. */
export async function createSession(userId: string): Promise<void> {
  const token = randomToken(32);
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86_400_000);
  const h = await headers();
  await db.session.create({
    data: {
      tokenHash: sha256(token),
      userId,
      expiresAt,
      ip: await clientIp(),
      userAgent: h.get("user-agent")?.slice(0, 300) ?? null,
    },
  });
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}

export async function destroySession(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) await db.session.deleteMany({ where: { tokenHash: sha256(token) } });
  jar.delete(SESSION_COOKIE);
}

/** Resolves the current user from the session cookie. Cached per request. */
export const getCurrentUser = cache(async (): Promise<SessionUser | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const session = await db.session.findUnique({
    where: { tokenHash: sha256(token) },
    select: {
      expiresAt: true,
      user: {
        select: { id: true, username: true, avatarUrl: true, role: true, status: true, referralCode: true, discordId: true },
      },
    },
  });
  if (!session || session.expiresAt < new Date()) return null;
  // Banned users are signed out everywhere; suspended users may still log in to see their history.
  if (session.user.status === "BANNED") return null;
  return session.user;
});

export const isStaff = (role: Role) => role === "MANAGER" || role === "ADMIN";
