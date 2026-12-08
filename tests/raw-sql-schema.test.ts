import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Raw SQL resolves table names through search_path, not Prisma's `?schema=`.
 * When ClipEarn shares a database with other apps (e.g. schema=clipearn_v2),
 * an unqualified `FROM campaigns` would silently read/write the wrong tables.
 * Every raw query must use tbl("…").
 */
const TABLES = ["users", "campaigns", "campaign_memberships", "submissions", "earnings_ledger", "social_accounts", "payouts", "view_snapshots", "notifications", "audit_logs", "fraud_flags"];
const pattern = new RegExp(`\\b(FROM|JOIN|UPDATE|INTO)\\s+(${TABLES.join("|")})\\b`);

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : p.endsWith(".ts") ? [p] : [];
  });
}

describe("raw SQL is schema-qualified", () => {
  it("has no unqualified table references in src/server", () => {
    const offenders = files(join(__dirname, "..", "src", "server")).flatMap((f) =>
      readFileSync(f, "utf8")
        .split("\n")
        .map((line, i) => ({ f, i: i + 1, line }))
        .filter((x) => pattern.test(x.line)),
    );
    expect(offenders.map((o) => `${o.f}:${o.i}: ${o.line.trim()}`)).toEqual([]);
  });
});
