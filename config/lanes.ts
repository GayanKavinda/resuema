/** Model IDs live here and only here (arch 2.2). Verify IDs and free limits against provider docs before use. */
export type Tier = "fast" | "mid" | "high" | "vision";

export interface LaneConfig {
  id: string;
  provider: "groq" | "gemini" | "cerebras" | "openrouter" | "paid";
  baseUrl: string;
  apiKeyEnv: string;
  model: string;
  tier: Tier;
  dailyLimit: number; // known free-tier calls per day
  mayTrainOnPrompts: boolean; // lane label: resume text only goes to lanes where this is false
  enabled: boolean;
}

export const LANES: LaneConfig[] = [
  { id: "groq-fast", provider: "groq", baseUrl: "https://api.groq.com/openai/v1", apiKeyEnv: "GROQ_API_KEY", model: "TODO_SET_MODEL", tier: "fast", dailyLimit: 1000, mayTrainOnPrompts: false, enabled: true },
  { id: "cerebras-high", provider: "cerebras", baseUrl: "https://api.cerebras.ai/v1", apiKeyEnv: "CEREBRAS_API_KEY", model: "TODO_SET_MODEL", tier: "high", dailyLimit: 1000, mayTrainOnPrompts: false, enabled: true },
  { id: "gemini-vision", provider: "gemini", baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai", apiKeyEnv: "GEMINI_API_KEY", model: "TODO_SET_MODEL", tier: "vision", dailyLimit: 250, mayTrainOnPrompts: true, enabled: true },
  { id: "openrouter-vision", provider: "openrouter", baseUrl: "https://openrouter.ai/api/v1", apiKeyEnv: "OPENROUTER_API_KEY", model: "TODO_SET_MODEL", tier: "vision", dailyLimit: 50, mayTrainOnPrompts: true, enabled: true },
  // Built but off (arch 4.1). Flip with PAID_LANE_ENABLED=true.
  { id: "paid-high", provider: "paid", baseUrl: "https://api.openai.com/v1", apiKeyEnv: "PAID_API_KEY", model: "TODO_SET_MODEL", tier: "high", dailyLimit: 100000, mayTrainOnPrompts: false, enabled: false },
];

export const TASK_TIER: Record<string, Tier> = {
  parse_resume: "fast", analyze_job: "fast", fit_judgment: "fast", fact_check: "fast",
  extract_poster: "vision",
  tailor_resume: "high", cover_letter: "high", score_answer: "high",
  followup_draft: "mid", interview_questions: "mid",
};
// Tiers a task may fall back to. Quality-critical (high) never falls down: it waits instead.
export const FALLBACK: Record<Tier, Tier[]> = { fast: ["fast", "mid", "high"], mid: ["mid", "high"], high: ["high"], vision: ["vision"] };
