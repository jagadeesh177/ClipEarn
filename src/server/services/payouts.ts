import { Prisma, type PayoutStatus } from "@prisma/client";
import { decrypt, encrypt } from "@/server/crypto";
import { applyFee, D, formatUsd } from "@/server/domain/money";
import { db, withTxRetry } from "@/server/db";
import { AppError, Errors } from "@/server/errors";
import { getPaymentProvider } from "@/server/providers/payments";
import type { SessionUser } from "@/server/auth/session";
import { audit } from "./audit";
import { getBalance } from "./earnings";
import { flag } from "./fraud";
import { notify } from "./notifications";
import { getSettings } from "./settings";

export async function setPayoutMethod(userId: string, method: string, destination: string, ip: string | null) {
  const settings = await getSettings();
  if (!settings.payoutMethods.includes(method)) throw Errors.validation("That payout method isn't supported.");
  await db.$transaction(async (tx) => {
    await tx.user.update({ where: { id: userId }, data: { payoutMethod: method, payoutDestinationEncrypted: encrypt(destination.trim()) } });
    await audit({ actorId: userId, action: "PAYOUT_METHOD_CHANGED", targetType: "user", targetId: userId, newValue: { method }, ip }, tx);
  });
}

/** Masks a destination for display: "jo***@example.com", "****1234". */
export function maskDestination(enc: string | null): string | null {
  if (!enc) return null;
  const d = decrypt(enc);
  if (d.includes("@")) {
    const [u, host] = d.split("@");
    return `${u!.slice(0, 2)}***@${host}`;
  }
  return d.length <= 4 ? "****" : `****${d.slice(-4)}`;
}

/**
 * The clipper can only ask for "pay me what I'm owed" — the amount is always
 * computed server-side from the ledger (spec §40). A per-user advisory lock
 * serialises concurrent requests so the same balance can't be claimed twice.
 */
