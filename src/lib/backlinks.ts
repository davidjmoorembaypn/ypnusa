/**
 * Backlink tooling for ypnus.com: the logic behind `npm run backlinks -- <command>`
 * (scripts/backlinks.ts). See docs/BACKLINK_STRATEGY.md.
 *
 * Nothing here contacts another site or sends anything. It turns backlink-index snapshots
 * (ops/backlinks/snapshots) into three things a person acts on: a disavow file to review, a
 * ranked list of places worth being listed or cited, and data pitches built from the site's own
 * public numbers. The rules in docs/BACKLINK_OUTREACH_DRAFTS.md still apply: no paid or traded
 * links, and a person reviews and sends every email.
 */
import { FOUNDER_NMLS_PARENTHETICAL } from "@/lib/founder-license";
import {
  LATEST_YEAR,
  PREVIOUS_YEAR,
  countyTakeaways,
  type ReportCounty,
} from "@/content/market-report";

/** One inbound link, as stored in ops/backlinks/snapshots/backlinks-<date>.json. */
export interface BacklinkRow {
  domain_from: string;
  url_from: string;
  url_to: string;
  anchor: string;
  dofollow: boolean;
  first_seen: string | null;
  /** 0 to 100 from the backlink index; higher is more likely spam. */
  spam_score: number;
}

/** One referring domain that links to several competitors but not to ypnus.com. */
export interface GapRow {
  domain: string;
  /** Domain authority on the index's 0 to 1000 scale. */
  domain_rank: number;
  spam_score: number;
  /** How many of the tracked competitors this domain links to. */
  competitor_count: number;
  earned: boolean;
}

/**
 * Second-level suffixes under which anyone can register a name. For these the "site" is three
 * labels long ("ggmap.us.com"), and disavowing the two-label suffix would hit unrelated sites.
 * Not the full public suffix list: only the ones a link snapshot for a US site turns up.
 */
const MULTI_LABEL_SUFFIXES = new Set([
  "us.com",
  "eu.com",
  "uk.com",
  "co.uk",
  "org.uk",
  "com.au",
  "net.au",
  "co.nz",
  "co.in",
  "co.za",
  "com.br",
  "com.mx",
  "co.jp",
  "com.sg",
  "com.tr",
  "com.ua",
  "com.vn",
  "co.id",
  "web.id",
  "blogspot.com",
  "wordpress.com",
  "github.io",
  "netlify.app",
  "vercel.app",
  "pages.dev",
  "web.app",
]);

/** "sub.example.co.uk" -> "example.co.uk"; "a.b.example.shop" -> "example.shop". */
export function registrableDomain(host: string): string {
  const labels = host.trim().toLowerCase().replace(/^www\./, "").replace(/\.$/, "").split(".").filter(Boolean);
  if (labels.length <= 2) return labels.join(".");
  const lastTwo = labels.slice(-2).join(".");
  return MULTI_LABEL_SUFFIXES.has(lastTwo) ? labels.slice(-3).join(".") : lastTwo;
}

/**
 * Wording that only shows up on pages selling links or on gambling and pill spam. A page that
 * links to ypnus.com with this as its anchor text (or in its address) is an advert for a link
 * seller, not a recommendation.
 */
const LINK_SELLER_PATTERN =
  /\b(?:dofollow|do-follow|backlinks?|backliks|link[- ]building|pbn|domain authority|buy (?:links|traffic)|seo (?:service|package)|casino|slots?|poker|gambling|betting|escort|viagra|cialis|stromectol|dapoxetine|clonidine)\b/i;

export type BacklinkVerdict = "keep" | "disavow" | "review";

export interface DomainVerdict {
  domain: string;
  verdict: BacklinkVerdict;
  /** Why, in a few words, for the report a person reads before uploading anything. */
  reason: string;
  links: number;
  maxSpam: number;
}

