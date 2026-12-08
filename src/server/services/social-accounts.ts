import { loadIntegrationConfig } from "@/server/integrations-config";
import { Prisma, type Platform, type SocialAccount } from "@prisma/client";
import { decrypt, encrypt, randomAlphanumeric } from "@/server/crypto";
import { db } from "@/server/db";
import { AppError, Errors, Messages } from "@/server/errors";
import { logger } from "@/server/logger";
import {
  getProvider,
  isManualPlatform,
  manualPlatforms,
  ProviderNotConfiguredError,
  ProviderRequestError,
  type AccountRef,
  type SocialProfile,
  type TokenSet,
} from "@/server/providers/social";
import { audit } from "./audit";
import { flag } from "./fraud";
import { notify, notifyStaff } from "./notifications";

/** clipearn-xxxxxx — unique, short enough to paste into a bio (spec §17). */
async function newVerificationCode(): Promise<string> {
  for (let i = 0; i < 8; i++) {
    const code = `clipearn-${randomAlphanumeric(6, "0123456789abcdef")}`;
    const taken = await db.socialAccount.findUnique({ where: { verificationCode: code }, select: { id: true } });
    if (!taken) return code;
  }
  return `clipearn-${randomAlphanumeric(10, "0123456789abcdef")}`;
}

/** Public shape — tokens are never returned to the browser. */
export function publicAccount(a: SocialAccount) {
  return {
    id: a.id,
    platform: a.platform,
    username: a.username,
    profileUrl: a.profileUrl,
    verificationStatus: a.verificationStatus,
    verificationMethod: a.verificationMethod,
    verificationCode: a.verificationStatus === "PENDING" ? a.verificationCode : null,
    lastVerificationError: a.lastVerificationError,
    verificationRequestedAt: a.verificationRequestedAt,
    verifiedAt: a.verifiedAt,
    createdAt: a.createdAt,
  };
}
export type PublicSocialAccount = ReturnType<typeof publicAccount>;

export async function listAccounts(userId: string) {
  await loadIntegrationConfig();
  const rows = await db.socialAccount.findMany({
    where: { userId, verificationStatus: { not: "DISCONNECTED" } },
    orderBy: [{ platform: "asc" }, { createdAt: "asc" }],
  });
  return rows.map(publicAccount);
}

export function accountRef(a: SocialAccount): AccountRef {
  return {
    platformUserId: a.platformUserId,
    username: a.username,
    accessToken: a.accessTokenEncrypted ? decrypt(a.accessTokenEncrypted) : null,
  };
}

function mapProviderError(e: unknown): never {
  if (e instanceof ProviderNotConfiguredError) throw Errors.providerUnavailable(e.message);
  if (e instanceof ProviderRequestError) {
    throw new AppError(e.retryable ? 503 : 400, "PROVIDER_ERROR", e.message);
  }
  throw e;
}

/**
 * Shared by handle- and OAuth-based connection. The platform user id is the
 * authoritative identity (spec §19). A VERIFIED account owned by someone else
 * cannot be claimed — the attempt is flagged for review.
 */
async function attachProfile(
  userId: string,
  platform: Platform,
  profile: SocialProfile,
  method: "BIO_CODE" | "OAUTH",
  tokens: TokenSet | null,
  ip: string | null,
) {
  const claimedElsewhere = await db.socialAccount.findFirst({
    where: { platform, platformUserId: profile.platformUserId, verificationStatus: "VERIFIED", userId: { not: userId } },
    select: { userId: true },
  });
  if (claimedElsewhere) {
    await flag({
      type: "SHARED_SOCIAL_ACCOUNT",
      severity: "MEDIUM",
      userId,
      description: `Tried to connect ${platform} @${profile.username} (${profile.platformUserId}), already verified by user ${claimedElsewhere.userId}.`,
    });
    throw Errors.conflict("SOCIAL_ALREADY_CLAIMED", Messages.socialAlreadyClaimed);
  }

  const tokenData = tokens
    ? {
        accessTokenEncrypted: encrypt(tokens.accessToken),
        refreshTokenEncrypted: tokens.refreshToken ? encrypt(tokens.refreshToken) : null,
        tokenExpiresAt: tokens.expiresAt ?? null,
      }
    : {};

  const existing = await db.socialAccount.findUnique({
    where: { userId_platform_platformUserId: { userId, platform, platformUserId: profile.platformUserId } },
  });
  if (existing?.verificationStatus === "VERIFIED") {
    // Already verified: just refresh the username/tokens (usernames can change).
    const a = await db.socialAccount.update({
      where: { id: existing.id },
      data: { username: profile.username, profileUrl: profile.profileUrl, ...tokenData },
    });
    return publicAccount(a);
  }
  const code = await newVerificationCode();
  const data = {
    username: profile.username,
    profileUrl: profile.profileUrl,
    verificationCode: code,
    verificationStatus: "PENDING" as const,
    verificationMethod: method,
    lastVerificationError: null,
    ...tokenData,
  };
  const account = existing
    ? await db.socialAccount.update({ where: { id: existing.id }, data })
    : await db.socialAccount.create({ data: { userId, platform, platformUserId: profile.platformUserId, ...data } });
  await audit({ actorId: userId, action: "SOCIAL_ACCOUNT_CONNECTED", targetType: "social_account", targetId: account.id, newValue: { platform, username: profile.username }, ip });
  return publicAccount(account);
}

