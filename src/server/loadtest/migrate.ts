import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { db } from "@/server/db";
import { assertLoadtestDb, LOADTEST_SCHEMA } from "./guard";

/** Splits a migration file into statements, keeping $$-quoted function bodies intact. */
function statements(sql: string): string[] {
  const out: string[] = [];
  let buf = "";
  let inDollar = false;
  for (const line of sql.split("\n")) {
    if (line.trim().startsWith("--") && !inDollar) continue;
    buf += line + "\n";
    const dollars = (line.match(/\$\$/g) ?? []).length;
    if (dollars % 2 === 1) inDollar = !inDollar;
    if (!inDollar && line.trim().endsWith(";")) {
      if (buf.trim()) out.push(buf.trim());
      buf = "";
    }
  }
  if (buf.trim()) out.push(buf.trim());
  return out;
}

/** Drops and recreates ONLY the clipearn_loadtest schema, then applies every migration in order. */
export async function resetLoadtestSchema() {
  assertLoadtestDb();
  const dir = join(process.cwd(), "prisma", "migrations");
  const files = readdirSync(dir, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort();
  await db.$executeRawUnsafe(`DROP SCHEMA IF EXISTS "${LOADTEST_SCHEMA}" CASCADE`);
  await db.$executeRawUnsafe(`CREATE SCHEMA "${LOADTEST_SCHEMA}"`);
  let count = 0;
  await db.$transaction(
    async (tx) => {
      await tx.$executeRawUnsafe(`SET LOCAL search_path TO "${LOADTEST_SCHEMA}"`);
      for (const f of files) {
        for (const stmt of statements(readFileSync(join(dir, f, "migration.sql"), "utf8"))) {
          await tx.$executeRawUnsafe(stmt);
          count++;
        }
      }
    },
    { timeout: 120_000 },
  );
  return { migrations: files.length, statements: count };
}
