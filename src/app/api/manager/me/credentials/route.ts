import { Prisma } from "@prisma/client";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { requireApiRole, STAFF } from "@/server/auth/guards";
import { clientIp } from "@/server/auth/session";
import { db } from "@/server/db";
import { AppError, Errors } from "@/server/errors";
import { handler, parseBody } from "@/server/http";
import { rateLimit } from "@/server/rate-limit";
import { audit } from "@/server/services/audit";

const body = z.object({
  loginEmail: z.string().trim().email().max(200),
  password: z.string().min(12, "Use at least 12 characters").max(200),
  currentPassword: z.string().max(200).optional(),
});

/**
 * Lets a signed-in manager/admin set their own email + password for /manager/login.
 * Changing an existing password requires the current one.
 */
export const POST = handler(async (req) => {
  const user = await requireApiRole(STAFF);
  await rateLimit(`credentials:${user.id}`, 5, 15 * 60);
  const input = await parseBody(req, body);
  const me = await db.user.findUniqueOrThrow({ where: { id: user.id }, select: { passwordHash: true, loginEmail: true } });
  if (me.passwordHash) {
    const ok = input.currentPassword ? await bcrypt.compare(input.currentPassword, me.passwordHash) : false;
    if (!ok) throw new AppError(400, "CURRENT_PASSWORD", "Your current password is incorrect.");
  }
  const loginEmail = input.loginEmail.toLowerCase();
  try {
    await db.user.update({ where: { id: user.id }, data: { loginEmail, passwordHash: await bcrypt.hash(input.password, 12) } });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      throw Errors.conflict("EMAIL_TAKEN", "Another staff account already uses that email.");
    }
    throw e;
  }
  await audit({
    actorId: user.id,
    action: "CREDENTIALS_CHANGED",
    targetType: "user_credentials",
    targetId: user.id,
    oldValue: { loginEmail: me.loginEmail, hadPassword: !!me.passwordHash },
    newValue: { loginEmail },
    ip: await clientIp(),
  });
  return { ok: true };
}, { rateLimit: 10 });
