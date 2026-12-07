import { lookup as dnsLookup } from "node:dns";
import http from "node:http";
import https from "node:https";
import { isIP, type LookupFunction } from "node:net";
import zlib from "node:zlib";

/**
 * Fetches a page from a loan officer's public website for the SEO checker, without letting
 * anyone use ypnus.com to reach private machines (SSRF).
 *
 * - Only http/https on ports 80 and 443, with no user name or password in the address.
 * - The host name is resolved here and the connection goes to the address that passed the
 *   check, so a host that resolves to a private address (or changes its answer between the
 *   check and the connection) is refused.
 * - Every redirect is checked the same way, at most 5 of them.
 * - Bodies are capped (2 MB by default) and every request has a time limit.
 */

export class SafeFetchError extends Error {
  constructor(
    message: string,
    readonly code: "INVALID_URL" | "BLOCKED_ADDRESS" | "DNS_FAILED" | "TIMEOUT" | "TOO_LARGE" | "TOO_MANY_REDIRECTS" | "NETWORK",
  ) {
    super(message);
    this.name = "SafeFetchError";
  }
}

const MAX_URL_LENGTH = 2048;

/**
 * Turns what a person typed ("mysite.com", "www.mysite.com/about", "https://…") into an
 * absolute http(s) URL, or null when it can't be a public website address.
 */
export function normalizeWebsiteUrl(input: unknown): URL | null {
  if (typeof input !== "string") return null;
  let text = input.trim();
  if (!text || text.length > MAX_URL_LENGTH) return null;
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(text)) text = `https://${text}`;
  let url: URL;
  try {
    url = new URL(text);
  } catch {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  if (url.username || url.password) return null;
  if (url.port && url.port !== "80" && url.port !== "443") return null;
  const host = url.hostname.toLowerCase().replace(/\.$/, "");
  if (!host || host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal")) {
    return null;
  }
  // A bare IP address is never a loan officer's website; refusing it closes the easy SSRF route.
  const bare = host.replace(/^\[|\]$/g, "");
  if (isIP(bare)) return null;
  // Needs a dot and a real top-level label (letters, 2+).
  if (!/^[a-z0-9.-]+\.[a-z]{2,63}$/i.test(host) && !/^[a-z0-9.-]+\.xn--[a-z0-9-]+$/i.test(host)) return null;
  url.hash = "";
  return url;
}

function ipv4ToInt(ip: string): number {
  return ip.split(".").reduce((acc, part) => (acc << 8) + Number(part), 0) >>> 0;
}

const BLOCKED_V4: ReadonlyArray<[string, number]> = [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.88.99.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 4],
  ["240.0.0.0", 4],
];

/** True when an address is loopback, private, link-local (cloud metadata), reserved or multicast. */
export function isBlockedAddress(address: string): boolean {
  const family = isIP(address);
  if (family === 4) {
    const value = ipv4ToInt(address);
    return BLOCKED_V4.some(([base, bits]) => {
      const mask = bits === 0 ? 0 : (~0 << (32 - bits)) >>> 0;
      return (value & mask) === (ipv4ToInt(base) & mask);
    });
  }
  if (family === 6) {
    const lower = address.toLowerCase();
    // IPv4-mapped / translated forms: check the embedded IPv4 address.
    const mapped = lower.match(/(?:^::ffff:|^::|^64:ff9b::)(\d+\.\d+\.\d+\.\d+)$/);
    if (mapped) return isBlockedAddress(mapped[1]);
    if (lower === "::" || lower === "::1") return true;
    const first = parseInt(lower.split(":")[0] || "0", 16);
    if ((first & 0xfe00) === 0xfc00) return true; // fc00::/7 unique local
    if ((first & 0xffc0) === 0xfe80) return true; // fe80::/10 link-local
    if ((first & 0xff00) === 0xff00) return true; // multicast
    if (lower.startsWith("2001:db8")) return true; // documentation
    if (lower.startsWith("64:ff9b") || lower.startsWith("2002:")) return true; // translation / 6to4
    return false;
  }
  return true;
}

/** DNS lookup that refuses private addresses, so the checked address is the one connected to. */
const guardedLookup: LookupFunction = (hostname, options, callback) => {
  dnsLookup(hostname, { ...options, all: true }, (error, addresses) => {
    if (error) {
      callback(error, "", 4);
      return;
    }
    const list = (Array.isArray(addresses) ? addresses : []) as { address: string; family: number }[];
    if (list.length === 0) {
      callback(new SafeFetchError("That website address didn't resolve.", "DNS_FAILED"), "", 4);
      return;
    }
    if (list.some((entry) => isBlockedAddress(entry.address))) {
      callback(new SafeFetchError("That address points to a private network.", "BLOCKED_ADDRESS"), "", 4);
      return;
    }
    if ((options as { all?: boolean }).all) {
      (callback as unknown as (err: null, all: { address: string; family: number }[]) => void)(null, list);
      return;
    }
    callback(null, list[0].address, list[0].family);
  });
};

