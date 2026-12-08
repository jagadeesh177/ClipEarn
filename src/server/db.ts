import { Prisma, PrismaClient } from "@prisma/client";

/**
 * Postgres schema from DATABASE_URL (`?schema=…`, default "public").
 * Prisma qualifies its own queries with it, but raw SQL resolves table names via
 * search_path — so every raw query MUST use tbl() to hit the right schema.
 */
export const DB_SCHEMA = (() => {
  try {
    const s = new URL(process.env.DATABASE_URL ?? "").searchParams.get("schema") || "public";
    return /^[A-Za-z_][A-Za-z0-9_]*$/.test(s) ? s : "public";
  } catch {
    return "public";
  }
})();

/** Schema-qualified, quoted table identifier for raw SQL, e.g. tbl("campaigns"). */
export const tbl = (name: "users" | "campaigns" | "campaign_memberships" | "submissions" | "earnings_ledger" | "social_accounts") =>
  Prisma.raw(`"${DB_SCHEMA}"."${name}"`);

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const db =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
    // Serverless Postgres (Neon) can take several seconds to wake from idle; Prisma's
    // default 5 s interactive-transaction limit would roll back otherwise-valid writes.
    transactionOptions: { maxWait: 15_000, timeout: 30_000 },
  });

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = db;

/** True for transient Postgres conflicts that are safe to retry (deadlock, serialization failure). */
export function isTransientTxError(e: unknown): boolean {
  if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2034") return true;
  const msg = (e as Error)?.message ?? "";
  return /40P01|40001|deadlock detected|could not serialize access/.test(msg);
}

/**
 * Re-runs a whole transaction when Postgres aborts it for a deadlock or serialization
 * conflict. Each attempt is a fresh transaction, so no partial work is ever kept.
 * Business errors (validation, conflicts) are never retried.
 */
export async function withTxRetry<T>(fn: () => Promise<T>, attempts = 4): Promise<T> {
  for (let i = 1; ; i++) {
    try {
      return await fn();
    } catch (e) {
      if (i >= attempts || !isTransientTxError(e)) throw e;
      await new Promise((r) => setTimeout(r, 25 * 2 ** i + Math.random() * 50));
    }
  }
}

export type Tx = Parameters<Parameters<PrismaClient["$transaction"]>[0]>[0];
export type DbOrTx = PrismaClient | Tx;
