import { Prisma, type Role, type UserStatus } from "@prisma/client";
import bcrypt from "bcryptjs";
import type { DiscordIdentity } from "@/server/auth/discord";
import { randomAlphanumeric } from "@/server/crypto";
import { db, type DbOrTx } from "@/server/db";
import { Errors } from "@/server/errors";
import { logger } from "@/server/logger";
import { audit } from "./audit";
import { notify } from "./notifications";

/** e.g. "ANYA4205": up to 4 letters from the username + 4 random digits. */
export async function generateReferralCode(username: string, client: DbOrTx = db): Promise<string> {
  const prefix = (username.replace(/[^a-z]/gi, "").toUpperCase() + "CLIP").slice(0, 4);
  for (let i = 0; i < 10; i++) {
    const code = `${prefix}${randomAlphanumeric(4, "0123456789")}`;
    const taken = await client.user.findUnique({ where: { referralCode: code }, select: { id: true } });
    if (!taken) return code;
  }
  return `${prefix}${randomAlphanumeric(8, "ABCDEFGHJKLMNPQRSTUVWXYZ23456789")}`;
}

/**
 * Discord login (spec §6, §9): look up by Discord ID (never username). New users get
 * a CLIPPER profile automatically; returning users get their profile refreshed.
 */
export async function upsertDiscordUser(identity: DiscordIdentity, referralCode: string | null, ip: string | null) {
  const existing = await db.user.findUnique({ where: { discordId: identity.id } });
  const displayName = identity.globalName ?? identity.username;

  if (existing) {
    const user = await db.user.update({
      where: { id: existing.id },
      data: {
        username: displayName,
        avatarUrl: identity.avatarUrl,
        email: identity.email ?? existing.email,
        lastLoginAt: new Date(),
      },
    });
    await audit({ actorId: user.id, action: "LOGIN", targetType: "user", targetId: user.id, ip });
    return { user, created: false };
  }

  const user = await db.$transaction(async (tx) => {
    const created = await tx.user.create({
      data: {
        discordId: identity.id,
        username: displayName,
        email: identity.email,
        avatarUrl: identity.avatarUrl,
        role: "CLIPPER",
        referralCode: await generateReferralCode(displayName, tx),
        lastLoginAt: new Date(),
      },
    });
    if (referralCode) {
      const referrer = await tx.user.findUnique({ where: { referralCode: referralCode.toUpperCase() }, select: { id: true } });
      // Self-referral is impossible for a brand-new account, but guard anyway.
      if (referrer && referrer.id !== created.id) {
        await tx.referral.create({
          data: { referrerId: referrer.id, referredUserId: created.id, referralCode: referralCode.toUpperCase() },
        });
      }
    }
    await audit({ actorId: created.id, action: "USER_CREATED", targetType: "user", targetId: created.id, ip }, tx);
    await audit({ actorId: created.id, action: "LOGIN", targetType: "user", targetId: created.id, ip }, tx);
    await notify(
      created.id,
      {
        type: "SYSTEM",
        title: "Welcome to ClipEarn",
        message: "Your profile is ready. Connect and verify a social account, then join a campaign to start earning.",
        link: "/clipper/profile",
      },
      tx,
    );
    return created;
  });
  logger.info("clipper created", { userId: user.id });
  return { user, created: true };
}

let dummyHash: string | undefined;

export async function verifyStaffPassword(loginEmail: string, password: string) {
  const user = await db.user.findUnique({ where: { loginEmail: loginEmail.toLowerCase().trim() } });
  // Constant-ish work even when the user does not exist.
  dummyHash ??= await bcrypt.hash("clipearn-timing-equaliser", 12);
  const hash = user?.passwordHash ?? dummyHash;
  const ok = await bcrypt.compare(password, hash);
  if (!user || !ok || (user.role !== "MANAGER" && user.role !== "ADMIN")) return null;
  if (user.status !== "ACTIVE") throw Errors.accountRestricted();
  return user;
}

export async function createManager(actorId: string, input: { username: string; loginEmail: string; password: string; role: Role }, ip: string | null) {
  if (input.role === "CLIPPER") throw Errors.validation("Staff accounts must be MANAGER or ADMIN.");
  const passwordHash = await bcrypt.hash(input.password, 12);
  try {
    const user = await db.user.create({
      data: {
        username: input.username,
        loginEmail: input.loginEmail.toLowerCase().trim(),
        passwordHash,
        role: input.role,
        referralCode: await generateReferralCode(input.username),
      },
    });
    await audit({ actorId, action: "MANAGER_CREATED", targetType: "user", targetId: user.id, newValue: { role: input.role, username: input.username }, ip });
    return user;
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      throw Errors.conflict("EMAIL_TAKEN", "A staff account with that email already exists.");
    }
    throw e;
  }
}

