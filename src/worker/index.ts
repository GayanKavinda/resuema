import { Worker } from "bullmq";
import { CONCURRENCY, CRON, JOB_NAMES, makeQueue, queueConnection, type JobName } from "./queues";
import { handlers } from "./handlers";

/**
 * Tasks table is the source of truth for user-visible status. If Redis is lost, re-enqueue from tasks (arch 8).
 * Handlers must update tasks.status/progress and never log resume or prompt text.
 */
for (const name of JOB_NAMES) {
  new Worker(name, async (job) => handlers[name](job.data), { connection: queueConnection(), concurrency: CONCURRENCY[name] })
    .on("failed", (job, err) => console.error(JSON.stringify({ job: name, id: job?.id, error: err.message })));
}

for (const [name, pattern] of Object.entries(CRON) as [JobName, string][]) {
  void makeQueue(name).upsertJobScheduler(`cron:${name}`, { pattern });
}
console.log("worker started");
