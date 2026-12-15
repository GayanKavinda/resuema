import aliasFile from "../../config/skill-aliases.json";
import type { MasterProfile, ParsedJob } from "./schemas";

const ALIASES = aliasFile.aliases as Record<string, string>;

export function normalizeSkill(s: string): string {
  const k = s.toLowerCase().trim().replace(/\s+/g, " ");
  return ALIASES[k] ?? k;
}

export function coverage(needed: string[], have: Set<string>): { ratio: number; matched: string[]; missing: string[] } {
  const uniq = [...new Set(needed.map(normalizeSkill))];
  if (uniq.length === 0) return { ratio: 1, matched: [], missing: [] };
  const matched = uniq.filter((n) => have.has(n));
  return { ratio: matched.length / uniq.length, matched, missing: uniq.filter((n) => !have.has(n)) };
}

/** Skills the user has: explicit skills plus project tech. Free-text bullets are not trusted for coverage. */
export function profileSkillSet(p: MasterProfile): Set<string> {
  const all = [...p.skills, ...p.projects.flatMap((x) => x.tech)];
  return new Set(all.map(normalizeSkill));
}

export const WEIGHTS = { required: 0.5, preferred: 0.15, keywords: 0.2, seniority: 0.15 } as const;

export function keywordCoverage(keywords: string[], profile: MasterProfile): number {
  if (keywords.length === 0) return 1;
  const hay = JSON.stringify(profile).toLowerCase();
  const hits = keywords.filter((k) => hay.includes(normalizeSkill(k)) || hay.includes(k.toLowerCase())).length;
  return hits / keywords.length;
}

export interface MatchResult {
  score: number; // 0..100
  breakdown: Record<keyof typeof WEIGHTS, number>;
  matchedRequired: string[];
  gaps: string[];
}

/** seniorityFit (0..1) comes from the model's judgment; everything else is computed in code. */
export function computeMatch(profile: MasterProfile, job: ParsedJob, seniorityFit: number): MatchResult {
  const have = profileSkillSet(profile);
  const req = coverage(job.required_skills, have);
  const pref = coverage(job.preferred_skills, have);
  const kw = keywordCoverage(job.keywords, profile);
  const sf = Math.min(1, Math.max(0, seniorityFit));
  const raw = WEIGHTS.required * req.ratio + WEIGHTS.preferred * pref.ratio + WEIGHTS.keywords * kw + WEIGHTS.seniority * sf;
  return {
    score: Math.round(raw * 100),
    breakdown: { required: req.ratio, preferred: pref.ratio, keywords: kw, seniority: sf },
    matchedRequired: req.matched,
    gaps: [...req.missing, ...pref.missing],
  };
}