export async function connectByHandle(userId: string, platform: Platform, handle: string, ip: string | null) {
  await loadIntegrationConfig();
  const provider = getProvider(platform);
  if (provider.connectMode !== "HANDLE") {
    throw Errors.validation(`${platform} accounts are connected by signing in with ${platform}.`);
  }
  let profile: SocialProfile;
  try {
    profile = await provider.connect(handle);
  } catch (e) {
    mapProviderError(e);
  }
  return attachProfile(userId, platform, profile, "BIO_CODE", null, ip);
}

export async function connectFromOAuth(userId: string, platform: Platform, code: string, ip: string | null) {
  await loadIntegrationConfig();
  const provider = getProvider(platform);
  if (!provider.exchangeCode) throw Errors.validation("This platform does not support OAuth connection.");
  try {
    const { tokens, profile } = await provider.exchangeCode(code);
    return await attachProfile(userId, platform, profile, "OAUTH", tokens, ip);
  } catch (e) {
    if (e instanceof AppError) throw e;
    mapProviderError(e);
  }
}

/** Checks the bio for the verification code via the platform integration (spec §17). */
export async function verifyAccount(userId: string, accountId: string, ip: string | null) {
  await loadIntegrationConfig();
  const account = await db.socialAccount.findUnique({ where: { id: accountId } });
  if (!account || account.userId !== userId) throw Errors.notFound("Social account");
  if (account.verificationStatus === "VERIFIED") return publicAccount(account);
  if (account.verificationStatus !== "PENDING" || !account.verificationCode) {
    throw Errors.validation("Reconnect this account to get a new verification code.");
  }

  // Manager-verified platforms: queue the account for a staff bio check.
  if (isManualPlatform(account.platform)) {
    const updated = await db.socialAccount.update({
      where: { id: account.id },
      data: { verificationRequestedAt: new Date(), lastVerificationError: null, verificationAttempts: { increment: 1 } },
    });
    if (!account.verificationRequestedAt) {
      await notifyStaff({
        type: "SYSTEM",
        title: "Account waiting for verification",
        message: `@${account.username} (${account.platform}) asked for a bio check.`,
        link: "/manager/verifications",
      });
    }
    return publicAccount(updated);
  }

  let result: { verified: boolean; reason?: string };
  try {
    result = await getProvider(account.platform).verifyAccount(accountRef(account), account.verificationCode);
  } catch (e) {
    mapProviderError(e);
  }

  if (!result.verified) {
    const updated = await db.socialAccount.update({
      where: { id: account.id },
      data: { verificationAttempts: { increment: 1 }, lastVerificationError: result.reason ?? "Verification failed." },
    });
    await notify(userId, {
      type: "SOCIAL_VERIFICATION_FAILED",
      title: "Verification failed",
      message: result.reason ?? `We couldn't verify @${account.username}.`,
      link: "/clipper/profile",
    });
    throw new AppError(400, "VERIFICATION_FAILED", result.reason ?? "Verification failed.", { account: publicAccount(updated) });
  }

  return publicAccount(await markVerified(account.id, userId, userId, ip));
}

/** Shared success path for automatic and manager verification. */
async function markVerified(accountId: string, ownerId: string, actorId: string, ip: string | null) {
  try {
    return await db.$transaction(async (tx) => {
      const a = await tx.socialAccount.update({
        where: { id: accountId },
        data: {
          verificationStatus: "VERIFIED",
          verifiedAt: new Date(),
          verificationCode: null, // expire the code once used
          verificationRequestedAt: null,
          lastVerificationError: null,
        },
      });
      // Re-enable tracking for submissions that were paused when this account was disconnected.
      await tx.submission.updateMany({
        where: { socialAccountId: a.id, availability: "ACCOUNT_DISCONNECTED" },
        data: { availability: "AVAILABLE" },
      });
      await audit(
        { actorId, action: "SOCIAL_ACCOUNT_VERIFIED", targetType: "social_account", targetId: a.id, newValue: { platform: a.platform, platformUserId: a.platformUserId, by: actorId === ownerId ? "platform" : "manager" }, ip },
        tx,
      );
      await notify(ownerId, { type: "SOCIAL_VERIFIED", title: "Account verified", message: `@${a.username} on ${a.platform} is verified. You can now submit clips from it.`, link: "/clipper/campaigns" }, tx);
      return a;
    });
  } catch (e) {
    // The partial unique index (one VERIFIED owner per platform account) lost a race.
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      throw Errors.conflict("SOCIAL_ALREADY_CLAIMED", Messages.socialAlreadyClaimed);
    }
    throw e;
  }
}

