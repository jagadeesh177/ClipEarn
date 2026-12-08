import { z } from "zod";
import { clientIp, createSession } from "@/server/auth/session";
import { AppError } from "@/server/errors";
import { handler, parseBody } from "@/server/http";
import { rateLimit } from "@/server/rate-limit";
import { audit } from "@/server/services/audit";
import { verifyStaffPassword } from "@/server/services/users";
import { db } from "@/server/db";

const body = z.object({ email: z.string().email().max(200), password: z.string().min(1).max(200) });

/** Separate credential login for managers/admins. Clipper accounts can never log in here. */
export const POST = handler(async (req) => {
  const { email, password } = await parseBody(req, body);
  const ip = await clientIp();
  await rateLimit(`staff-login:${email.toLowerCase()}`, 8, 15 * 60); // brute-force protection per account
  const user = await verifyStaffPassword(email, password);
  if (!user) throw new AppError(401, "INVALID_CREDENTIALS", "Incorrect email or password.");
  await db.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  await createSession(user.id);
  await audit({ actorId: user.id, action: "LOGIN", targetType: "user", targetId: user.id, ip });
  return { ok: true, redirect: "/manager/dashboard" };
}, { rateLimit: 20 });
