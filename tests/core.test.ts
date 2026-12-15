import { describe, expect, it } from "vitest";
import { restore, shield } from "@/lib/pii-shield";
import { computeMatch, normalizeSkill } from "@/lib/match";
import { canUse, getEntitlements } from "@/lib/entitlements";
import { exportBlocked, findUnmatched } from "@/lib/fact-guard";
import { isPrivateIp, assertPublicUrl } from "@/lib/url-guard";
import type { MasterProfile, ParsedJob } from "@/lib/schemas";

const profile: MasterProfile = {
  contact: { name: "Gayan G", links: [] }, summary: "",
  experience: [{ company: "ICTA", title: "Junior Developer", start: "2024-01", end: "2025-01", bullets: ["Built 3 internal tools"] }],
  education: [], skills: ["Laravel", "ReactJS", "Postgres"], projects: [], certifications: [],
};
const job: ParsedJob = {
  title: "Full Stack Dev", company: "X", seniority: "junior", location: null, salary: null, deadline: null, how_to_apply: null,
  required_skills: ["react", "laravel", "docker"], preferred_skills: ["postgresql"], responsibilities: [], keywords: ["laravel"], red_flags: [],
};

describe("pii shield", () => {
  it("replaces and restores", () => {
    const src = "Mail gayan@x.com or +94 77 123 4567, see https://github.com/g, @gayan_g. Name: Gayan Gamlath";
    const { text, map } = shield(src, "Gayan Gamlath");
    expect(text).not.toMatch(/gayan@x\.com|123 4567|github|gayan_g|Gamlath/);
    expect(restore(text, map)).toBe(src);
  });
  it("reuses a placeholder for repeated values", () => {
    const { text } = shield("a@b.co and a@b.co");
    expect(text).toBe("[[EMAIL_1]] and [[EMAIL_1]]");
  });
});

describe("match score", () => {
  it("normalizes aliases", () => expect(normalizeSkill("ReactJS")).toBe("react"));
  it("computes the weighted formula", () => {
    const r = computeMatch(profile, job, 1);
    // required 2/3, preferred 1/1, keywords 1/1, seniority 1
    expect(r.score).toBe(Math.round((0.5 * (2 / 3) + 0.15 + 0.2 + 0.15) * 100));
    expect(r.gaps).toContain("docker");
  });
});

describe("entitlements", () => {
  it("applies overrides, ignores expired ones, caps concurrency at 2", () => {
    const e = getEntitlements({ tailorings_per_day: 3 }, [
      { key: "tailorings_per_day", value: 10 },
      { key: "jobs_max", value: 99, expires_at: "2000-01-01" },
      { key: "concurrent_ai_tasks", value: 9 },
    ]);
    expect(e.tailorings_per_day).toBe(10);
    expect(e.jobs_max).toBe(10);
    expect(e.concurrent_ai_tasks).toBe(2);
    expect(canUse(null, 1e6)).toBe(true);
    expect(canUse(3, 3)).toBe(false);
  });
});

describe("fact guard", () => {
  it("catches seeded fabrications and blocks export until resolved", () => {
    const gen = {
      experience: [{ company: "Google", title: "Junior Developer", start: "2024-01", end: "2025-01", bullets: ["Cut latency by 90%"] }],
      skills: ["Laravel", "Kubernetes"],
    };
    const un = findUnmatched(gen, profile);
    const kinds = un.map((c) => `${c.kind}:${c.value}`);
    expect(kinds).toContain("employer:Google");
    expect(kinds).toContain("skill:Kubernetes");
    expect(kinds.some((k) => k.startsWith("number:90"))).toBe(true);
    expect(exportBlocked(un, new Set())).toBe(true);
    expect(exportBlocked(un, new Set(un.map((c) => `${c.where}:${c.kind}:${c.value}`)))).toBe(false);
  });
  it("passes a faithful resume", () => {
    expect(findUnmatched({ experience: profile.experience, skills: ["Laravel"] }, profile)).toEqual([]);
  });
});

describe("ssrf guard", () => {
  it.each(["127.0.0.1", "10.1.2.3", "192.168.0.1", "172.16.5.5", "169.254.169.254", "::1", "fd00::1", "::ffff:10.0.0.1"])("blocks %s", (ip) =>
    expect(isPrivateIp(ip)).toBe(true));
  it("allows public ips", () => expect(isPrivateIp("8.8.8.8")).toBe(false));
  it.each(["http://127.0.0.1/", "http://169.254.169.254/latest", "file:///etc/passwd", "http://user:pw@8.8.8.8/", "http://8.8.8.8:22/"])("rejects %s", async (u) =>
    expect(assertPublicUrl(u)).rejects.toThrow());
});
