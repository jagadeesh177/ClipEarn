import { NextResponse, type NextRequest } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { JOBS, type JobName } from "@/server/jobs/registry";
import { logger } from "@/server/logger";

export const maxDuration = 300;
export const dynamic = "force-dynamic";

/**
 * Scheduled jobs for serverless hosting (Vercel Cron). Vercel sends
 * `Authorization: Bearer $CRON_SECRET`; anything else gets 401.
 */
function authorized(req: NextRequest): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const got = Buffer.from(req.headers.get("authorization") ?? "");
  const want = Buffer.from(`Bearer ${secret}`);
  return got.length === want.length && timingSafeEqual(got, want);
}

export async function GET(req: NextRequest, { params }: { params: Promise<{ job: string }> }) {
  if (!authorized(req)) return NextResponse.json({ error: { code: "UNAUTHORIZED" } }, { status: 401 });
  const name = (await params).job;
  if (!(name in JOBS)) return NextResponse.json({ error: { code: "NOT_FOUND" } }, { status: 404 });
  const started = Date.now();
  try {
    const result = await JOBS[name as JobName].run();
    logger.info("cron job finished", { job: name, ms: Date.now() - started });
    return NextResponse.json({ job: name, ms: Date.now() - started, result });
  } catch (e) {
    logger.error("cron job failed", { job: name, error: e });
    return NextResponse.json({ error: { code: "JOB_FAILED" } }, { status: 500 });
  }
}
