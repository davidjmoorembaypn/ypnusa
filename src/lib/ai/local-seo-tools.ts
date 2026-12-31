import { areaProfile } from "@/lib/area-data";
import { readDb } from "@/lib/db";
import { buildListingPacks, nextListingPack, packFactsForUser, type ListingPack } from "@/lib/listing-packs";
import { LISTING_SITES, readLocalListings, saveLocalListings } from "@/lib/local-listings";
import { rateLimit } from "@/lib/rate-limit";
import { isLiveSubscription } from "@/lib/subscription-live";
import { resolveOfficerEntitlement } from "@/lib/entitlements";
import { PUBLIC_PRICING_TIERS } from "@/lib/pricing";
import { checkZipForViewer, nearbyOpenZips } from "@/lib/zip-availability";
import { cleanPlace, contextForUser, presentReport, readLastWebsiteCheck, saveWebsiteCheck, storedReport } from "@/lib/website-seo/officer";
import { runWebsiteCheck, WebsiteCheckError } from "@/lib/website-seo/run";
import type { LoanOfficerRecord } from "@/lib/types";
import type { AiToolCall, AiToolDefinition } from "./provider";

/**
 * Cerebro's local SEO and website tools for a signed-in loan officer. They read real data (the
 * officer's own website check, their listings checklist, their ZIP codes, public area data built
 * into the app) so Cerebro plans and writes from facts instead of guessing. Nothing here changes
 * a website or posts anywhere: the drafting tools in cerebro-tools.ts do the writing, and those
 * only make drafts.
 */

export interface LocalSeoContext {
  userId?: string;
  userEmail?: string;
  paidPlan?: boolean;
}

/** Same limits as the website check on the dashboard (src/app/api/website-seo/route.ts). */
const FREE_DAILY_CHECKS = 3;
const PAID_HOURLY_CHECKS = 15;
/** Failing and warning checks returned to the model, most important first. */
const MAX_ISSUES = 8;

export const REVIEW_MY_WEBSITE_TOOL: AiToolDefinition = {
  name: "review_my_website",
  description:
    "Read the loan officer's own website SEO check: score, and what fails or needs work, most important first, each with the fix. Uses their last saved check. Pass url to run a fresh check (it only reads the public page). Call this before suggesting website or local SEO changes, so advice is based on their real site.",
  inputSchema: {
    type: "object",
    properties: {
      url: { type: "string", description: "Their website address, only when they gave one or asked for a fresh check." },
      city: { type: "string", description: "The city they want to rank in, if they said." },
      state: { type: "string", description: "Two-letter state code." },
    },
    additionalProperties: false,
  },
};

export const GET_ZIP_MARKET_FACTS_TOOL: AiToolDefinition = {
  name: "get_zip_market_facts",
  description:
    "Public facts about a ZIP code's area from census data built into YPN USA: county, state, owner and renter households, how many people moved in the past year, and county population change compared with the US. Use these facts to write local page copy and Google Business Profile posts that are specific to the area. Never invent local facts beyond what this returns.",
  inputSchema: {
    type: "object",
    properties: { zip: { type: "string", description: "Five-digit ZIP code." } },
    required: ["zip"],
    additionalProperties: false,
  },
};

export const PLAN_LOCAL_SEO_TOOL: AiToolDefinition = {
  name: "plan_local_seo",
  description:
    "Build the loan officer's local SEO plan from their real setup: website check, Google Business Profile and other listings, review link, public profile page, ZIP codes and licenses. Returns the steps still open, most important first, each saying which Cerebro tool can do it or what the officer must do themselves. Call this first when they ask to rank locally, get found on Google, or 'do my SEO', then work through the steps with them.",
  inputSchema: {
    type: "object",
    properties: { zip: { type: "string", description: "A ZIP code to focus on, if they named one." } },
    additionalProperties: false,
  },
};

