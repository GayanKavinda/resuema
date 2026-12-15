import { describe, expect, it } from "vitest";
import { z } from "zod";
import { callModel, NoLaneAvailable, type GatewayDeps } from "@/lib/ai/gateway";
import { LaneHealth } from "@/lib/ai/circuit-breaker";
import type { LaneConfig } from "../config/lanes";

const lane = (o: Partial<LaneConfig>): LaneConfig => ({ id: "l", provider: "groq", baseUrl: "", apiKeyEnv: "", model: "m", tier: "fast", dailyLimit: 10, mayTrainOnPrompts: false, enabled: true, ...o });
const memCache = () => { const m = new Map<string, string>(); return { get: async (k: string) => m.get(k) ?? null, set: async (k: string, v: string) => void m.set(k, v) }; };
const schema = z.object({ email: z.string() });
const ok = (content: unknown) => ({ status: 200, json: { choices: [{ message: { content: JSON.stringify(content) } }] } });

function deps(over: Partial<GatewayDeps>): GatewayDeps & { sent: string[] } {
  const sent: string[] = [];
  return { cache: memCache(), health: new LaneHealth(), log: () => {}, lanes: [lane({ id: "a" })], env: {}, sent,
    transport: async (_l, body: any) => { sent.push(JSON.stringify(body)); return ok({ email: "[[EMAIL_1]]" }); }, ...over };
}
const input = { task: "parse_resume", promptVersion: "v1", system: "s", untrusted: "reach me at me@x.com", schema, containsPersonalData: true };

describe("ai gateway", () => {
  it("shields PII before the call, restores after, and caches", async () => {
    const d = deps({});
    const out = await callModel(input, d);
    expect(d.sent[0]).not.toContain("me@x.com");
    expect(out.email).toBe("me@x.com");
    await callModel(input, d);
    expect(d.sent.length).toBe(1);
  });
  it("never sends personal data to lanes that may train", async () => {
    const d = deps({ lanes: [lane({ mayTrainOnPrompts: true })] });
    await expect(callModel(input, d)).rejects.toBeInstanceOf(NoLaneAvailable);
  });
  it("falls through on 429 and on invalid output", async () => {
    let n = 0;
    const d = deps({ lanes: [lane({ id: "a" }), lane({ id: "b" }), lane({ id: "c" })],
      transport: async () => (++n === 1 ? { status: 429, json: null } : n === 2 ? ok({ wrong: 1 }) : ok({ email: "x" })) });
    expect((await callModel(input, d)).email).toBe("x");
  });
  it("never downgrades a high-tier task to a fast lane", async () => {
    const d = deps({ lanes: [lane({ tier: "fast" })] });
    await expect(callModel({ ...input, task: "tailor_resume" }, d)).rejects.toBeInstanceOf(NoLaneAvailable);
  });
  it("rests a lane after repeated rate limits", async () => {
    const h = new LaneHealth(2, 1000);
    h.recordRateLimit("a"); h.recordRateLimit("a");
    expect(h.isResting("a")).toBe(true);
  });
  it("paid lane stays off unless configured", async () => {
    const paid = lane({ id: "p", provider: "paid", enabled: false, tier: "high" });
    await expect(callModel({ ...input, task: "tailor_resume" }, deps({ lanes: [paid] }))).rejects.toBeInstanceOf(NoLaneAvailable);
    const d = deps({ lanes: [paid], env: { PAID_LANE_ENABLED: "true" } });
    expect((await callModel({ ...input, task: "tailor_resume" }, d)).email).toBe("me@x.com");
  });
});
