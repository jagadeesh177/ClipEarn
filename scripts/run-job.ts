/**
 * Run one scheduled job in-process, without Redis.
 *   npm run jobs:run -- sync-approved-video-views
 */
import { JOBS, type JobName } from "../src/server/jobs/registry";
import { db } from "../src/server/db";

async function main() {
  const name = process.argv[2] as JobName | undefined;
  if (!name || !(name in JOBS)) {
    console.log(`Usage: npm run jobs:run -- <job>\nJobs:\n  ${Object.keys(JOBS).join("\n  ")}`);
    process.exit(1);
  }
  const started = Date.now();
  const result = await JOBS[name].run();
  console.log(JSON.stringify({ job: name, ms: Date.now() - started, result }, null, 2));
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