export const GET_LISTING_PACK_TOOL: AiToolDefinition = {
  name: "get_listing_pack",
  description:
    "Do the loan officer's free business listings for them (Google Business Profile, Bing, Apple, Data Axle, Foursquare, Yelp, Facebook). Returns Cerebro's filled-in answers for one site, in the order its sign-up form asks, with NMLS and Equal Housing wording in, plus the only steps the officer must do themselves (sign in with their own account, enter the site's code). Without site, returns the next site to do and how many are left. Give them the answers and their steps, one site at a time; they also see every answer, with Copy buttons, on the Local listings page (/dashboard/listings). When they say they finished a site, call mark_listing_done.",
  inputSchema: {
    type: "object",
    properties: {
      site: { type: "string", enum: LISTING_SITES.map((site) => site.id), description: "One site id. Leave out for the next site to do." },
    },
    additionalProperties: false,
  },
};

export const MARK_LISTING_DONE_TOOL: AiToolDefinition = {
  name: "mark_listing_done",
  description:
    "Tick a free listing site as done on the officer's Local listings checklist, only after they tell you they finished it (or set done false to untick it). Returns the next site to do.",
  inputSchema: {
    type: "object",
    properties: {
      site: { type: "string", enum: LISTING_SITES.map((site) => site.id) },
      done: { type: "boolean", description: "Defaults to true." },
    },
    required: ["site"],
    additionalProperties: false,
  },
};

export const BUILD_ZIP_GROWTH_PLAN_TOOL: AiToolDefinition = {
  name: "build_zip_growth_plan",
  description:
    "Build the loan officer's growth plan for one ZIP code from live data: whether the ZIP code is theirs, open or held by someone else (from the paid ledger), open ZIP codes nearby, public facts about the area, their plan, their borrower leads there in the last 90 days, and the next steps in order, each naming the Cerebro tool that does it. Call this when they ask how to grow in a ZIP code, which ZIP code to add next, or for a 'ZIP growth plan'. Never promise leads, rankings or closed loans.",
  inputSchema: {
    type: "object",
    properties: { zip: { type: "string", pattern: "^\\d{5}$", description: "Five-digit ZIP code. Leave out for their own ZIP code." } },
    additionalProperties: false,
  },
};

export const LOCAL_SEO_TOOLS: AiToolDefinition[] = [
  PLAN_LOCAL_SEO_TOOL,
  BUILD_ZIP_GROWTH_PLAN_TOOL,
  REVIEW_MY_WEBSITE_TOOL,
  GET_ZIP_MARKET_FACTS_TOOL,
  GET_LISTING_PACK_TOOL,
  MARK_LISTING_DONE_TOOL,
];
export const LOCAL_SEO_TOOL_NAMES: ReadonlySet<string> = new Set(LOCAL_SEO_TOOLS.map((tool) => tool.name));

function officerFor(ctx: LocalSeoContext): LoanOfficerRecord | undefined {
  const email = ctx.userEmail?.trim().toLowerCase();
  if (!email) return undefined;
  return readDb().loanOfficers.find((officer) => officer.email.trim().toLowerCase() === email);
}

/** The ZIP codes locked to this officer by a live paid plan. */
function ownedZips(ctx: LocalSeoContext, officer: LoanOfficerRecord | undefined): string[] {
  const email = ctx.userEmail?.trim().toLowerCase();
  if (!email) return [];
  const zips = readDb()
    .revenueSubscriptions.filter(
      (sub) =>
        (sub.ownerEmail?.trim().toLowerCase() === email || (officer && sub.ownerLoId === officer.id)) &&
        sub.status !== "cancelled" &&
        isLiveSubscription(sub),
    )
    .flatMap((sub) => sub.claimedZips ?? []);
  return [...new Set(zips)];
}

const ORDER = { fail: 0, warn: 1, pass: 2, skip: 3 } as const;

function summarizeReport(report: ReturnType<typeof presentReport>) {
  const issues = report.checks
    .filter((check) => check.status === "fail" || check.status === "warn")
    .sort((a, b) => ORDER[a.status] - ORDER[b.status] || b.weight - a.weight)
    .slice(0, MAX_ISSUES)
    .map((check) => ({
      check: check.label,
      status: check.status,
      found: check.found,
      fix: check.fix ?? "",
      ...(check.snippet ? { pasteReadyFix: check.snippet } : {}),
      ...(check.snippetLocked ? { pasteReadyFixOnPaidPlan: true } : {}),
    }));
  return {
    url: report.finalUrl || report.url,
    score: report.score,
    grade: report.grade,
    checkedAt: report.checkedAt,
    counts: report.counts,
    page: report.page,
    issues,
  };
}