/** At or above this spam score a domain is disavowed even without link-seller wording. */
export const DISAVOW_SPAM_SCORE = 60;
/** Below this a domain is kept; between the two a person decides. */
export const KEEP_SPAM_SCORE = 30;

/**
 * Groups links by the site they come from and decides what to do with each site. A domain on
 * the keep list is never disavowed, whatever its score.
 */
export function judgeReferringDomains(rows: readonly BacklinkRow[], keep: ReadonlySet<string>): DomainVerdict[] {
  const bySite = new Map<string, BacklinkRow[]>();
  for (const row of rows) {
    const site = registrableDomain(row.domain_from);
    bySite.set(site, [...(bySite.get(site) ?? []), row]);
  }
  const verdicts: DomainVerdict[] = [];
  for (const [domain, links] of bySite) {
    const maxSpam = Math.max(...links.map((link) => link.spam_score ?? 0));
    const seller = links.some((link) => LINK_SELLER_PATTERN.test(link.anchor ?? "") || LINK_SELLER_PATTERN.test(safePath(link.url_from).replace(/[-_/]+/g, " ")));
    let verdict: BacklinkVerdict;
    let reason: string;
    if (keep.has(domain)) {
      verdict = "keep";
      reason = "on the keep list";
    } else if (seller) {
      verdict = "disavow";
      reason = "link-seller or spam wording in the anchor text or address";
    } else if (maxSpam >= DISAVOW_SPAM_SCORE) {
      verdict = "disavow";
      reason = `spam score ${maxSpam}`;
    } else if (maxSpam >= KEEP_SPAM_SCORE) {
      verdict = "review";
      reason = `spam score ${maxSpam}, no spam wording: look at the page before deciding`;
    } else {
      verdict = "keep";
      reason = `spam score ${maxSpam}`;
    }
    verdicts.push({ domain, verdict, reason, links: links.length, maxSpam });
  }
  return verdicts.sort((a, b) => a.domain.localeCompare(b.domain));
}

/** The decoded path of a link's address. An address that cannot be parsed or decoded is used as it is. */
function safePath(url: string): string {
  let path = url;
  try {
    path = new URL(url).pathname;
  } catch {
    // Not a full address: judge the raw text.
  }
  try {
    return decodeURIComponent(path);
  } catch {
    // Legacy escaping such as %E9, or a bare percent sign.
    return path;
  }
}

/**
 * The file Google Search Console's disavow tool takes: one "domain:" line per site, comments
 * start with "#". Only "disavow" verdicts go in; "review" ones are listed as comments so the
 * person uploading sees what was left out.
 */
export function buildDisavowFile(verdicts: readonly DomainVerdict[], asOf: string): string {
  const disavow = verdicts.filter((v) => v.verdict === "disavow");
  const review = verdicts.filter((v) => v.verdict === "review");
  const lines = [
    "# Disavow file for ypnus.com",
    `# Built ${asOf} by "npm run backlinks -- disavow" from ops/backlinks/snapshots.`,
    `# ${disavow.length} domains: pages that advertise paid links, or gambling and pill spam, that link to ypnus.com.`,
    "# YPN USA did not buy or ask for these links.",
    "# Upload at https://search.google.com/search-console/disavow-links (property: ypnus.com).",
    "# Uploading replaces any earlier file, so always upload this whole file.",
    "",
    ...disavow.map((v) => `domain:${v.domain}`),
  ];
  if (review.length) {
    lines.push("", "# Not disavowed, for a person to look at:", ...review.map((v) => `# ${v.domain} (${v.reason})`));
  }
  return `${lines.join("\n")}\n`;
}

export type ProspectTier = "profile" | "integration" | "press" | "data" | "niche" | "skip" | "review";

/** A hand-written call on one gap domain (ops/backlinks/rules.json). */
export interface ProspectRule {
  tier: ProspectTier;
  /** What to do there, in one line. */
  action: string;
  /** The ypnus.com page the link should point at. */
  target?: string;
  /** Which template in docs/BACKLINK_OUTREACH_DRAFTS.md fits, when the action is an email. */
  template?: string;
}

