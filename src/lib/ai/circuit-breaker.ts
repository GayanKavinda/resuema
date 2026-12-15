/** Per-lane breaker plus daily call counter with an alert threshold at 80% (arch 4.1). */
export class LaneHealth {
  private failures = new Map<string, number>();
  private restingUntil = new Map<string, number>();
  private daily = new Map<string, { day: string; n: number }>();
  constructor(private threshold = 3, private restMs = 5 * 60_000, private now: () => number = Date.now) {}

  private day() { return new Date(this.now()).toISOString().slice(0, 10); }

  isResting(id: string) { return (this.restingUntil.get(id) ?? 0) > this.now(); }
  recordRateLimit(id: string) {
    const n = (this.failures.get(id) ?? 0) + 1;
    this.failures.set(id, n);
    if (n >= this.threshold) { this.restingUntil.set(id, this.now() + this.restMs); this.failures.set(id, 0); }
  }
  recordSuccess(id: string) { this.failures.set(id, 0); }

  count(id: string) {
    const d = this.day();
    const cur = this.daily.get(id);
    this.daily.set(id, cur && cur.day === d ? { day: d, n: cur.n + 1 } : { day: d, n: 1 });
  }
  used(id: string) { const c = this.daily.get(id); return c && c.day === this.day() ? c.n : 0; }
  exhausted(id: string, limit: number) { return this.used(id) >= limit; }
  nearLimit(id: string, limit: number) { return this.used(id) >= limit * 0.8; }
}