async function reviewMyWebsite(call: AiToolCall, ctx: LocalSeoContext): Promise<string> {
  if (!ctx.userId) return JSON.stringify({ error: "not_signed_in" });
  const input = call.input as { url?: unknown; city?: unknown; state?: unknown };
  const paid = ctx.paidPlan === true;
  const url = typeof input.url === "string" ? input.url.trim() : "";
  const last = readLastWebsiteCheck(ctx.userId);
  const lastReport = storedReport(last);

  if (!url) {
    if (!last || !lastReport) {
      return JSON.stringify({
        error: "no_check_yet",
        next: "Ask for their website address and call review_my_website again with url, or point them to Website SEO in the dashboard.",
      });
    }
    return JSON.stringify({ source: "last_saved_check", ...summarizeReport(presentReport(lastReport, paid, last.checkedAt)) });
  }

  const limited = paid
    ? rateLimit(`website-seo:${ctx.userId}`, PAID_HOURLY_CHECKS, 60 * 60_000)
    : rateLimit(`website-seo-free:${ctx.userId}`, FREE_DAILY_CHECKS, 24 * 60 * 60_000);
  if (!limited.ok) {
    return JSON.stringify({
      error: "check_limit",
      message: paid ? "Too many checks this hour; try again later." : `The Free plan includes ${FREE_DAILY_CHECKS} website checks a day.`,
      ...(lastReport && last ? { lastSavedCheck: summarizeReport(presentReport(lastReport, paid, last.checkedAt)) } : {}),
    });
  }
  const place = cleanPlace(input.city, input.state);
  try {
    const report = await runWebsiteCheck(url, { mode: "full", context: contextForUser(ctx.userId, place) });
    const saved = saveWebsiteCheck(ctx.userId, { url: report.url, city: place.city, state: place.state, report, email: ctx.userEmail });
    return JSON.stringify({ source: "fresh_check", ...summarizeReport(presentReport(report, paid, saved.checkedAt)) });
  } catch (error) {
    if (error instanceof WebsiteCheckError) return JSON.stringify({ error: "check_failed", message: error.message });
    throw error;
  }
}

function pct(value: number | null | undefined): string | null {
  return typeof value === "number" && Number.isFinite(value) ? `${Math.round(value * 100)}%` : null;
}

function getZipMarketFacts(call: AiToolCall): string {
  const zip = typeof (call.input as { zip?: unknown }).zip === "string" ? (call.input as { zip: string }).zip.trim() : "";
  if (!/^\d{5}$/.test(zip)) return JSON.stringify({ error: "invalid_zip", message: "Give a five-digit ZIP code." });
  const area = areaProfile(zip);
  if (!area.has.county && !area.has.households) return JSON.stringify({ zip, error: "no_data", message: "No public data for this ZIP code." });
  const netMigration = area.rates.netMigration;
  return JSON.stringify({
    zip,
    county: area.county?.name ?? area.countyName,
    state: area.state?.name ?? null,
    countyPopulation: area.county?.population ?? null,
    households: area.households
      ? { owners: area.households.owner, renters: area.households.renter, ownerShare: pct(area.households.ownerShare), renterShare: pct(area.households.renterShare) }
      : null,
    movedInPastYear: pct(area.mobilityRate),
    countyNetMovePer1000: netMigration,
    usNetMovePer1000: area.national.netMigration,
    source: "US Census Bureau public data, built into YPN USA. Say 'about' with these figures; they are estimates.",
  });
}

interface PlanStep {
  step: string;
  why: string;
  /** The Cerebro tool that does it, or "officer" when only they can. */
  doneBy: string;
}

