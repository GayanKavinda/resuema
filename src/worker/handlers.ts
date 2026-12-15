import type { JobName } from "./queues";

type Handler = (data: any) => Promise<void>;
const todo = (name: string): Handler => async () => { throw new Error(`handler_not_implemented:${name}`); };

/** Phase 1 fills in: parse_resume, analyze_job, compute_match. Later phases fill the rest. */
export const handlers: Record<JobName, Handler> = {
  parse_resume: todo("parse_resume"),
  extract_poster: todo("extract_poster"),
  analyze_job: todo("analyze_job"),
  compute_match: todo("compute_match"),
  generate_documents: todo("generate_documents"),
  generate_followup: todo("generate_followup"),
  generate_interview: todo("generate_interview"),
  score_answer: todo("score_answer"),
  send_reminders: todo("send_reminders"),
  send_digest: todo("send_digest"),
  nightly_backup: async () => { /* runs infra/scripts via the backup container; see scripts/backup.sh */ },
  cleanup: todo("cleanup"),
  purge_deleted: todo("purge_deleted"),
};
