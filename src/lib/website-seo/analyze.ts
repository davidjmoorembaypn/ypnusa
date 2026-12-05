import {
  cleanSpace,
  decodeEntities,
  findElements,
  findTags,
  jsonLdNodes,
  metaContent,
  schemaTypes,
  stripNonContent,
  textOf,
} from "./html";

/**
 * Website SEO checker for loan officers: reads one page of the officer's own website and
 * returns plain-words checks, a 0-100 score and paste-ready fixes.
 *
 * Everything here is pure (no network): the runner (run.ts) fetches the page, asks Google's free
 * PageSpeed Insights for mobile speed and, for the full check, looks at robots.txt, the sitemap
 * and a sample of links, then hands the results to `analyzeWebsite`.
 *
 * The checks describe what we found and what to change. They never promise rankings.
 */

export type CheckStatus = "pass" | "warn" | "fail" | "skip";

export type CheckGroup = "basics" | "local" | "trust" | "technical";

export interface SeoSnippet {
  /** What this is, e.g. "Paste inside <head>". */
  label: string;
  code: string;
}

export interface SeoCheck {
  id: string;
  group: CheckGroup;
  /** Short name, e.g. "Page title". */
  label: string;
  status: CheckStatus;
  /** How much this check counts toward the score. */
  weight: number;
  /** What we found, in plain words. */
  found: string;
  /** What to do about it, in plain words. Empty when it passes. */
  fix?: string;
  /** Paste-ready text or code for the fix, built only from the officer's own details. */
  snippet?: SeoSnippet;
}

/** The officer's own details, used to check consistency and to write the fixes. All optional. */
export interface OfficerSiteContext {
  fullName?: string;
  nmlsId?: string;
  /** 10 digits. */
  phone?: string;
  company?: string;
  companyNmlsId?: string;
  street?: string;
  city?: string;
  /** Two-letter state. */
  state?: string;
  zip?: string;
  /** "lender" prints Equal Housing Lender. */
  equalHousing?: "opportunity" | "lender";
}

export interface PageSpeedResult {
  /** Lighthouse performance score, 0-100. */
  score: number;
  /** Largest Contentful Paint in seconds. */
  lcpSeconds?: number;
}

export interface FullCheckExtras {
  robotsTxt?: { found: boolean; blocksAll: boolean };
  sitemap?: { found: boolean; url?: string };
  links?: { checked: number; broken: { url: string; status: number | string }[] };
}

export interface AnalyzeInput {
  /** The address the officer typed (normalized). */
  requestedUrl: string;
  /** The address the page finally loaded from, after redirects. */
  finalUrl: string;
  status: number;
  headers: Record<string, string>;
  html: string;
  context?: OfficerSiteContext;
  /** Null when PageSpeed Insights couldn't be reached; undefined when not asked. */
  pageSpeed?: PageSpeedResult | null;
  extras?: FullCheckExtras;
  /** How long our own request for the page took, and its size, used when Google's speed test can't answer. */
  timing?: { ms: number; bytes: number };
}

export interface SeoReport {
  url: string;
  finalUrl: string;
  score: number;
  grade: "Strong" | "Good start" | "Needs work";
  checks: SeoCheck[];
  counts: { pass: number; warn: number; fail: number; skip: number };
  /** What the page says today, so Cerebro can rewrite it. */
  page?: {
    title: string;
    description: string;
    h1: string;
    words: number;
    /** The first real paragraph on the page, for the before-and-after preview. */
    intro?: string;
    /** Button and call-to-action link wording found on the page, most prominent first. */
    ctas?: string[];
  };
}

const US_STATE_NAMES: Record<string, string> = {
  AL: "Alabama", AK: "Alaska", AZ: "Arizona", AR: "Arkansas", CA: "California", CO: "Colorado", CT: "Connecticut",
  DE: "Delaware", DC: "District of Columbia", FL: "Florida", GA: "Georgia", HI: "Hawaii", ID: "Idaho", IL: "Illinois",
  IN: "Indiana", IA: "Iowa", KS: "Kansas", KY: "Kentucky", LA: "Louisiana", ME: "Maine", MD: "Maryland",
  MA: "Massachusetts", MI: "Michigan", MN: "Minnesota", MS: "Mississippi", MO: "Missouri", MT: "Montana",
  NE: "Nebraska", NV: "Nevada", NH: "New Hampshire", NJ: "New Jersey", NM: "New Mexico", NY: "New York",
  NC: "North Carolina", ND: "North Dakota", OH: "Ohio", OK: "Oklahoma", OR: "Oregon", PA: "Pennsylvania",
  PR: "Puerto Rico", RI: "Rhode Island", SC: "South Carolina", SD: "South Dakota", TN: "Tennessee", TX: "Texas",
  UT: "Utah", VT: "Vermont", VA: "Virginia", WA: "Washington", WV: "West Virginia", WI: "Wisconsin", WY: "Wyoming",
};