export async function requestPayout(user: SessionUser, ip: string | null) {
  if (user.status !== "ACTIVE") throw Errors.accountRestricted();
  const u = await db.user.findUniqueOrThrow({ where: { id: user.id }, select: { payoutMethod: true, payoutDestinationEncrypted: true } });
  if (!u.payoutMethod || !u.payoutDestinationEncrypted) throw Errors.validation("Add a payout method before requesting a payout.");

  const payout = await withTxRetry(() => db.$transaction(
    async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`payout:${user.id}`}))`;
      const open = await tx.payout.count({ where: { userId: user.id, status: { in: ["PENDING", "PROCESSING"] } } });
      if (open > 0) throw Errors.conflict("PAYOUT_IN_PROGRESS", "You already have a payout in progress.");
      const balance = await getBalance(user.id, tx); // same connection: no pool starvation under load
      if (balance.availableGross.lte(0)) throw Errors.validation("You don't have any available earnings to withdraw yet.");
      const split = applyFee(balance.availableGross, balance.feePercent);
      if (split.net.lt(balance.minimumPayoutUsd)) {
        throw Errors.validation(`The minimum payout is ${formatUsd(balance.minimumPayoutUsd)}. You have ${formatUsd(split.net)} available.`);
      }
      const p = await tx.payout.create({
        data: {
          userId: user.id,
          amount: split.net,
          grossAmount: split.gross,
          feeAmount: split.fee,
          feePercent: D(balance.feePercent),
          currency: "USD",
          method: u.payoutMethod!,
          status: "PENDING",
        },
      });
      await audit({ actorId: user.id, action: "PAYOUT_CREATED", targetType: "payout", targetId: p.id, newValue: { amount: p.amount, gross: p.grossAmount, fee: p.feeAmount, method: p.method }, ip }, tx);
      return p;
    },
    // READ COMMITTED on purpose: each statement after the advisory lock sees the
    // previous holder's committed payout (a Serializable snapshot would be taken
    // before the lock wait and miss it).
  ));

  const recent = await db.payout.count({ where: { userId: user.id, requestedAt: { gte: new Date(Date.now() - 86_400_000) } } });
  if (recent > 3) await flag({ type: "PAYOUT_ABUSE", severity: "MEDIUM", userId: user.id, description: `${recent} payout requests in 24h.` });
  return payout;
}

export async function listMyPayouts(userId: string) {
  return db.payout.findMany({ where: { userId }, orderBy: { requestedAt: "desc" }, take: 100 });
}

export async function listPayoutsForStaff(status: PayoutStatus | undefined, skip: number, take: number) {
  const where: Prisma.PayoutWhereInput = status ? { status } : {};
  const [items, total, pendingSum] = await Promise.all([
    db.payout.findMany({
      where,
      orderBy: { requestedAt: status === "PENDING" ? "asc" : "desc" },
      skip,
      take,
      include: { user: { select: { id: true, username: true, payoutDestinationEncrypted: true, status: true } }, processedBy: { select: { username: true } } },
    }),
    db.payout.count({ where }),
    db.payout.aggregate({ where: { status: { in: ["PENDING", "PROCESSING"] } }, _sum: { amount: true }, _count: { _all: true } }),
  ]);
  return {
    total,
    pendingTotal: D(pendingSum._sum.amount),
    pendingCount: pendingSum._count._all,
    items: items.map(({ user: { payoutDestinationEncrypted, ...user }, ...p }) => ({
      ...p,
      user,
      destination: payoutDestinationEncrypted ? decrypt(payoutDestinationEncrypted) : null,
    })),
  };
}

const ALLOWED: Record<PayoutStatus, PayoutStatus[]> = {
  PENDING: ["PROCESSING", "FAILED", "CANCELLED"],
  PROCESSING: ["PAID", "FAILED"],
  PAID: [],
  FAILED: [],
  CANCELLED: [],
};

/** Staff-only status transitions. FAILED / CANCELLED payouts release their gross back to the balance. */
export async function processPayout(
  actorId: string,
  id: string,
  input: { action: "PROCESSING" | "PAID" | "FAILED" | "CANCELLED"; transactionId?: string; failureReason?: string },
  ip: string | null,
) {
  const p = await db.payout.findUnique({ where: { id }, include: { user: { select: { payoutDestinationEncrypted: true } } } });
  if (!p) throw Errors.notFound("Payout");
  if (!ALLOWED[p.status].includes(input.action)) {
    throw Errors.validation(`Cannot move a ${p.status.toLowerCase()} payout to ${input.action.toLowerCase()}.`);
  }
  let transactionId = input.transactionId?.trim() || null;
  if (input.action === "PROCESSING") {
    const provider = getPaymentProvider(p.method);
    if (provider.automated && provider.send && p.user.payoutDestinationEncrypted) {
      transactionId = (await provider.send(p, decrypt(p.user.payoutDestinationEncrypted))).transactionId;
    }
  }
  if (input.action === "PAID" && !transactionId && !p.transactionId) throw Errors.validation("A transaction ID is required to mark a payout as paid.");
  if (input.action === "FAILED" && !input.failureReason?.trim()) throw Errors.validation("A failure reason is required.");

  try {
    return await db.$transaction(async (tx) => {
      const updated = await tx.payout.update({
        where: { id, status: p.status }, // optimistic concurrency
        data: {
          status: input.action,
          transactionId: transactionId ?? p.transactionId,
          processedById: actorId,
          ...(input.action === "PAID" || input.action === "FAILED" ? { processedAt: new Date() } : {}),
          ...(input.action === "FAILED" ? { failureReason: input.failureReason!.trim() } : {}),
        },
      });
      const action = input.action === "PAID" ? "PAYOUT_PAID" : input.action === "FAILED" || input.action === "CANCELLED" ? "PAYOUT_FAILED" : "PAYOUT_PROCESSING";
      await audit({ actorId, action, targetType: "payout", targetId: id, oldValue: { status: p.status }, newValue: { status: input.action, transactionId: updated.transactionId, failureReason: input.failureReason }, ip }, tx);
      if (input.action === "PAID") {
        await notify(p.userId, { type: "PAYOUT_PROCESSED", title: "Payout sent", message: `${formatUsd(p.amount)} was sent via ${p.method}. Reference: ${updated.transactionId}.`, link: "/clipper/earnings" }, tx);
      } else if (input.action === "FAILED" || input.action === "CANCELLED") {
        await notify(p.userId, { type: "PAYOUT_FAILED", title: "Payout not completed", message: `Your ${formatUsd(p.amount)} payout ${input.action === "FAILED" ? `failed: ${input.failureReason}` : "was cancelled"}. The amount is back in your available balance.`, link: "/clipper/earnings" }, tx);
      }
      return updated;
    });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2025") {
      throw new AppError(409, "STALE", "This payout was updated by someone else. Refresh and try again.");
    }
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      throw Errors.conflict("DUPLICATE_TRANSACTION", "That transaction ID is already recorded on another payout.");
    }
    throw e;
  }
}