function planLocalSeo(call: AiToolCall, ctx: LocalSeoContext): string {
  if (!ctx.userId) return JSON.stringify({ error: "not_signed_in" });
  const officer = officerFor(ctx);
  const listings = readLocalListings(ctx.userId);
  const done = new Set(listings?.done ?? []);
  const last = readLastWebsiteCheck(ctx.userId);
  const zips = ownedZips(ctx, officer);
  const focusZip = typeof (call.input as { zip?: unknown }).zip === "string" ? (call.input as { zip: string }).zip.trim() : zips[0];
  const steps: PlanStep[] = [];

  if (!officer?.nmlsId || !(officer.licenses ?? []).length) {
    steps.push({ step: "Finish your profile: NMLS ID and the states you're licensed in", why: "Every page, listing and post must show your NMLS ID, and local pages only go to states you're licensed in.", doneBy: "officer (dashboard profile)" });
  }
  if (!done.has("google")) {
    steps.push({ step: "Claim and verify your Google Business Profile", why: "It decides whether you show on Google Maps and the local results, the biggest local ranking factor.", doneBy: "get_listing_pack site google (Cerebro fills in every answer; the officer signs in and enters Google's code)" });
  }
  if (!listings?.address) {
    steps.push({ step: "Add your business address, or mark yourself as a service-area business", why: "Your name, address and phone must match everywhere you're listed.", doneBy: "officer (Local listings page)" });
  }
  if (!last) {
    steps.push({ step: "Check your website", why: "Finds missing titles, local details, speed and broken links before you build more pages.", doneBy: "review_my_website with their website address" });
  } else if (last.score < 80) {
    steps.push({ step: `Fix your website's top issues (score ${last.score}/100)`, why: "Page title, local details and speed problems hold back every other step.", doneBy: "review_my_website, then run_website_autopilot pageType seo" });
  }
  if (!officer?.publicSlug) {
    steps.push({ step: "Publish your YPN USA profile page", why: "A page that names your area and NMLS ID, linked from your listings.", doneBy: "officer (save the profile); Cerebro improves it with run_website_autopilot pageType profile" });
  }
  if (focusZip) {
    steps.push({ step: `Build a page for ZIP code ${focusZip}`, why: "One page per area, with facts specific to it, ranks better than a single page for everywhere.", doneBy: `get_zip_market_facts for ${focusZip}, then draft_landing_page` });
  } else {
    steps.push({ step: "Pick the ZIP code or city you most want to be found in", why: "Local pages and posts need one area to focus on.", doneBy: "officer" });
  }
  if (!officer?.reviewUrl) {
    steps.push({ step: "Save your review link so Cerebro asks closed borrowers for reviews", why: "Steady new Google reviews are a top local ranking factor.", doneBy: "officer (Borrowers page, Your review page)" });
  }
  const otherListings = LISTING_SITES.filter((site) => site.id !== "google" && !done.has(site.id)).map((site) => site.name);
  if (otherListings.length) {
    steps.push({ step: `List yourself on ${otherListings.join(", ")}`, why: "Matching listings on trusted directories back up your Google profile.", doneBy: "get_listing_pack, one site at a time (Cerebro fills in every answer; the officer signs in and verifies)" });
  }
  steps.push({ step: "Post on your Google Business Profile every week", why: "Fresh posts about your area keep the profile active.", doneBy: "draft_marketing_content kind gmb_post (the officer posts it)" });

  return JSON.stringify({
    zipCodes: zips,
    focusZip: focusZip ?? null,
    listingsDone: [...done].filter((id) => LISTING_SITES.some((site) => site.id === id)).length,
    listingsTotal: LISTING_SITES.length,
    websiteScore: last?.score ?? null,
    steps,
    note: "Work through the steps in order. Offer to do the next step that Cerebro can do right now.",
  });
}

const GROWTH_LOOKBACK_MS = 90 * 24 * 60 * 60 * 1000;