export interface SafeResponse {
  url: string;
  status: number;
  headers: Record<string, string>;
  body: string;
  /** Every URL visited, the first one included. */
  chain: string[];
  /** Milliseconds from the first request to the last byte. */
  ms: number;
}

export interface SafeFetchOptions {
  method?: "GET" | "HEAD";
  timeoutMs?: number;
  maxBytes?: number;
  maxRedirects?: number;
  /** Test hook: replaces the network request for one hop. */
  requestImpl?: (url: URL, method: string, timeoutMs: number, maxBytes: number) => Promise<Omit<SafeResponse, "chain" | "ms" | "url">>;
}

export const CHECKER_USER_AGENT =
  "Mozilla/5.0 (compatible; YPNUSA-SiteCheck/1.0; +https://ypnus.com/tools/website-seo-check)";

function decode(buffer: Buffer, encoding: string | undefined): Buffer {
  const enc = (encoding || "").toLowerCase();
  try {
    if (enc.includes("br")) return zlib.brotliDecompressSync(buffer);
    if (enc.includes("gzip")) return zlib.gunzipSync(buffer);
    if (enc.includes("deflate")) return zlib.inflateSync(buffer);
  } catch {
    return buffer;
  }
  return buffer;
}

function requestOnce(url: URL, method: string, timeoutMs: number, maxBytes: number) {
  return new Promise<Omit<SafeResponse, "chain" | "ms" | "url">>((resolve, reject) => {
    const client = url.protocol === "https:" ? https : http;
    const req = client.request(
      url,
      {
        method,
        lookup: guardedLookup,
        headers: {
          "user-agent": CHECKER_USER_AGENT,
          accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.5",
          "accept-encoding": "gzip, deflate, br",
          "accept-language": "en-US,en;q=0.9",
        },
        timeout: timeoutMs,
      },
      (res) => {
        const chunks: Buffer[] = [];
        let size = 0;
        res.on("data", (chunk: Buffer) => {
          size += chunk.length;
          if (size > maxBytes) {
            res.destroy();
            req.destroy(new SafeFetchError("That page is too large to check.", "TOO_LARGE"));
            return;
          }
          chunks.push(chunk);
        });
        res.on("end", () => {
          const headers: Record<string, string> = {};
          for (const [key, value] of Object.entries(res.headers)) {
            if (value !== undefined) headers[key.toLowerCase()] = Array.isArray(value) ? value.join(", ") : String(value);
          }
          const body = decode(Buffer.concat(chunks), headers["content-encoding"]).toString("utf8");
          resolve({ status: res.statusCode ?? 0, headers, body });
        });
        res.on("error", reject);
      },
    );
    const timer = setTimeout(() => req.destroy(new SafeFetchError("The website took too long to answer.", "TIMEOUT")), timeoutMs);
    req.on("timeout", () => req.destroy(new SafeFetchError("The website took too long to answer.", "TIMEOUT")));
    req.on("error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
    req.on("close", () => clearTimeout(timer));
    req.end();
  });
}

/** GET (or HEAD) a public web page, following up to 5 checked redirects. */
export async function safeFetch(input: string | URL, options: SafeFetchOptions = {}): Promise<SafeResponse> {
  const start = Date.now();
  const method = options.method ?? "GET";
  const timeoutMs = options.timeoutMs ?? 12_000;
  const maxBytes = options.maxBytes ?? 2_000_000;
  const maxRedirects = options.maxRedirects ?? 5;
  const doRequest = options.requestImpl ?? requestOnce;

  let current = typeof input === "string" ? normalizeWebsiteUrl(input) : normalizeWebsiteUrl(input.toString());
  if (!current) throw new SafeFetchError("That doesn't look like a website address.", "INVALID_URL");
  const chain: string[] = [current.toString()];

  for (let hop = 0; ; hop += 1) {
    let res: Awaited<ReturnType<typeof doRequest>>;
    try {
      res = await doRequest(current, method, timeoutMs, maxBytes);
    } catch (error) {
      if (error instanceof SafeFetchError) throw error;
      const code = (error as NodeJS.ErrnoException)?.code;
      if (code === "ENOTFOUND" || code === "EAI_AGAIN" || code === "ENODATA") {
        throw new SafeFetchError("We couldn't find that website. Check the address.", "DNS_FAILED");
      }
      throw new SafeFetchError("We couldn't reach that website just now.", "NETWORK");
    }
    if (res.status >= 300 && res.status < 400 && res.headers.location) {
      if (hop >= maxRedirects) throw new SafeFetchError("That page redirects too many times.", "TOO_MANY_REDIRECTS");
      let next: URL | null = null;
      try {
        next = normalizeWebsiteUrl(new URL(res.headers.location, current).toString());
      } catch {
        next = null;
      }
      if (!next) throw new SafeFetchError("That page redirects to an address we can't check.", "BLOCKED_ADDRESS");
      current = next;
      chain.push(current.toString());
      continue;
    }
    return { ...res, url: current.toString(), chain, ms: Date.now() - start };
  }
}
