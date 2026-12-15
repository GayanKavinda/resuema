/** PII shield (arch 4.3). Map lives only in memory for the duration of one job. */
export type PiiMap = Map<string, string>;

const PATTERNS: Array<[string, RegExp]> = [
  ["EMAIL", /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi],
  ["URL", /\b(?:https?:\/\/|www\.)[^\s<>"')]+/gi],
  ["PHONE", /(?<![\w])\+?\d[\d\s().-]{7,}\d(?![\w])/g],
  ["HANDLE", /(?<![\w@])@[A-Za-z0-9_]{2,30}\b/g],
  ["ADDRESS", /\b\d{1,5}\s+[A-Za-z0-9.'\- ]{2,40}\s(?:Street|St|Road|Rd|Avenue|Ave|Lane|Ln|Drive|Dr|Boulevard|Blvd|Mawatha)\b\.?/gi],
];

export function shield(text: string, displayName?: string): { text: string; map: PiiMap } {
  const map: PiiMap = new Map();
  const counters: Record<string, number> = {};
  const seen = new Map<string, string>();

  const placeholder = (kind: string, value: string) => {
    const key = `${kind}:${value}`;
    const existing = seen.get(key);
    if (existing) return existing;
    counters[kind] = (counters[kind] ?? 0) + 1;
    const ph = `[[${kind}_${counters[kind]}]]`;
    seen.set(key, ph);
    map.set(ph, value);
    return ph;
  };

  let out = text;
  for (const [kind, re] of PATTERNS) out = out.replace(re, (m) => placeholder(kind, m));

  if (displayName && displayName.trim().length > 1) {
    const escaped = displayName.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    out = out.replace(new RegExp(escaped, "gi"), (m) => placeholder("NAME", m));
  }
  return { text: out, map };
}

export function restore(text: string, map: PiiMap): string {
  let out = text;
  for (const [ph, value] of map) out = out.split(ph).join(value);
  return out;
}