function buildZipGrowthPlan(call: AiToolCall, ctx: LocalSeoContext): string {
  const email = ctx.userEmail?.trim().toLowerCase();
  if (!ctx.userId || !email) return JSON.stringify({ error: "not_signed_in" });
  const officer = officerFor(ctx);
  const zips = ownedZips(ctx, officer);
  const asked = typeof (call.input as { zip?: unknown }).zip === "string" ? (call.input as { zip: string }).zip.trim() : "";
  const zip = asked || zips[0];
  if (!zip) {
    return JSON.stringify({ error: "no_zip", message: "They hold no ZIP code yet. Ask which five-digit ZIP code they want to grow in, then call this again with it." });
  }
  const availability = checkZipForViewer({ email }, zip);
  if (!availability.valid) return JSON.stringify({ zip, error: "invalid_zip", message: "That is not a U.S. ZIP code YPN USA can lock." });

  const status = availability.yours ? "yours" : availability.available ? "open" : "held_by_another_officer";
  const entitlement = officer ? resolveOfficerEntitlement(officer) : { tier: "free" as const };
  const plan = PUBLIC_PRICING_TIERS.find((tier) => tier.id === entitlement.tier)?.name ?? "Free";
  const area = areaProfile(zip);
  const since = Date.now() - GROWTH_LOOKBACK_MS;
  const leadsHere = officer
    ? readDb().borrowerLeads.filter((lead) => lead.assignedLoId === officer.id && lead.answers.zip?.trim() === zip && Date.parse(lead.createdAt) >= since).length
    : 0;
  const nearbyOpen = nearbyOpenZips(zip).filter((candidate) => !zips.includes(candidate));

  const steps: PlanStep[] = [];
  if (status === "held_by_another_officer") {
    steps.push({
      step: nearbyOpen.length ? `Pick an open ZIP code nearby instead: ${nearbyOpen.join(", ")}` : "Pick a different ZIP code: this one is held and none nearby is known to be open",
      why: "Only one loan officer holds a ZIP code at a time, and this one is taken.",
      doneBy: "check_territory_availability for the one they choose",
    });
  } else {
    if (status === "open") {
      steps.push({ step: `Lock ZIP code ${zip}`, why: "It is open now. It locks at the first payment on a paid plan; a free account or a trial does not hold it.", doneBy: "officer (pricing page); get_pricing for the exact plans" });
    }
    if (!officer?.nmlsId || !(officer.licenses ?? []).length) {
      steps.push({ step: "Finish your profile: NMLS ID and the states you're licensed in", why: "Cerebro only emails borrowers in states you list a license for, and every message carries your NMLS ID.", doneBy: "officer (dashboard profile)" });
    }
    steps.push({ step: `Get found in ${zip} on Google`, why: "Most borrowers start with a local search.", doneBy: "plan_local_seo with this ZIP code, then its steps in order" });
    steps.push({ step: `Publish a page about ${zip} built on the area's real figures`, why: "A page specific to the area gives borrowers there a reason to contact you.", doneBy: `get_zip_market_facts for ${zip}, then draft_landing_page` });
    steps.push({ step: "Post about the area every week", why: "Regular local posts keep your Google profile and social pages active.", doneBy: "draft_marketing_content kind gmb_post or social_post (the officer posts it)" });
    steps.push({ step: "Team up with a local real estate agent", why: "Agents meet buyers before they pick a lender.", doneBy: "draft_marketing_content kind realtor_co_marketing" });
    steps.push({
      step: leadsHere ? `Work the ${leadsHere} borrower lead${leadsHere === 1 ? "" : "s"} from ${zip} in the last 90 days` : "Answer every new lead the same day",
      why: "Speed of reply decides who the borrower talks to first.",
      doneBy: "todays_leads, then work_my_leads (Cerebro's follow-ups go out on their own in live reply mode)",
    });
    if (nearbyOpen.length) {
      steps.push({ step: `Consider adding a neighboring ZIP code: ${nearbyOpen.join(", ")}`, why: "These are open right now; availability is checked again before any payment.", doneBy: "check_territory_availability, then the officer adds it on the pricing page" });
    }
  }

  return JSON.stringify({
    zip,
    status,
    yourZipCodes: zips,
    plan,
    nearbyOpenZipCodes: nearbyOpen,
    leadsFromThisZipLast90Days: leadsHere,
    area:
      area.has.county || area.has.households
        ? {
            county: area.county?.name ?? area.countyName,
            state: area.state?.name ?? null,
            ownerHouseholds: area.households?.owner ?? null,
            renterHouseholds: area.households?.renter ?? null,
            renterShare: pct(area.households?.renterShare),
            movedInPastYear: pct(area.mobilityRate),
            source: "US Census Bureau public data, built into YPN USA. Say 'about' with these figures; they are estimates.",
          }
        : null,
    steps,
    note: "Give the steps in order and offer to do the first one Cerebro can do now. These are actions, not results: never promise leads, rankings or closed loans.",
  });
}

