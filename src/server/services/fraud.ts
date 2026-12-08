import type { FraudFlagType, FraudSeverity } from "@prisma/client";
import { db, type DbOrTx } from "@/server/db";
import { audit } from "./audit";

/**
 * Fraud flags are signals for human review — they never ban anyone automatically (spec §44).
 * Flags are de-duplicated: an OPEN flag of the same type on the same subject is not re-created.
 */
export async function flag(
  input: { type: FraudFlagType; severity: FraudSeverity; description: string; userId?: string | null; submissionId?: string | null },
  client: DbOrTx = db,
) {
  const existing = await client.fraudFlag.findFirst({
    where: {
      type: input.type,
      status: "OPEN",
      userId: input.userId ?? null,
      submissionId: input.submissionId ?? null,
    },
    select: { id: true },
  });
  if (existing) return existing;
  return client.fraudFlag.create({
    data: {
      type: input.type,
      severity: input.severity,
      description: input.description.slice(0, 1000),
      userId: input.userId ?? null,
      submissionId: input.submissionId ?? null,
    },
    select: { id: true },
  });
}

export async function resolveFlag(
  actorId: string,
  id: string,
  outcome: "RESOLVED" | "DISMISSED",
  resolution: string,
  ip: string | null,
) {
  await db.$transaction(async (tx) => {
    const f = await tx.fraudFlag.update({
      where: { id },
      data: { status: outcome, resolution, resolvedAt: new Date(), resolvedById: actorId },
    });
    await audit(
      { actorId, action: "FRAUD_FLAG_RESOLVED", targetType: "fraud_flag", targetId: id, newValue: { outcome, resolution, type: f.type }, ip },
      tx,
    );
  });
}

export async function listFlags(status: "OPEN" | "RESOLVED" | "DISMISSED", skip: number, take: number) {
  const [items, total] = await Promise.all([
    db.fraudFlag.findMany({
      where: { status },
      orderBy: [{ createdAt: "desc" }],
      skip,
      take,
      include: {
        user: { select: { id: true, username: true } },
        submission: { select: { id: true, postUrl: true, campaign: { select: { name: true } } } },
        resolvedBy: { select: { username: true } },
      },
    }),
    db.fraudFlag.count({ where: { status } }),
  ]);
  return { items, total };
}