export interface Prospect extends GapRow, ProspectRule {
  /** Higher is worth doing sooner. */
  priority: number;
}

/** Work order: free profiles first (an afternoon), then data and niche pitches, press last. */
const TIER_WEIGHT: Record<ProspectTier, number> = {
  profile: 500,
  integration: 400,
  data: 350,
  niche: 300,
  press: 250,
  review: 100,
  skip: 0,
};

/**
 * Joins the gap list with the hand-written rules and orders it. A domain with no rule is
 * "review": someone has to open it before it earns a place in the queue. Within a tier, a site
 * that links to more competitors and has more authority comes first.
 */
export function rankProspects(gap: readonly GapRow[], rules: Readonly<Record<string, ProspectRule>>): Prospect[] {
  return gap
    .filter((row) => !row.earned)
    .map((row) => {
      const rule: ProspectRule = rules[row.domain] ?? { tier: "review", action: "Open the site and decide: profile, pitch or skip." };
      const priority = rule.tier === "skip" ? 0 : TIER_WEIGHT[rule.tier] + row.competitor_count * 10 + Math.round(row.domain_rank / 20);
      return { ...row, ...rule, priority };
    })
    .sort((a, b) => b.priority - a.priority || a.domain.localeCompare(b.domain));
}

function csvCell(value: string | number | boolean | undefined): string {
  const text = value === undefined ? "" : String(value);
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export const PROSPECT_COLUMNS = [
  "priority",
  "domain",
  "tier",
  "action",
  "target",
  "template",
  "competitors_linked",
  "authority",
  "spam_score",
  "status",
  "date",
  "live_url",
  "notes",
] as const;

/** The work queue as CSV. The last four columns are blank: they are filled in by hand. */
export function prospectsCsv(prospects: readonly Prospect[]): string {
  const rows = prospects
    .filter((p) => p.tier !== "skip")
    .map((p) =>
      [p.priority, p.domain, p.tier, p.action, p.target ?? "", p.template ?? "", p.competitor_count, p.domain_rank, p.spam_score, "", "", "", ""]
        .map(csvCell)
        .join(","),
    );
  return `${[PROSPECT_COLUMNS.join(","), ...rows].join("\n")}\n`;
}

/** Reads CSV text into rows of cells. A quoted cell may hold commas, doubled quotes and line breaks. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") {
      row.push(cell);
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += ch;
  }
  if (cell || row.length) rows.push([...row, cell]);
  return rows.filter((cells) => cells.some(Boolean));
}

/** Columns of the work queue that the tooling writes; the rest are filled in by hand. */
const GENERATED_COLUMNS = PROSPECT_COLUMNS.indexOf("status");

/**
 * A fresh work queue with the hand-filled columns (status, date, live_url, notes) carried over
 * from the previous file, matched by domain.
 */
export function keepHandFilledColumns(fresh: string, previous: string): string {
  const domain = PROSPECT_COLUMNS.indexOf("domain");
  const filled = new Map<string, string[]>();
  for (const cells of parseCsv(previous).slice(1)) {
    const kept = PROSPECT_COLUMNS.slice(GENERATED_COLUMNS).map((_, index) => cells[GENERATED_COLUMNS + index] ?? "");
    if (kept.some(Boolean)) filled.set(cells[domain], kept);
  }
  const rows = parseCsv(fresh).map((cells, index) => {
    const kept = index === 0 ? undefined : filled.get(cells[domain]);
    return (kept ? [...cells.slice(0, GENERATED_COLUMNS), ...kept] : cells).map(csvCell).join(",");
  });
  return `${rows.join("\n")}\n`;
}

/** CAN-SPAM footer from docs/BACKLINK_OUTREACH_DRAFTS.md. Goes under every outreach email. */
export const OUTREACH_FOOTER = [
  "David Jonathan Moore, MBA, founder, YPN USA (YPN Inc.)",
  "247 N L St, Dinuba, CA 93618",
  'If you\'d rather not hear from me, reply "no thanks" and I won\'t write again.',
].join("\n");

export interface DataPitch {
  slug: string;
  /** Who in this county would have a use for the numbers. Found and checked by hand. */
  recipients: string[];
  subject: string;
  body: string;
  url: string;
}

/**
 * A draft email offering one county's mortgage numbers to someone local who writes about
 * housing. Every figure is a line from countyTakeaways(), so the email can only say what the
 * county page itself says. Square brackets are for the sender to fill in; nothing is sent here.
 */
export function countyDataPitch(county: ReportCounty, origin: string): DataPitch {
  const url = `${origin}/research/${county.slug}`;
  const facts = countyTakeaways(county).slice(0, 3);
  const body = [
    "Hi [First name],",
    "",
    `[One specific line about something they published on ${county.name} housing or lending.]`,
    "",
    `I put together a free page of ${county.name} home loan numbers for ${LATEST_YEAR}, from the public HMDA data that lenders report each year (published by the CFPB and FFIEC). A few of them:`,
    "",
    ...facts.map((fact) => `- ${fact}`),
    "",
    `The full page, with FHA, VA, purchase and refinance tables and the ${PREVIOUS_YEAR} comparison, is here: ${url}`,
    "",
    "You're welcome to quote or chart any of it. The page has the source, the method and a credit line you can paste. If you need a cut it doesn't show, tell me and I'll pull it.",
    "",
    `I'm the founder of YPN USA and a loan officer of 25+ years${FOUNDER_NMLS_PARENTHETICAL}, so please weigh this accordingly. If it isn't useful, no problem at all.`,
    "",
    "Thanks,",
    "David",
    "",
    OUTREACH_FOOTER,
  ].join("\n");
  return {
    slug: county.slug,
    recipients: [
      `Business or real estate reporter at the daily paper covering ${county.cities[0]}`,
      `${county.name} association of Realtors (newsletter or market-stats page)`,
      `${county.cities[0]} chamber of commerce or the county economic development office`,
      `A local real estate or mortgage blog that already publishes ${county.name} market updates`,
    ],
    subject: `${county.name} home loan numbers for ${LATEST_YEAR} (free to quote)`,
    body,
    url,
  };
}

export interface LinkCheck {
  /** A link to the target host is in the page. */
  found: boolean;
  /** Its href, as written. */
  href?: string;
  /** Its rel value, lower-cased ("" when there is none). */
  rel?: string;
  /** True when rel has nofollow, sponsored or ugc: the link passes no ranking credit. */
  nofollow?: boolean;
  anchor?: string;
}

/**
 * Finds the first <a> in `html` that points at `targetHost` (or a subdomain). Used to confirm
 * that a link someone agreed to add is really there, and to notice when one disappears.
 */
export function findLinkTo(html: string, targetHost: string): LinkCheck {
  const host = targetHost.toLowerCase().replace(/^www\./, "");
  const anchors = html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi);
  for (const match of anchors) {
    const attrs = match[1];
    const href = /\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(attrs);
    const value = (href?.[1] ?? href?.[2] ?? href?.[3] ?? "").trim();
    const linkHost = /^(?:https?:)?\/\/([^/?#:]+)/i.exec(value)?.[1]?.toLowerCase().replace(/^www\./, "");
    if (!linkHost || (linkHost !== host && !linkHost.endsWith(`.${host}`))) continue;
    const relMatch = /\brel\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(attrs);
    const rel = (relMatch?.[1] ?? relMatch?.[2] ?? relMatch?.[3] ?? "").toLowerCase();
    return {
      found: true,
      href: value,
      rel,
      nofollow: /\b(?:nofollow|sponsored|ugc)\b/.test(rel),
      anchor: match[2].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim(),
    };
  }
  return { found: false };
}
