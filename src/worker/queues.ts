import { Queue, type JobsOptions } from "bullmq";
import IORedis from "ioredis";

export const JOB_NAMES = [
  "parse_resume", "extract_poster", "analyze_job", "compute_match", "generate_documents",
  "generate_followup", "generate_interview", "score_answer",
  "send_reminders", "send_digest", "nightly_backup", "cleanup", "purge_deleted",
] as const;
export type JobName = (typeof JOB_NAMES)[number];

/** Concurrency limits: CPU is the constraint on the VM (arch 2.3). OCR runs one at a time. */
export const CONCURRENCY: Record<JobName, number> = {
  parse_resume: 2, extract_poster: 1, analyze_job: 2, compute_match: 2, generate_documents: 2,
  generate_followup: 1, generate_interview: 1, score_answer: 2,
  send_reminders: 1, send_digest: 1, nightly_backup: 1, cleanup: 1, purge_deleted: 1,
};

/** Exponential backoff so free-tier rate limits cause delays, never lost work. */
export const DEFAULT_JOB_OPTS: JobsOptions = {
  attempts: 8,
  backoff: { type: "exponential", delay: 15_000 },
  removeOnComplete: { age: 3600 },
  removeOnFail: { age: 7 * 24 * 3600 },
};

export const CRON: Partial<Record<JobName, string>> = {
  send_reminders: "0 * * * *", send_digest: "0 8 * * 1", nightly_backup: "30 2 * * *", cleanup: "0 3 * * *", purge_deleted: "30 3 * * *",
};

// Queue Redis must never evict (maxmemory-policy noeviction). See infra/redis-queue.conf.
export const queueConnection = () => new IORedis(process.env.REDIS_QUEUE_URL ?? "redis://localhost:6379", { maxRetriesPerRequest: null });
export const makeQueue = (name: JobName) => new Queue(name, { connection: queueConnection(), defaultJobOptions: DEFAULT_JOB_OPTS });