const LOCAL_SCHEMA_TYPES = new Set(
  [
    "LocalBusiness",
    "FinancialService",
    "ProfessionalService",
    "BankOrCreditUnion",
    "InsuranceAgency",
    "AccountingService",
    "RealEstateAgent",
    "MortgageLoan",
  ].map((t) => t.toLowerCase()),
);

const MORTGAGE_WORDS = /\b(mortgage|home loans?|loan officer|lender|refinanc\w*|fha|va loans?|home buyers?)\b/i;

function digitsOnly(value: string | undefined): string {
  return (value ?? "").replace(/\D/g, "");
}

function formatPhone(digits: string): string {
  return digits.length === 10 ? `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}` : digits;
}

function e164(digits: string): string {
  return digits.length === 10 ? `+1-${digits.slice(0, 3)}-${digits.slice(3, 6)}-${digits.slice(6)}` : digits;
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function cut(text: string, max: number): string {
  if (text.length <= max) return text;
  const slice = text.slice(0, max - 1);
  const space = slice.lastIndexOf(" ");
  return `${(space > max * 0.6 ? slice.slice(0, space) : slice).replace(/[\s,;:|–-]+$/, "")}…`;
}

function quote(text: string, max = 80): string {
  return `“${cut(text, max)}”`;
}

/** Where the officer is: "Fresno, CA", "Fresno" or "". */
function placeName(ctx: OfficerSiteContext): string {
  if (ctx.city && ctx.state) return `${ctx.city}, ${ctx.state}`;
  return ctx.city ?? "";
}

/** A title we suggest, built only from the officer's details. Kept to 65 characters or less. */
export function suggestedTitle(ctx: OfficerSiteContext): string | undefined {
  const name = ctx.fullName?.trim();
  const place = placeName(ctx);
  const nmls = digitsOnly(ctx.nmlsId);
  if (!name) return undefined;
  const options = [
    place && nmls ? `${name} | Mortgage Loan Officer in ${place} | NMLS #${nmls}` : "",
    place ? `${name} | Mortgage Loan Officer in ${place}` : "",
    place ? `${name} | ${ctx.city} Mortgage Loan Officer` : "",
    nmls ? `${name} | Mortgage Loan Officer | NMLS #${nmls}` : "",
    `${name} | Mortgage Loan Officer`,
  ].filter(Boolean);
  return options.find((option) => option.length <= 65) ?? cut(options[options.length - 1], 65);
}

/** A meta description we suggest: factual, no rates or promises. 160 characters or less. */
export function suggestedDescription(ctx: OfficerSiteContext): string | undefined {
  const name = ctx.fullName?.trim();
  if (!name) return undefined;
  const at = ctx.company ? ` with ${ctx.company}` : "";
  const place = ctx.city ? ` in ${placeName(ctx)}` : "";
  const nmls = digitsOnly(ctx.nmlsId);
  const base = `${name} is a mortgage loan officer${at}${place} helping home buyers and homeowners with purchase and refinance loans.`;
  const withNmls = nmls ? `${base} NMLS #${nmls}.` : base;
  if (withNmls.length <= 160) return withNmls;
  if (base.length <= 160) return base;
  return cut(`${name} is a mortgage loan officer${place} helping with purchase and refinance loans.`, 160);
}

/** LocalBusiness-style JSON-LD (FinancialService + Person) from the officer's details only. */
export function suggestedSchema(ctx: OfficerSiteContext, url: string): string | undefined {
  const name = ctx.fullName?.trim();
  if (!name) return undefined;
  const origin = (() => {
    try {
      return new URL(url).origin;
    } catch {
      return url;
    }
  })();
  const phone = digitsOnly(ctx.phone);
  const nmls = digitsOnly(ctx.nmlsId);
  const companyNmls = digitsOnly(ctx.companyNmlsId);
  const person: Record<string, unknown> = {
    "@type": "Person",
    "@id": `${origin}/#loan-officer`,
    name,
    jobTitle: "Mortgage Loan Officer",
    url: origin,
  };
  if (phone.length === 10) person.telephone = e164(phone);
  if (nmls) person.identifier = { "@type": "PropertyValue", propertyID: "NMLS ID", value: nmls };
  if (ctx.company) {
    const org: Record<string, unknown> = { "@type": "Organization", name: ctx.company };
    if (companyNmls) org.identifier = { "@type": "PropertyValue", propertyID: "NMLS ID", value: companyNmls };
    person.worksFor = org;
  }
  const business: Record<string, unknown> = {
    "@type": "FinancialService",
    "@id": `${origin}/#business`,
    name: ctx.company ? `${ctx.company}: ${name}` : name,
    url: origin,
    description: suggestedDescription(ctx),
    employee: { "@id": `${origin}/#loan-officer` },
  };
  if (phone.length === 10) business.telephone = e164(phone);
  if (ctx.city && ctx.state) {
    const address: Record<string, unknown> = { "@type": "PostalAddress" };
    if (ctx.street) address.streetAddress = ctx.street;
    address.addressLocality = ctx.city;
    address.addressRegion = ctx.state;
    if (ctx.zip) address.postalCode = ctx.zip;
    address.addressCountry = "US";
    business.address = address;
    business.areaServed = { "@type": "City", name: `${ctx.city}, ${ctx.state}` };
  } else if (ctx.state && US_STATE_NAMES[ctx.state]) {
    business.areaServed = { "@type": "State", name: US_STATE_NAMES[ctx.state] };
  }
  if (nmls) business.identifier = { "@type": "PropertyValue", propertyID: "NMLS ID", value: nmls };
  const graph = { "@context": "https://schema.org", "@graph": [business, person] };
  return `<script type="application/ld+json">\n${JSON.stringify(graph, null, 2)}\n</script>`;
}

/** The disclosure line for the footer, from the officer's details only. */
export function suggestedFooterLine(ctx: OfficerSiteContext): string | undefined {
  const parts: string[] = [];
  if (ctx.fullName && ctx.nmlsId) parts.push(`${ctx.fullName} | NMLS #${digitsOnly(ctx.nmlsId)}`);
  if (ctx.company && ctx.companyNmlsId) parts.push(`${ctx.company} | NMLS #${digitsOnly(ctx.companyNmlsId)}`);
  if (parts.length === 0) return undefined;
  parts.push(ctx.equalHousing === "lender" ? "Equal Housing Lender" : "Equal Housing Opportunity");
  return parts.join("\n");
}

function scoreOf(checks: SeoCheck[]): number {
  let total = 0;
  let earned = 0;
  for (const check of checks) {
    if (check.status === "skip") continue;
    total += check.weight;
    earned += check.status === "pass" ? check.weight : check.status === "warn" ? check.weight / 2 : 0;
  }
  return total === 0 ? 0 : Math.round((earned / total) * 100);
}

/** Text that mentions the name in any case, ignoring extra spaces and punctuation. */
function mentions(haystack: string, needle: string): boolean {
  const norm = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  const n = norm(needle);
  return n.length > 0 && ` ${norm(haystack)} `.includes(` ${n} `);
}

export function analyzeWebsite(input: AnalyzeInput): SeoReport {
  const ctx = input.context ?? {};
  const html = input.html;
  const head = html.match(/<head\b[\s\S]*?<\/head\s*>/i)?.[0] ?? html;
  const bodyHtml = html.match(/<body\b[\s\S]*<\/body\s*>/i)?.[0] ?? html;
  const text = textOf(bodyHtml);
  const checks: SeoCheck[] = [];
  const add = (check: SeoCheck) => checks.push(check);
  const finalUrl = input.finalUrl;
  const isHttps = finalUrl.startsWith("https://");

  // --- Basics -------------------------------------------------------------------------------

  add(
    isHttps
      ? { id: "https", group: "technical", label: "Secure connection (HTTPS)", status: "pass", weight: 10, found: "Your site loads securely over HTTPS." }
      : {
          id: "https",
          group: "technical",
          label: "Secure connection (HTTPS)",
          status: "fail",
          weight: 10,
          found: "Your site loads without HTTPS, so browsers show “Not secure”.",
          fix: "Turn on the free SSL certificate in your website host's settings (most hosts have a one-click switch), then set it to always send visitors to https://.",
        },
  );

  const robotsMeta = `${metaContent(head, "robots") ?? ""} ${metaContent(head, "googlebot") ?? ""} ${input.headers["x-robots-tag"] ?? ""}`.toLowerCase();
  const noindex = /\bnoindex\b|\bnone\b/.test(robotsMeta);
  if (input.status >= 400) {
    add({
      id: "indexable",
      group: "technical",
      label: "Google can show this page",
      status: "fail",
      weight: 10,
      found: `The page answered with an error (${input.status}).`,
      fix: "Make sure the address opens your page for everyone, then run the check again.",
    });
  } else if (noindex) {
    add({
      id: "indexable",
      group: "technical",
      label: "Google can show this page",
      status: "fail",
      weight: 10,
      found: "The page tells search engines not to show it (a “noindex” setting).",
      fix: "In WordPress, open Settings > Reading and untick “Discourage search engines”. In other builders, look for an SEO or visibility setting on the page and allow search engines.",
    });
  } else {
    add({ id: "indexable", group: "technical", label: "Google can show this page", status: "pass", weight: 10, found: "Nothing on the page blocks search engines." });
  }

  const titleRaw = findElements(head, "title")[0]?.inner;
  const title = titleRaw ? cleanSpace(decodeEntities(titleRaw.replace(/<[^>]+>/g, ""))) : "";
  const titleSuggestion = suggestedTitle(ctx);
  const titleSnippet = titleSuggestion ? { label: "Suggested page title", code: titleSuggestion } : undefined;
  if (!title) {
    add({
      id: "title",
      group: "basics",
      label: "Page title",
      status: "fail",
      weight: 8,
      found: "The page has no title, so Google writes its own.",
      fix: "Add a page title with your name, “mortgage loan officer” and your city. It's the blue headline people click in Google.",
      snippet: titleSnippet,
    });
  } else {
    const local = ctx.city ? mentions(title, ctx.city) : true;
    const topical = MORTGAGE_WORDS.test(title);
    const lengthOk = title.length >= 25 && title.length <= 65;
    const problems: string[] = [];
    if (!topical) problems.push("doesn't say what you do (mortgage or home loans)");
    if (!local) problems.push(`doesn't name your city (${ctx.city})`);
    if (title.length > 65) problems.push(`is ${title.length} characters, so Google cuts it off after about 60`);
    if (title.length < 25) problems.push("is very short");
    add({
      id: "title",
      group: "basics",
      label: "Page title",
      status: problems.length === 0 ? "pass" : !topical ? "fail" : !local || !lengthOk ? "warn" : "pass",
      weight: 8,
      found: problems.length === 0 ? `Your title is clear: ${quote(title)}.` : `Your title ${quote(title)} ${problems.join(" and ")}.`,
      fix: problems.length === 0 ? undefined : "Rewrite the title as your name, “mortgage loan officer” and your city, in about 60 characters.",
      snippet: problems.length === 0 ? undefined : titleSnippet,
    });
  }

  const description = metaContent(head, "description") ?? "";
  const descSuggestion = suggestedDescription(ctx);
  const descSnippet = descSuggestion ? { label: "Suggested meta description", code: descSuggestion } : undefined;
  if (!description) {
    add({
      id: "description",
      group: "basics",
      label: "Search snippet (meta description)",
      status: "fail",
      weight: 6,
      found: "There's no meta description, so Google picks random text from your page for the snippet under your title.",
      fix: "Add a one- or two-sentence description of who you help and where. In WordPress, an SEO plugin such as Yoast or Rank Math has a box for it under each page.",
      snippet: descSnippet,
    });
  } else if (description.length < 70 || description.length > 170) {
    add({
      id: "description",
      group: "basics",
      label: "Search snippet (meta description)",
      status: "warn",
      weight: 6,
      found:
        description.length < 70
          ? `Your description is short (${description.length} characters): ${quote(description)}.`
          : `Your description is ${description.length} characters, so Google cuts it off after about 155.`,
      fix: "Aim for 120 to 155 characters: who you help, where, and your NMLS ID.",
      snippet: descSnippet,
    });
  } else {
    add({ id: "description", group: "basics", label: "Search snippet (meta description)", status: "pass", weight: 6, found: `You have a good description: ${quote(description)}.` });
  }

  const h1s = findElements(bodyHtml, "h1").map((h) => textOf(h.inner)).filter(Boolean);
  if (h1s.length === 0) {
    add({
      id: "h1",
      group: "basics",
      label: "Main headline (H1)",
      status: "fail",
      weight: 5,
      found: "The page has no main headline (H1) that search engines can read.",
      fix: "Make the big headline at the top of the page a “Heading 1” and have it say what you do and where, for example “Mortgage loan officer in your city”.",
      snippet: ctx.city ? { label: "Suggested headline", code: `Mortgage Loan Officer in ${placeName(ctx)}` } : undefined,
    });
  } else if (h1s.length > 1) {
    add({
      id: "h1",
      group: "basics",
      label: "Main headline (H1)",
      status: "warn",
      weight: 5,
      found: `The page has ${h1s.length} main headlines (H1). One is clearer to search engines.`,
      fix: "Keep one “Heading 1” at the top and change the others to “Heading 2”.",
    });
  } else {
    add({ id: "h1", group: "basics", label: "Main headline (H1)", status: "pass", weight: 5, found: `Your main headline is ${quote(h1s[0])}.` });
  }

  const viewport = metaContent(head, "viewport") ?? "";
  add(
    /width\s*=\s*device-width/i.test(viewport)
      ? { id: "mobile", group: "technical", label: "Works on phones", status: "pass", weight: 6, found: "The page is set up to fit phone screens." }
      : {
          id: "mobile",
          group: "technical",
          label: "Works on phones",
          status: "fail",
          weight: 6,
          found: "The page isn't set up to fit phone screens, and most borrowers search on their phone.",
          fix: "Add this line inside the page's <head>, or switch to a mobile-friendly theme.",
          snippet: { label: "Paste inside <head>", code: '<meta name="viewport" content="width=device-width, initial-scale=1">' },
        },
  );

  if (!input.pageSpeed && input.timing) {
    // Google's speed test didn't answer: score the basics we measured ourselves, with less weight.
    const seconds = input.timing.ms / 1000;
    const kb = Math.round(input.timing.bytes / 1024);
    const scripts = findTags(html, "script").filter((t) => t.src).length;
    const heavy = kb > 600 || scripts > 25;
    const status: CheckStatus = seconds >= 3 ? "fail" : seconds >= 1.2 || heavy ? "warn" : "pass";
    add({
      id: "speed",
      group: "technical",
      label: "Speed on phones",
      status,
      weight: 6,
      found: `Your website answered in ${seconds.toFixed(1)} seconds and the page is ${kb} KB with ${scripts} script files. (Google's full speed test was busy, so this is our quick measurement.)`,
      fix:
        status === "pass"
          ? undefined
          : "Turn on your host's caching, remove plugins, sliders and pop-ups you don't use, and shrink large photos before uploading them (under 300 KB each). Slow pages lose visitors before they see your phone number.",
    });
  } else if (input.pageSpeed === null) {
    add({ id: "speed", group: "technical", label: "Speed on phones", status: "skip", weight: 10, found: "Google's speed test didn't answer this time, so speed isn't in your score. Try again later." });
  } else if (input.pageSpeed) {
    const { score, lcpSeconds } = input.pageSpeed;
    const lcp = lcpSeconds ? ` The main content shows after about ${lcpSeconds.toFixed(1)} seconds.` : "";
    add({
      id: "speed",
      group: "technical",
      label: "Speed on phones",
      status: score >= 90 ? "pass" : score >= 50 ? "warn" : "fail",
      weight: 10,
      found: `Google's mobile speed score for this page is ${score} out of 100.${lcp}`,
      fix:
        score >= 90
          ? undefined
          : "Shrink large photos before uploading them (under 300 KB each), remove sliders, pop-ups and plugins you don't use, and turn on your host's caching. Slow pages lose visitors before they ever see your phone number.",
    });
  }

  // --- Trust and compliance -------------------------------------------------------------------

  const nmlsOnPage = [...text.matchAll(/NMLS[^0-9]{0,20}(\d{3,10})/gi)].map((m) => m[1]);
  const wantNmls = digitsOnly(ctx.nmlsId);
  const footerLine = suggestedFooterLine(ctx);
  const footerSnippet = footerLine ? { label: "Add to your footer", code: footerLine } : undefined;
  if (nmlsOnPage.length === 0) {
    add({
      id: "nmls",
      group: "trust",
      label: "NMLS ID on the page",
      status: "fail",
      weight: 8,
      found: "We couldn't find your NMLS ID on the page.",
      fix: "Show your NMLS ID (and your company's) in the footer of every page. Most state rules require it in your advertising, and borrowers look for it.",
      snippet: footerSnippet,
    });
  } else if (wantNmls && !nmlsOnPage.includes(wantNmls)) {
    add({
      id: "nmls",
      group: "trust",
      label: "NMLS ID on the page",
      status: "fail",
      weight: 8,
      found: `The page shows NMLS #${nmlsOnPage[0]}, but your profile's NMLS ID is ${wantNmls}.`,
      fix: "Check that the NMLS ID on your website is yours and matches your profile.",
      snippet: footerSnippet,
    });
  } else {
    add({ id: "nmls", group: "trust", label: "NMLS ID on the page", status: "pass", weight: 8, found: `Your NMLS ID ${wantNmls || nmlsOnPage[0]} is on the page.` });
  }

  const telLinks = findTags(bodyHtml, "a")
    .map((a) => a.href ?? "")
    .filter((href) => /^tel:/i.test(href))
    .map((href) => digitsOnly(href).replace(/^1(?=\d{10}$)/, ""));
  const pagePhones = new Set([
    ...[...text.matchAll(/(?:\+?1[\s.-]?)?\(?(\d{3})\)?[\s.-]?(\d{3})[\s.-]?(\d{4})\b/g)].map((m) => `${m[1]}${m[2]}${m[3]}`),
    ...telLinks,
  ]);
  const wantPhone = digitsOnly(ctx.phone);
  const telSnippet =
    wantPhone.length === 10 ? { label: "Tap-to-call link", code: `<a href="tel:+1${wantPhone}">${formatPhone(wantPhone)}</a>` } : undefined;
  if (pagePhones.size === 0) {
    add({
      id: "phone",
      group: "local",
      label: "Phone number borrowers can tap",
      status: "fail",
      weight: 6,
      found: "We couldn't find a phone number on the page.",
      fix: "Put your phone number near the top of the page as a tap-to-call link.",
      snippet: telSnippet,
    });
  } else if (wantPhone.length === 10 && !pagePhones.has(wantPhone)) {
    add({
      id: "phone",
      group: "local",
      label: "Phone number borrowers can tap",
      status: "warn",
      weight: 6,
      found: `The phone number on the page isn't the one in your profile (${formatPhone(wantPhone)}).`,
      fix: "Use the same phone number on your website, Google Business Profile and every listing. Google trusts details that match everywhere.",
      snippet: telSnippet,
    });
  } else if (telLinks.length === 0) {
    add({
      id: "phone",
      group: "local",
      label: "Phone number borrowers can tap",
      status: "warn",
      weight: 6,
      found: "Your phone number is on the page, but phones can't tap it to call.",
      fix: "Make the number a tap-to-call link.",
      snippet: telSnippet,
    });
  } else {
    add({ id: "phone", group: "local", label: "Phone number borrowers can tap", status: "pass", weight: 6, found: "Your phone number is on the page and phones can tap it to call." });
  }

  if (ctx.fullName) {
    const found = mentions(text, ctx.fullName) || mentions(title, ctx.fullName);
    add(
      found
        ? { id: "name", group: "local", label: "Your name matches your listings", status: "pass", weight: 4, found: `Your name, ${ctx.fullName}, is on the page.` }
        : {
            id: "name",
            group: "local",
            label: "Your name matches your listings",
            status: "warn",
            weight: 4,
            found: `We couldn't find your name as it appears in your profile (${ctx.fullName}).`,
            fix: "Write your name the same way on your website, Google Business Profile and listings.",
          },
    );
  }

  const ehFound = /equal\s+housing/i.test(text) || findTags(bodyHtml, "img").some((img) => /equal\s*housing/i.test(`${img.alt ?? ""} ${img.src ?? ""}`));
  add(
    ehFound
      ? { id: "equal-housing", group: "trust", label: "Equal Housing notice", status: "pass", weight: 3, found: "The Equal Housing notice is on the page." }
      : {
          id: "equal-housing",
          group: "trust",
          label: "Equal Housing notice",
          status: "warn",
          weight: 3,
          found: "We couldn't find the Equal Housing notice on the page.",
          fix: "Add “Equal Housing Opportunity” (or “Equal Housing Lender” if your company uses it) to your footer. Check your company's marketing rules for the exact wording.",
          snippet: footerSnippet,
        },
  );

  // --- Local search ---------------------------------------------------------------------------

  if (ctx.city) {
    const inTitle = mentions(title, ctx.city);
    const inH1 = h1s.some((h) => mentions(h, ctx.city!));
    const inText = mentions(text, ctx.city);
    const status: CheckStatus = inTitle && (inH1 || inText) ? "pass" : inText || inTitle || inH1 ? "warn" : "fail";
    add({
      id: "local-keywords",
      group: "local",
      label: `Mentions ${ctx.city}`,
      status,
      weight: 8,
      found:
        status === "pass"
          ? `Your page names ${ctx.city} in the title and on the page, which helps you show up for local searches.`
          : status === "warn"
            ? `Your page names ${ctx.city} only in some places.`
            : `Your page doesn't mention ${ctx.city}, so Google has a hard time knowing where you work.`,
      fix:
        status === "pass"
          ? undefined
          : `Name ${ctx.city} in your page title, your main headline and a sentence near the top, for example “Helping home buyers in ${placeName(ctx)} and nearby towns.” Write it naturally; don't repeat it over and over.`,
    });
  } else {
    add({ id: "local-keywords", group: "local", label: "Mentions your city", status: "skip", weight: 8, found: "Add your city to check whether your page mentions it." });
  }

  const nodes = jsonLdNodes(html);
  const types = nodes.flatMap(schemaTypes).map((t) => t.toLowerCase());
  const hasLocal = types.some((t) => LOCAL_SCHEMA_TYPES.has(t));
  const hasAny = types.length > 0;
  const schemaCode = suggestedSchema(ctx, finalUrl);
  const schemaSnippet = schemaCode ? { label: "Paste inside <head> (or your SEO plugin's schema box)", code: schemaCode } : undefined;
  add(
    hasLocal
      ? { id: "schema", group: "local", label: "Business details for Google (schema)", status: "pass", weight: 8, found: "Your page tells Google your business details in a format it reads (LocalBusiness schema)." }
      : {
          id: "schema",
          group: "local",
          label: "Business details for Google (schema)",
          status: hasAny ? "warn" : "fail",
          weight: 8,
          found: hasAny
            ? "Your page has some structured data, but not your local business details (name, phone, area, NMLS ID)."
            : "Your page doesn't give Google your business details in the format it reads (schema).",
          fix: "Paste the code below into your page. It tells Google your name, phone, area and NMLS ID in Google's own format. Then test it free at search.google.com/test/rich-results.",
          snippet: schemaSnippet,
        },
  );

  const hasFaq = types.includes("faqpage");
  add(
    hasFaq
      ? { id: "faq", group: "local", label: "Questions and answers (FAQ)", status: "pass", weight: 3, found: "Your page has a questions-and-answers section that search engines and AI assistants can read." }
      : {
          id: "faq",
          group: "local",
          label: "Questions and answers (FAQ)",
          status: "warn",
          weight: 3,
          found: "We didn't find a questions-and-answers (FAQ) section that search engines can read.",
          fix: "Add 4 to 6 questions borrowers ask you, such as “How much do I need for a down payment?”, each with a short honest answer. AI assistants and Google often quote these. No rates or promises.",
        },
  );

  const links = findTags(bodyHtml, "a").map((a) => a.href ?? "");
  const iframes = findTags(bodyHtml, "iframe").map((f) => f.src ?? "");
  const gbp = [...links, ...iframes].some((href) =>
    /(google\.[a-z.]+\/maps|maps\.google\.|maps\.app\.goo\.gl|g\.page\/|goo\.gl\/maps|business\.google\.com|search\.google\.com\/local|g\.co\/kgs|share\.google)/i.test(href),
  );
  add(
    gbp
      ? { id: "gbp", group: "local", label: "Link to your Google Business Profile", status: "pass", weight: 4, found: "Your page links to your Google Business Profile or map." }
      : {
          id: "gbp",
          group: "local",
          label: "Link to your Google Business Profile",
          status: "warn",
          weight: 4,
          found: "We didn't find a link to your Google Business Profile or a map.",
          fix: "Add a “Find me on Google” or “Read my reviews” link to your Google Business Profile. Get it from your profile's Share button. No profile yet? Start one from Free business listings in your YPN USA dashboard.",
        },
  );

  // --- Technical ------------------------------------------------------------------------------

  const images = findTags(bodyHtml, "img").filter((img) => !(img.width === "1" || img.height === "1"));
  if (images.length > 0) {
    const missing = images.filter((img) => !(img.alt ?? "").trim() && img.role !== "presentation" && img["aria-hidden"] !== "true");
    const share = (images.length - missing.length) / images.length;
    add({
      id: "alt-text",
      group: "technical",
      label: "Photo descriptions (alt text)",
      status: share >= 0.9 ? "pass" : share >= 0.5 ? "warn" : "fail",
      weight: 4,
      found:
        missing.length === 0
          ? `All ${images.length} images have a description.`
          : `${missing.length} of ${images.length} images have no description (alt text).`,
      fix:
        share >= 0.9
          ? undefined
          : "Give each photo a short description of what it shows, for example “Loan officer Maria Lopez with first-time buyers in Fresno”. Screen readers read it aloud and Google uses it for image search.",
    });
  }

  const canonical = findTags(head, "link").find((l) => (l.rel ?? "").toLowerCase().split(/\s+/).includes("canonical"))?.href;
  add(
    canonical
      ? { id: "canonical", group: "technical", label: "Preferred address (canonical)", status: "pass", weight: 3, found: "The page tells Google its preferred address." }
      : {
          id: "canonical",
          group: "technical",
          label: "Preferred address (canonical)",
          status: "warn",
          weight: 3,
          found: "The page doesn't tell Google its preferred address, so copies (with and without www) can compete.",
          fix: "Most SEO plugins add this for you once turned on. Or paste this into the page's <head>.",
          snippet: { label: "Paste inside <head>", code: `<link rel="canonical" href="${escapeHtml(finalUrl)}">` },
        },
  );

  const ogTitle = metaContent(head, "og:title");
  const ogImage = metaContent(head, "og:image");
  add(
    ogTitle && ogImage
      ? { id: "social", group: "technical", label: "Preview when shared", status: "pass", weight: 2, found: "Your page shows a title and picture when shared on Facebook, LinkedIn or by text." }
      : {
          id: "social",
          group: "technical",
          label: "Preview when shared",
          status: "warn",
          weight: 2,
          found: "When your page is shared by text or on social media, it may show no picture or the wrong title.",
          fix: "Set a share title and picture in your SEO plugin (often called “Social” or “Open Graph”), using your headshot or office photo.",
        },
  );

  const words = text.split(/\s+/).filter((w) => /\p{L}/u.test(w)).length;
  add({
    id: "content",
    group: "basics",
    label: "Enough helpful text",
    status: words >= 300 ? "pass" : words >= 150 ? "warn" : "fail",
    weight: 4,
    found: `The page has about ${words} words of text.`,
    fix:
      words >= 300
        ? undefined
        : "Add a few short paragraphs in your own words: who you help, the loan types you offer, the areas you serve and how to reach you. Pages with very little text rarely show up in search.",
  });

  const extras = input.extras;
  if (extras?.robotsTxt || extras?.sitemap) {
    const robotsBlocks = extras.robotsTxt?.blocksAll;
    const sitemapFound = extras.sitemap?.found;
    add({
      id: "crawl-files",
      group: "technical",
      label: "Sitemap and robots.txt",
      status: robotsBlocks ? "fail" : sitemapFound ? "pass" : "warn",
      weight: 4,
      found: robotsBlocks
        ? "Your robots.txt file tells all search engines to stay away from your whole site."
        : sitemapFound
          ? "Your site has a sitemap, which helps Google find all your pages."
          : "We couldn't find a sitemap, which helps Google find all your pages.",
      fix: robotsBlocks
        ? "Remove the “Disallow: /” line from robots.txt (in WordPress, untick “Discourage search engines” in Settings > Reading)."
        : sitemapFound
          ? undefined
          : "Turn on the sitemap in your SEO plugin or website builder, then submit it free in Google Search Console and Bing Webmaster Tools.",
    });
  }

  if (extras?.links) {
    const { checked, broken } = extras.links;
    if (checked > 0) {
      add({
        id: "broken-links",
        group: "technical",
        label: "Broken links",
        status: broken.length === 0 ? "pass" : broken.length <= 2 ? "warn" : "fail",
        weight: 6,
        found:
          broken.length === 0
            ? `We tested ${checked} links on the page and all of them work.`
            : `${broken.length} of the ${checked} links we tested don't work: ${broken
                .slice(0, 5)
                .map((b) => `${cut(b.url, 70)} (${b.status})`)
                .join(", ")}.`,
        fix: broken.length === 0 ? undefined : "Fix or remove these links. Broken links frustrate borrowers and make a site look abandoned.",
      });
    }
  }

  // Fails first, then warnings, then passes; heavier checks first within each.
  const order: Record<CheckStatus, number> = { fail: 0, warn: 1, pass: 2, skip: 3 };
  const sorted = [...checks].sort((a, b) => order[a.status] - order[b.status] || b.weight - a.weight);
  const score = scoreOf(sorted);
  const counts = { pass: 0, warn: 0, fail: 0, skip: 0 };
  for (const check of sorted) counts[check.status] += 1;
  return {
    url: input.requestedUrl,
    finalUrl,
    score,
    grade: score >= 85 ? "Strong" : score >= 60 ? "Good start" : "Needs work",
    checks: sorted,
    counts,
    page: {
      title: cut(title, 200),
      description: cut(description, 400),
      h1: cut(h1s[0] ?? "", 200),
      words,
      intro: firstParagraph(bodyHtml),
      ctas: callsToAction(bodyHtml),
    },
  };
}

/** The first paragraph with a real sentence in it (12+ words), cut to 400 characters. Short eyebrow lines are skipped. */
export function firstParagraph(bodyHtml: string): string | undefined {
  const main = stripNonContent(bodyHtml);
  for (const p of findElements(main, "p")) {
    const text = textOf(p.inner);
    if (text.split(/\s+/).length >= 12 && /[a-z]/i.test(text) && !/cookie|copyright|©|all rights reserved/i.test(text)) return cut(text, 400);
  }
  return undefined;
}

const CTA_WORDS = /\b(get|start|apply|call|book|schedule|contact|talk|see|check|find|request|claim|try|join|sign up|buy|refinance|pre-?qualif\w*|quote)\b/i;

/** Up to 4 short button or call-to-action link texts, buttons first, in page order. */
export function callsToAction(bodyHtml: string): string[] {
  const main = stripNonContent(bodyHtml);
  const found: string[] = [];
  const push = (raw: string) => {
    const text = cleanSpace(raw);
    if (text.length < 3 || text.length > 40 || found.includes(text)) return;
    found.push(text);
  };
  for (const button of findElements(main, "button")) {
    const text = textOf(button.inner);
    if (CTA_WORDS.test(text)) push(text);
  }
  for (const link of findElements(main, "a")) {
    const text = textOf(link.inner);
    const cls = link.attrs.class ?? "";
    if (CTA_WORDS.test(text) && (/btn|button|cta/i.test(cls) || text.split(" ").length <= 5)) push(text);
  }
  return found.slice(0, 4);
}

/** Internal links worth testing for the broken-link check: same site, http(s), no files or anchors. */
export function linkSample(html: string, pageUrl: string, limit = 15): string[] {
  const base = new URL(pageUrl);
  const seen = new Set<string>();
  const out: string[] = [];
  for (const a of findTags(stripNonContent(html), "a")) {
    const href = (a.href ?? "").trim();
    if (!href || /^(#|mailto:|tel:|sms:|javascript:)/i.test(href)) continue;
    let url: URL;
    try {
      url = new URL(href, base);
    } catch {
      continue;
    }
    if (url.protocol !== "http:" && url.protocol !== "https:") continue;
    if (url.hostname.replace(/^www\./, "") !== base.hostname.replace(/^www\./, "")) continue;
    if (/\.(pdf|jpe?g|png|gif|webp|svg|zip|mp4|mov|docx?|xlsx?)$/i.test(url.pathname)) continue;
    url.hash = "";
    const key = url.toString();
    if (key === base.toString() || seen.has(key)) continue;
    seen.add(key);
    out.push(key);
    if (out.length >= limit) break;
  }
  return out;
}