/** Suspend / ban / reactivate. Financial history is never deleted (spec §45). */
export async function setUserStatus(
  actor: { id: string; role: Role },
  userId: string,
  status: UserStatus,
  reason: string,
  ip: string | null,
) {
  const target = await db.user.findUnique({ where: { id: userId } });
  if (!target) throw Errors.notFound("User");
  if (target.id === actor.id) throw Errors.forbidden("You cannot change your own account status.");
  // Managers may only act on clippers; bans and staff changes are admin-only.
  if (actor.role === "MANAGER" && (target.role !== "CLIPPER" || status === "BANNED")) {
    throw Errors.forbidden("Only admins can ban users or change staff accounts.");
  }
  await db.$transaction(async (tx) => {
    await tx.user.update({ where: { id: userId }, data: { status, statusReason: reason } });
    if (status === "BANNED") await tx.session.deleteMany({ where: { userId } });
    await audit(
      { actorId: actor.id, action: "USER_STATUS_CHANGED", targetType: "user", targetId: userId, oldValue: { status: target.status }, newValue: { status, reason }, ip },
      tx,
    );
    await notify(
      userId,
      { type: "SYSTEM", title: `Account ${status.toLowerCase()}`, message: reason || `Your account status is now ${status}.` },
      tx,
    );
  });
}

export async function setUserRole(actorId: string, userId: string, role: Role, ip: string | null) {
  const target = await db.user.findUnique({ where: { id: userId } });
  if (!target) throw Errors.notFound("User");
  if (target.id === actorId) throw Errors.forbidden("You cannot change your own role.");
  await db.$transaction(async (tx) => {
    await tx.user.update({ where: { id: userId }, data: { role } });
    await tx.session.deleteMany({ where: { userId } }); // force re-login with new privileges
    await audit({ actorId, action: "USER_ROLE_CHANGED", targetType: "user", targetId: userId, oldValue: { role: target.role }, newValue: { role }, ip }, tx);
  });
}

export async function getProfile(userId: string) {
  const user = await db.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      username: true,
      avatarUrl: true,
      discordId: true,
      email: true,
      role: true,
      status: true,
      statusReason: true,
      referralCode: true,
      createdAt: true,
      payoutMethod: true,
      payoutDestinationEncrypted: true,
    },
  });
  if (!user) throw Errors.notFound("User");
  const [agg, approved, submitted, campaigns] = await Promise.all([
    db.campaignMembership.aggregate({ where: { userId }, _sum: { eligibleViews: true, grossEarnings: true } }),
    db.submission.count({ where: { userId, status: "APPROVED" } }),
    db.submission.count({ where: { userId } }),
    db.campaignMembership.count({ where: { userId } }),
  ]);
  const { payoutDestinationEncrypted, ...rest } = user;
  return {
    ...rest,
    hasPayoutDestination: !!payoutDestinationEncrypted,
    totalViews: agg._sum.eligibleViews ?? 0,
    totalEarnings: agg._sum.grossEarnings ?? new Prisma.Decimal(0),
    approvedClips: approved,
    submittedClips: submitted,
    campaignsJoined: campaigns,
  };
}

export async function listClippers(opts: { search?: string; status?: UserStatus; skip: number; take: number }) {
  const where: Prisma.UserWhereInput = {
    role: "CLIPPER",
    ...(opts.status ? { status: opts.status } : {}),
    ...(opts.search
      ? { OR: [{ username: { contains: opts.search, mode: "insensitive" } }, { discordId: opts.search }] }
      : {}),
  };
  const [rows, total] = await Promise.all([
    db.user.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: opts.skip,
      take: opts.take,
      select: {
        id: true,
        username: true,
        discordId: true,
        avatarUrl: true,
        status: true,
        createdAt: true,
        socialAccounts: { where: { verificationStatus: { in: ["VERIFIED", "PENDING"] } }, select: { platform: true, username: true, verificationStatus: true } },
        _count: { select: { memberships: true, submissions: true } },
      },
    }),
    db.user.count({ where }),
  ]);
  const ids = rows.map((r) => r.id);
  const [aggs, approved] = await Promise.all([
    db.campaignMembership.groupBy({ by: ["userId"], where: { userId: { in: ids } }, _sum: { eligibleViews: true, grossEarnings: true } }),
    db.submission.groupBy({ by: ["userId"], where: { userId: { in: ids }, status: "APPROVED" }, _count: { _all: true } }),
  ]);
  const aggMap = new Map(aggs.map((a) => [a.userId, a._sum]));
  const apprMap = new Map(approved.map((a) => [a.userId, a._count._all]));
  return {
    total,
    items: rows.map((r) => ({
      ...r,
      totalViews: aggMap.get(r.id)?.eligibleViews ?? 0,
      totalEarnings: aggMap.get(r.id)?.grossEarnings ?? new Prisma.Decimal(0),
      approvedClips: apprMap.get(r.id) ?? 0,
    })),
  };
}
