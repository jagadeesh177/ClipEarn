import { timingSafeEqual } from "node:crypto";
import { DB_SCHEMA } from "@/server/db";

export const LOADTEST_SCHEMA = "clipearn_loadtest";

/**
 * The load-test harness is inert unless ALL of these hold:
 *  - LOADTEST_SECRET is configured (never set on the live project), and the caller presents it;
 *  - DATABASE_URL points at the dedicated clipearn_loadtest schema.
 * So it can never run against live data.
 */
export function loadtestAllowed(authHeader: string | null): boolean {
  const secret = process.env.LOADTEST_SECRET;
  if (!secret || secret.length < 32) return false;
  if (DB_SCHEMA !== LOADTEST_SCHEMA) return false;
  const got = Buffer.from(authHeader ?? "");
  const want = Buffer.from(`Bearer ${secret}`);
  return got.length === want.length && timingSafeEqual(got, want);
}

export function assertLoadtestDb() {
  if (DB_SCHEMA !== LOADTEST_SCHEMA) throw new Error(`Refusing to run: schema is "${DB_SCHEMA}", expected "${LOADTEST_SCHEMA}".`);
}
