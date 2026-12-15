import { z } from "zod";

export const MasterProfile = z.object({
  contact: z.object({
    name: z.string().max(200),
    email: z.string().max(200).optional(),
    phone: z.string().max(50).optional(),
    location: z.string().max(200).optional(),
    links: z.array(z.string().max(300)).max(10).default([]),
  }),
  summary: z.string().max(2000).default(""),
  experience: z.array(z.object({
    company: z.string(),
    title: z.string(),
    start: z.string(),
    end: z.string().nullable(),
    bullets: z.array(z.string().max(500)).max(20),
  })).max(30),
  education: z.array(z.object({
    school: z.string(), degree: z.string(), start: z.string().optional(), end: z.string().optional(),
  })).max(10),
  skills: z.array(z.string().max(80)).max(100),
  projects: z.array(z.object({ name: z.string(), description: z.string(), tech: z.array(z.string()).default([]) })).max(20).default([]),
  certifications: z.array(z.string()).max(20).default([]),
});
export type MasterProfile = z.infer<typeof MasterProfile>;

export const ParsedJob = z.object({
  title: z.string(),
  company: z.string().nullable(),
  seniority: z.enum(["intern", "junior", "mid", "senior", "lead", "manager", "unknown"]),
  location: z.string().nullable(),
  salary: z.string().nullable(),
  deadline: z.string().nullable(),
  how_to_apply: z.string().nullable(),
  required_skills: z.array(z.string()),
  preferred_skills: z.array(z.string()),
  responsibilities: z.array(z.string()),
  keywords: z.array(z.string()),
  red_flags: z.array(z.object({ kind: z.string(), note: z.string() })),
});
export type ParsedJob = z.infer<typeof ParsedJob>;

/** Storage guardrails from architecture section 3.2 */
export const LIMITS = { profileJsonBytes: 50_000, jobTextChars: 20_000, versionsPerJob: 10 } as const;
