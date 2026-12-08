/**
 * ClipEarn background worker (BullMQ + Redis).
 *
 *   npm run worker
 *
 * Queues:
 *   maintenance  — repeatable scheduled jobs from src/server/jobs/registry.ts
 *   view-sync    — one job per approved submission ("process-earnings"), retried with
 *                  exponential backoff; the previous view count is kept on failure.
 */
import { Queue, Worker, type Job } from "bullmq";
import { Redis } from "ioredis";
import { JOBS, syncIntervalHours, type JobName } from "../src/server/jobs/registry";
import { logger } from "../src/server/logger";
import { dueSubmissionIds, syncSubmission } from "../src/server/services/view-sync";

const url = process.env.REDIS_URL;
if (!url) {
  console.error("REDIS_URL is required to run the worker. For a one-off run without Redis use: npm run jobs:run -- <job>");
  process.exit(1);
}
const connection = new Redis(url, { maxRetriesPerRequest: null });

const maintenance = new Queue("maintenance", { connection });
const viewSync = new Queue("view-sync", { connection });

async function schedule() {
  for (const [name, def] of Object.entries(JOBS)) {
    await maintenance.upsertJobScheduler(name, { every: def.every() }, { name, opts: { removeOnComplete: 100, removeOnFail: 500 } });
  }
  logger.info("job schedulers registered", { jobs: Object.keys(JOBS), viewSyncHours: syncIntervalHours() });
}

new Worker(
  "maintenance",
  async (job: Job) => {
    const name = job.name as JobName;
    if (name === "sync-approved-video-views") {
      // Fan out: one queued job per due submission, deduplicated by jobId.
      const ids = await dueSubmissionIds(syncIntervalHours());
      const bucket = Math.floor(Date.now() / (syncIntervalHours() * 3_600_000));
      await viewSync.addBulk(
        ids.map((id) => ({
          name: "process-earnings",
          data: { submissionId: id },
          opts: {
            jobId: `${id}:${bucket}`,
            attempts: 5,
            backoff: { type: "exponential", delay: 60_000 },
            removeOnComplete: 1000,
            removeOnFail: 5000,
          },
        })),
      );
      return { enqueued: ids.length };
    }
    const def = JOBS[name];
    if (!def) throw new Error(`Unknown job ${name}`);
    return def.run();
  },
  { connection, concurrency: 1 },
).on("failed", (job, err) => logger.error("maintenance job failed", { job: job?.name, error: err }));

new Worker(
  "view-sync",
  async (job: Job<{ submissionId: string }>) => syncSubmission(job.data.submissionId),
  {
    connection,
    concurrency: 8,
    // Stay well inside platform API quotas.
    limiter: { max: 20, duration: 1_000 },
  },
).on("failed", (job, err) =>
  logger.warn("view sync attempt failed", { submissionId: job?.data.submissionId, attempt: job?.attemptsMade, error: err }),
);

schedule().catch((e) => {
  logger.error("failed to register schedulers", { error: e });
  process.exit(1);
});

for (const sig of ["SIGINT", "SIGTERM"] as const) {
  process.on(sig, async () => {
    logger.info("worker shutting down");
    await Promise.allSettled([maintenance.close(), viewSync.close()]);
    process.exit(0);
  });
}
