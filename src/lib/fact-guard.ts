import type { MasterProfile } from "./schemas";
import { normalizeSkill } from "./match";

export interface GeneratedResume {
  experience: Array<{ company: string; title: string; start: string; end: string | null; bullets: string[] }>;
  skills: string[];
  summary?: string;
}
export type Claim = { kind: "employer" | "title" | "date" | "skill" | "number"; value: string; where: string };

const NUM = /\b\d[\d,.]*\s?(?:%|k|K|M|x|\+)?/g;

export function extractClaims(g: GeneratedResume): Claim[] {
  const claims: Claim[] = [];
  g.experience.forEach((e, i) => {
    claims.push({ kind: "employer", value: e.company, where: `experience[${i}]` });
    claims.push({ kind: "title", value: e.title, where: `experience[${i}]` });
    claims.push({ kind: "date", value: e.start, where: `experience[${i}]` });
    if (e.end) claims.push({ kind: "date", value: e.end, where: `experience[${i}]` });
    e.bullets.forEach((b, j) => (b.match(NUM) ?? []).forEach((n) => claims.push({ kind: "number", value: n.trim(), where: `experience[${i}].bullets[${j}]` })));
  });
  g.skills.forEach((s, i) => claims.push({ kind: "skill", value: s, where: `skills[${i}]` }));
  return claims;
}

const norm = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();

/** Deterministic pass: returns claims that do NOT trace to the master profile.
 *  Unmatched claims then go to one fact_check model call; what stays unverified blocks export. */
export function findUnmatched(g: GeneratedResume, p: MasterProfile): Claim[] {
  const employers = new Set(p.experience.map((e) => norm(e.company)));
  const titles = new Set(p.experience.map((e) => norm(e.title)));
  const dates = new Set(p.experience.flatMap((e) => [norm(e.start), e.end ? norm(e.end) : ""]));
  const skills = new Set([...p.skills, ...p.projects.flatMap((x) => x.tech)].map(normalizeSkill));
  const profileText = norm(JSON.stringify(p));

  return extractClaims(g).filter((c) => {
    const v = norm(c.value);
    switch (c.kind) {
      case "employer": return !employers.has(v);
      case "title": return !titles.has(v);
      case "date": return !dates.has(v);
      case "skill": return !skills.has(normalizeSkill(c.value)) && !profileText.includes(v);
      case "number": return !profileText.includes(v);
    }
  });
}

export function exportBlocked(unmatched: Claim[], resolved: Set<string>): boolean {
  return unmatched.some((c) => !resolved.has(`${c.where}:${c.kind}:${c.value}`));
}
