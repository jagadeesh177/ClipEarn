import { NextResponse, type NextRequest } from "next/server";
import { loadtestAllowed } from "@/server/loadtest/guard";
import { runHttp } from "@/server/loadtest/http";
import { resetLoadtestSchema } from "@/server/loadtest/migrate";
import { runScenario } from "@/server/loadtest/scenario";
import { seedLoadtest } from "@/server/loadtest/seed";
import { enableMockProvidersForLoadtest } from "@/server/providers/social";

export const maxDuration = 300;
export const dynamic = "force-dynamic";

/**
 * Load-test runner. Returns 404 unless LOADTEST_SECRET is configured, presented as a
 * Bearer token, AND the database is the dedicated clipearn_loadtest schema.
 * The live project has no LOADTEST_SECRET, so this is inert there.
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ phase: string }> }) {
  if (!loadtestAllowed(req.headers.get("authorization"))) return new NextResponse(null, { status: 404 });
  const phase = (await params).phase;
  const label = req.nextUrl.searchParams.get("label") ?? "run";
  const t0 = Date.now();
  try {
    let result: unknown;
    if (phase === "reset") result = await resetLoadtestSchema();
    else if (phase === "seed") result = await seedLoadtest();
    else if (phase === "scenario") {
      enableMockProvidersForLoadtest();
      result = await runScenario(label);
    } else if (phase === "http") {
      const concurrency = Number(req.nextUrl.searchParams.get("concurrency") ?? 50);
      result = await runHttp(label, req.nextUrl.origin, { concurrency, rounds: Number(req.nextUrl.searchParams.get("rounds") ?? 2) });
    } else return new NextResponse(null, { status: 404 });
    return NextResponse.json({ phase, ms: Date.now() - t0, result });
  } catch (e) {
    return NextResponse.json({ phase, ms: Date.now() - t0, error: (e as Error).message.slice(0, 2000) }, { status: 500 });
  }
}