function packSummary(pack: ListingPack) {
  return {
    site: pack.siteId,
    name: pack.siteName,
    openUrl: pack.url,
    minutes: pack.minutes,
    answers: pack.fields,
    officerDoesOnly: pack.yourPart,
    ifStuck: pack.help,
    ...(pack.cerebroNote ? { note: pack.cerebroNote } : {}),
    ...(pack.optional ? { optional: true } : {}),
    done: pack.done,
  };
}

function listingProgress(packs: ListingPack[]) {
  const next = nextListingPack(packs);
  return {
    done: packs.filter((pack) => pack.done).length,
    total: packs.length,
    next: next ? { site: next.siteId, name: next.siteName, minutes: next.minutes } : null,
    page: "/dashboard/listings",
  };
}

function getListingPack(call: AiToolCall, ctx: LocalSeoContext): string {
  if (!ctx.userId) return JSON.stringify({ error: "not_signed_in" });
  const record = readLocalListings(ctx.userId);
  const facts = packFactsForUser(ctx.userId, record);
  if (!facts) {
    return JSON.stringify({ error: "profile_incomplete", next: "Ask them to add their name, NMLS ID and phone in their profile (/onboarding?step=profile); every listing uses them." });
  }
  const packs = buildListingPacks(facts, record?.done ?? []);
  const wanted = (call.input as { site?: unknown }).site;
  const pack = typeof wanted === "string" ? packs.find((item) => item.siteId === wanted) : nextListingPack(packs);
  const progress = listingProgress(packs);
  if (!pack) return JSON.stringify({ allDone: true, ...progress });
  return JSON.stringify({
    ...packSummary(pack),
    progress,
    ...(facts.address ? {} : { needsAddress: "Ask for their business address and whether they work from home, then have them save it at the top of the Local listings page." }),
    rule: "Never say you signed up, submitted or published a listing: the officer signs in and verifies on each site.",
  });
}

function markListingDone(call: AiToolCall, ctx: LocalSeoContext): string {
  if (!ctx.userId) return JSON.stringify({ error: "not_signed_in" });
  const input = call.input as { site?: unknown; done?: unknown };
  const site = LISTING_SITES.find((item) => item.id === input.site);
  if (!site) return JSON.stringify({ error: "unknown_site", sites: LISTING_SITES.map((item) => item.id) });
  const record = readLocalListings(ctx.userId);
  const current = new Set(record?.done ?? []);
  if (input.done === false) current.delete(site.id);
  else current.add(site.id);
  const saved = saveLocalListings(ctx.userId, { done: [...current] });
  const facts = packFactsForUser(ctx.userId, saved);
  const packs = facts ? buildListingPacks(facts, saved.done) : [];
  return JSON.stringify({ ok: true, site: site.id, done: saved.done.includes(site.id), ...(packs.length ? { progress: listingProgress(packs) } : {}) });
}

/** Runs one local SEO tool. Never throws; errors come back as { error }. */
export async function executeLocalSeoTool(call: AiToolCall, ctx: LocalSeoContext): Promise<string> {
  try {
    switch (call.toolName) {
      case "review_my_website":
        return await reviewMyWebsite(call, ctx);
      case "get_zip_market_facts":
        return getZipMarketFacts(call);
      case "plan_local_seo":
        return planLocalSeo(call, ctx);
      case "build_zip_growth_plan":
        return buildZipGrowthPlan(call, ctx);
      case "get_listing_pack":
        return getListingPack(call, ctx);
      case "mark_listing_done":
        return markListingDone(call, ctx);
      default:
        return JSON.stringify({ error: "unknown_tool" });
    }
  } catch (error) {
    console.error("[local-seo-tools] failed", call.toolName, error instanceof Error ? error.message : error);
    return JSON.stringify({ error: "tool_failed" });
  }
}
