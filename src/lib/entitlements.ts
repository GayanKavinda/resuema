/** Plans, limits and prices are data (arch principle 5). Every quota check uses getEntitlements. */
export interface PlanLimits {
  jobs_max: number | null; // null = unlimited
  tailorings_per_day: number;
  poster_scans_per_month: number;
  mock_interviews_per_month: number;
  concurrent_ai_tasks: number;
}

export const FREE_FALLBACK: PlanLimits = {
  jobs_max: 10, tailorings_per_day: 3, poster_scans_per_month: 5, mock_interviews_per_month: 2, concurrent_ai_tasks: 2,
};

export interface Override { key: keyof PlanLimits; value: number | null; expires_at?: string | null }

export function getEntitlements(planLimits: Partial<PlanLimits> | null, overrides: Override[] = [], now = new Date()): PlanLimits {
  const base: PlanLimits = { ...FREE_FALLBACK, ...(planLimits ?? {}) };
  for (const o of overrides) {
    if (o.expires_at && new Date(o.expires_at) < now) continue;
    (base as unknown as Record<string, number | null>)[o.key] = o.value;
  }
  // Fair use: never more than 2 concurrent AI tasks per user (arch 4.1)
  base.concurrent_ai_tasks = Math.min(base.concurrent_ai_tasks, 2);
  return base;
}

export function canUse(limit: number | null, used: number): boolean {
  return limit === null || used < limit;
}
