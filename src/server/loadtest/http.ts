/**
 * HTTP load test: every seeded user browses their portal with a real session cookie,
 * against this same deployment. Records latency per route and non-2xx responses.
 */
import { performance } from "node:perf_hooks";
import { randomBytes } from "node:crypto";
import { sha256 } from "@/server/crypto";
import { db } from "@/server/db";
import { assertLoadtestDb, pool } from "./common";

export async function runHttp(label: string, base: string, opts: { concurrency?: number; rounds?: number } = {}) {
  assertLoadtestDb();
  const concurrency = opts.concurrency ?? 50;
  const rounds = opts.rounds ?? 2;

  // Fresh sessions for every non-banned seeded user.
  const users = await db.user.findMany({ where: { isDevData: true, status: { not: "BANNED" } }, select: { id: true, role: true } });
  await db.session.deleteMany({ where: { userId: { in: users.map((u) => u.id) } } });
  const sessions = users.map((u) => ({ ...u, token: randomBytes(32).toString("base64url") }));
  await db.session.createMany({ data: sessions.map((s) => ({ userId: s.id, tokenHash: sha256(s.token), expiresAt: new Date(Date.now() + 86_400_000) })) });
  const campaigns = (await db.campaign.findMany({ select: { id: true }, orderBy: { name: "asc" } })).map((c) => c.id);

  const clipperRoutes = (i: number) => [
    "/clipper/dashboard",
    "/clipper/campaigns",
    `/clipper/campaigns/${campaigns[i % campaigns.length]}`,
    "/clipper/my-campaigns",
    "/clipper/earnings",
    "/clipper/leaderboard",
    "/clipper/profile",
    "/clipper/notifications",
    "/api/notifications?limit=8",
    "/api/campaigns",
    "/api/earnings",
    "/api/leaderboard?metric=views&period=30",
  ];
  const staffRoutes = (i: number, admin: boolean) => [
    "/manager/dashboard",
    "/manager/campaigns",
    `/manager/campaigns/${campaigns[i % campaigns.length]}`,
    "/manager/submissions",
    "/manager/submissions?status=APPROVED",
    "/manager/clippers",
    "/manager/payouts",
    "/manager/fraud",
    "/manager/earnings",
    "/manager/leaderboards",
    "/api/manager/submissions?status=PENDING",
    "/api/notifications?limit=8",
    ...(admin ? ["/admin/users", "/manager/audit-logs"] : []),
  ];

  const work: { token: string; path: string; ip: string }[] = [];
  for (let round = 0; round < rounds; round++) {
    sessions.forEach((s, i) => {
      const routes = s.role === "CLIPPER" ? clipperRoutes(i + round) : staffRoutes(i + round, s.role === "ADMIN");
      for (const path of routes) work.push({ token: s.token, path, ip: `10.0.${Math.floor(i / 250)}.${i % 250}` });
    });
  }
  for (let i = work.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [work[i], work[j]] = [work[j]!, work[i]!];
  }

  const byRoute = new Map<string, number[]>();
  const errors: Record<string, Record<string, number>> = {};
  const t0 = performance.now();
  await pool(work, concurrency, async ({ token, path, ip }) => {
    const key = path.replace(/\/c[a-z0-9]{20,}/, "/[id]");
    const start = performance.now();
    let status = 0;
    try {
      const res = await fetch(base + path, {
        headers: { cookie: `ce_session=${token}`, "x-forwarded-for": ip },
        redirect: "manual",
        signal: AbortSignal.timeout(60_000),
      });
      status = res.status;
      await res.arrayBuffer();
    } catch {
      status = -1;
    }
    const ms = performance.now() - start;
    byRoute.set(key, [...(byRoute.get(key) ?? []), ms]);
    if (status < 200 || status >= 300) {
      errors[key] ??= {};
      errors[key]![String(status)] = (errors[key]![String(status)] ?? 0) + 1;
    }
  });
  const totalMs = performance.now() - t0;

  const pct = (a: number[], p: number) => a[Math.min(a.length - 1, Math.floor((p / 100) * a.length))]!;
  const routes = [...byRoute.entries()]
    .map(([route, v]) => {
      const a = [...v].sort((x, y) => x - y);
      return { route, n: a.length, p50: Math.round(pct(a, 50)), p95: Math.round(pct(a, 95)), max: Math.round(a[a.length - 1]!) };
    })
    .sort((a, b) => b.p95 - a.p95);
  const all = [...byRoute.values()].flat().sort((x, y) => x - y);
  const errCount = Object.values(errors).reduce((n, m) => n + Object.values(m).reduce((x, y) => x + y, 0), 0);
  return {
    label,
    requests: all.length,
    concurrency,
    seconds: Math.round(totalMs / 1000),
    rps: Math.round((all.length / totalMs) * 10_000) / 10,
    p50: Math.round(pct(all, 50)),
    p95: Math.round(pct(all, 95)),
    errorRate: Math.round((errCount / all.length) * 1000) / 10,
    errors,
    routes,
  };
}
