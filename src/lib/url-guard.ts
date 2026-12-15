import { lookup } from "node:dns/promises";
import net from "node:net";

/** SSRF guard for the job link fetcher (arch 6.4): public http(s) only, no private ranges, limited redirects. */
export function isPrivateIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split(".").map(Number) as [number, number];
    return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
  }
  if (net.isIPv6(ip)) {
    const l = ip.toLowerCase();
    if (l === "::1" || l === "::") return true;
    if (l.startsWith("fc") || l.startsWith("fd") || l.startsWith("fe80")) return true;
    const mapped = l.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    return mapped ? isPrivateIp(mapped[1]!) : false;
  }
  return true;
}

export async function assertPublicUrl(raw: string): Promise<URL> {
  let url: URL;
  try { url = new URL(raw); } catch { throw new Error("invalid_url"); }
  if (!["http:", "https:"].includes(url.protocol)) throw new Error("bad_protocol");
  if (url.username || url.password) throw new Error("credentials_in_url");
  if (url.port && !["80", "443"].includes(url.port)) throw new Error("bad_port");
  const host = url.hostname.replace(/^\[|\]$/g, "");
  const addrs = net.isIP(host) ? [{ address: host }] : await lookup(host, { all: true });
  if (addrs.length === 0 || addrs.some((a) => isPrivateIp(a.address))) throw new Error("private_address");
  return url;
}

/** Follows at most 3 redirects, re-validating every hop. Caller must cap body size and use a timeout. */
export async function safeFetch(raw: string, maxRedirects = 3, fetchImpl: typeof fetch = fetch): Promise<Response> {
  let current = raw;
  for (let i = 0; i <= maxRedirects; i++) {
    const url = await assertPublicUrl(current);
    const res = await fetchImpl(url, { redirect: "manual", signal: AbortSignal.timeout(8000), headers: { "user-agent": "ResuemaBot/1.0" } });
    if (res.status >= 300 && res.status < 400 && res.headers.get("location")) {
      current = new URL(res.headers.get("location")!, url).toString();
      continue;
    }
    return res;
  }
  throw new Error("too_many_redirects");
}
