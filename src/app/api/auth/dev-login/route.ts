import { z } from "zod";
import { createSession } from "@/server/auth/session";
import { db } from "@/server/db";
import { devLoginEnabled } from "@/server/env";
import { Errors } from "@/server/errors";
import { handler, parseBody } from "@/server/http";

const body = z.object({ role: z.enum(["CLIPPER", "MANAGER", "ADMIN"]) });

/**
 * DEVELOPMENT ONLY. Logs in as a seeded demo user (isDevData = true) so the app can be
 * explored before Discord credentials are configured. Disabled unless
 * NODE_ENV !== "production" AND DEV_LOGIN_ENABLED=true; returns 404 otherwise.
 */
export const POST = handler(async (req) => {
  if (!devLoginEnabled()) throw Errors.notFound();
  const { role } = await parseBody(req, body);
  const user = await db.user.findFirst({ where: { isDevData: true, role, status: "ACTIVE" }, orderBy: { createdAt: "asc" } });
  if (!user) throw Errors.validation("No demo user for that role. Run `npm run db:seed` first.");
  await createSession(user.id);
  return { ok: true, redirect: role === "CLIPPER" ? "/clipper/campaigns" : "/manager/dashboard" };
});