/** Staff decision on a manager-verified account (bio checked by a human). */
export async function staffReviewAccount(actorId: string, accountId: string, approve: boolean, reason: string | null, ip: string | null) {
  const a = await db.socialAccount.findUnique({ where: { id: accountId } });
  if (!a) throw Errors.notFound("Social account");
  if (a.verificationStatus !== "PENDING") throw Errors.validation(`This account is already ${a.verificationStatus.toLowerCase()}.`);
  if (approve) return publicAccount(await markVerified(a.id, a.userId, actorId, ip));
  const msg = reason?.trim() || `We couldn't find ${a.verificationCode} in the bio of @${a.username}. Add it and request verification again.`;
  const updated = await db.$transaction(async (tx) => {
    const u = await tx.socialAccount.update({ where: { id: a.id }, data: { verificationRequestedAt: null, lastVerificationError: msg } });
    await audit({ actorId, action: "SOCIAL_ACCOUNT_REJECTED", targetType: "social_account", targetId: a.id, newValue: { reason: msg }, ip }, tx);
    await notify(a.userId, { type: "SOCIAL_VERIFICATION_FAILED", title: "Verification not approved", message: msg, link: "/clipper/profile" }, tx);
    return u;
  });
  return publicAccount(updated);
}

/** Accounts waiting for a staff bio check (manager-verified platforms). */
export async function listPendingVerifications() {
  await loadIntegrationConfig();
  return db.socialAccount.findMany({
    where: { verificationStatus: "PENDING", platform: { in: manualPlatforms() } },
    orderBy: [{ verificationRequestedAt: { sort: "asc", nulls: "last" } }, { createdAt: "asc" }],
    take: 200,
    include: { user: { select: { id: true, username: true, status: true } } },
  });
}

/** Disconnect keeps all history; submissions from this account stop accruing until it is re-verified. */
export async function disconnectAccount(userId: string, accountId: string, ip: string | null) {
  const account = await db.socialAccount.findUnique({ where: { id: accountId } });
  if (!account || account.userId !== userId) throw Errors.notFound("Social account");
  await db.$transaction(async (tx) => {
    await tx.socialAccount.update({
      where: { id: accountId },
      data: {
        verificationStatus: "DISCONNECTED",
        verificationCode: null,
        accessTokenEncrypted: null,
        refreshTokenEncrypted: null,
        tokenExpiresAt: null,
      },
    });
    await tx.submission.updateMany({
      where: { socialAccountId: accountId, status: "APPROVED" },
      data: { availability: "ACCOUNT_DISCONNECTED" },
    });
    await audit({ actorId: userId, action: "SOCIAL_ACCOUNT_DISCONNECTED", targetType: "social_account", targetId: accountId, oldValue: { status: account.verificationStatus }, ip }, tx);
  });
}

/** Refreshes OAuth tokens that expire within `withinHours` (refresh-social-tokens job). */
export async function refreshExpiringTokens(withinHours = 72) {
  await loadIntegrationConfig();
  const soon = new Date(Date.now() + withinHours * 3_600_000);
  const accounts = await db.socialAccount.findMany({
    where: { verificationStatus: "VERIFIED", tokenExpiresAt: { lte: soon }, accessTokenEncrypted: { not: null } },
    take: 500,
  });
  let refreshed = 0;
  for (const a of accounts) {
    const provider = getProvider(a.platform);
    try {
      // Instagram refreshes with the current access token; TikTok with its refresh token.
      const secret = a.refreshTokenEncrypted ? decrypt(a.refreshTokenEncrypted) : decrypt(a.accessTokenEncrypted!);
      const t = await provider.refreshToken(secret);
      await db.socialAccount.update({
        where: { id: a.id },
        data: {
          accessTokenEncrypted: encrypt(t.accessToken),
          refreshTokenEncrypted: t.refreshToken ? encrypt(t.refreshToken) : a.refreshTokenEncrypted,
          tokenExpiresAt: t.expiresAt ?? null,
        },
      });
      refreshed++;
    } catch (e) {
      logger.warn("token refresh failed", { accountId: a.id, platform: a.platform, error: e });
      if (a.tokenExpiresAt && a.tokenExpiresAt < new Date()) {
        await notify(a.userId, {
          type: "SYSTEM",
          title: "Reconnect your account",
          message: `Your ${a.platform} connection for @${a.username} expired. Reconnect it so we can keep tracking views.`,
          link: "/clipper/profile",
        });
      }
    }
  }
  return { checked: accounts.length, refreshed };
}
