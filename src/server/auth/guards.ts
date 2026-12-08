import type { Role } from "@prisma/client";
import { forbidden, redirect } from "next/navigation";
import { Errors } from "@/server/errors";
import { getCurrentUser, type SessionUser } from "./session";

/* ── For pages / layouts (redirect or render 403) ─────────────────────── */

export async function requirePageUser(loginPath = "/login"): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) redirect(loginPath);
  return user;
}

export async function requirePageRole(roles: Role[], loginPath = "/login"): Promise<SessionUser> {
  const user = await requirePageUser(loginPath);
  if (!roles.includes(user.role)) forbidden();
  return user;
}

/* ── For API route handlers (throw typed errors → 401/403 JSON) ───────── */

export async function requireApiUser(): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) throw Errors.unauthenticated();
  return user;
}

export async function requireApiRole(roles: Role[]): Promise<SessionUser> {
  const user = await requireApiUser();
  if (!roles.includes(user.role)) throw Errors.forbidden();
  return user;
}

export const STAFF: Role[] = ["MANAGER", "ADMIN"];
export const ADMIN: Role[] = ["ADMIN"];
export const CLIPPER: Role[] = ["CLIPPER"];

/** Users who are suspended/banned may read their history but cannot create new content (spec §45). */
export function assertActive(user: SessionUser) {
  if (user.status !== "ACTIVE") throw Errors.accountRestricted();
}
