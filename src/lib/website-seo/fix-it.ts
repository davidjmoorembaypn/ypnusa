import { checkMarketingCompliance } from "@/lib/ai/marketing-compliance";
import { getAiProvider, type AiProvider } from "@/lib/ai/provider";
import {
  suggestedDescription,
  suggestedFooterLine,
  suggestedSchema,
  suggestedTitle,
  type OfficerSiteContext,
  type SeoReport,
} from "./analyze";
import { FIX_FOR_CHECK, type FixKind } from "./fix-kinds";

export { FIX_FOR_CHECK, FREE_FIX_KINDS, type FixKind } from "./fix-kinds";

/**
 * "Fix it for me": ready-to-copy fixes for one problem the website check found.
 *
 * Cerebro (the site's AI provider) writes the wording ones (page title, description, headline,
 * an intro paragraph and FAQ answers) from the officer's own details and what the page says now.
 * Every draft passes the same mortgage-advertising checks as Cerebro's other marketing copy and
 * a length check; a draft that fails goes back once with the problems, and if it still fails, or
 * no AI provider is set up, the officer gets the written-by-rule version. Code fixes (business
 * schema, footer line, tap-to-call) are always built by rule, so they are always valid.
 */

export interface FixOption {
  label: string;
  code: string;
}

export interface FixResult {
  checkId: string;
  kind: FixKind;
  /** "cerebro" when written by the AI, "rule" when built by the server. */
  source: "cerebro" | "rule";
  /** Where to paste it, in plain words. */
  where: string;
  options: FixOption[];
}

export class FixUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "FixUnavailableError";
  }
}

export const FIX_WHERE: Record<FixKind, string> = {
  title:
    "Pick one and paste it as your home page's title. In WordPress it's the “SEO title” box from Yoast or Rank Math; in Wix, Squarespace and GoDaddy it's under the page's SEO settings.",
  description:
    "Pick one and paste it as your home page's meta description, in the same SEO settings as the title.",
  h1: "Pick one and use it as the big headline at the top of your home page, set as “Heading 1”.",
  intro: "Paste this near the top of your home page, under the main headline. Edit any words so it sounds like you.",
  faq: "Add these to your home page as a “Questions” section, then paste the code into the page's <head> (or an SEO plugin's schema box) so Google can read them.",
  schema: "Paste this into your home page's <head>, or your SEO plugin's custom schema box. Then test it free at search.google.com/test/rich-results.",
  footer: "Add this to your website's footer so it shows on every page.",
  phone: "Put this tap-to-call link near the top of your page, where your phone number shows.",
};

function placeName(ctx: OfficerSiteContext): string {
  if (ctx.city && ctx.state) return `${ctx.city}, ${ctx.state}`;
  return ctx.city ?? ctx.state ?? "";
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/** Plain, compliant FAQ answers, used when Cerebro isn't available. */
function ruleFaq(ctx: OfficerSiteContext): { q: string; a: string }[] {
  const place = ctx.city ? ` in ${placeName(ctx)}` : "";
  return [
    {
      q: "How do I get started with a home loan?",
      a: `Reach out by phone or through this website. We'll talk about your goals, your budget and the documents you'll need, then look at loan options that could fit.`,
    },
    {
      q: "How much do I need for a down payment?",
      a: "It depends on the loan program and your situation. Some programs allow a smaller down payment than many people expect. Ask and we'll go over the options you may qualify for.",
    },
    {
      q: "What documents will I need?",
      a: "Usually recent pay stubs, W-2s or tax returns, bank statements and a photo ID. Self-employed borrowers may need a little more. We'll give you a list for your situation.",
    },
    {
      q: "Can I refinance my current mortgage?",
      a: "Possibly. Whether a refinance makes sense depends on your current loan, your goals and today's market. We can review it with you at no obligation.",
    },
    {
      q: `Do you help home buyers${place}?`,
      a: `Yes. We help home buyers and homeowners${place} and nearby areas with purchase and refinance loans.`,
    },
  ];
}

function faqSchema(items: { q: string; a: string }[]): string {
  const json = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items.map((item) => ({ "@type": "Question", name: item.q, acceptedAnswer: { "@type": "Answer", text: item.a } })),
  };
  return `<script type="application/ld+json">\n${JSON.stringify(json, null, 2).replace(/</g, "\\u003c")}\n</script>`;
}

function faqText(items: { q: string; a: string }[]): string {
  return items.map((item) => `${item.q}\n${item.a}`).join("\n\n");
}

function ruleIntro(ctx: OfficerSiteContext): string {
  const name = ctx.fullName ?? "I";
  const at = ctx.company ? ` with ${ctx.company}` : "";
  const place = ctx.city ? placeName(ctx) : "your area";
  const opener = ctx.fullName ? `${name} is a mortgage loan officer${at} helping home buyers and homeowners in ${place} and nearby towns.` : `We help home buyers and homeowners in ${place} and nearby towns.`;
  return `${opener} Whether you're buying your first home, moving up or looking at a refinance, you'll get clear answers, a plan that fits your budget and updates at every step. Call or send a message to talk about your goals.`;
}

export function ruleOptions(kind: FixKind, ctx: OfficerSiteContext, pageUrl: string): FixOption[] {
  switch (kind) {
    case "title": {
      const t = suggestedTitle(ctx);
      const alt = ctx.city && ctx.fullName ? `${ctx.city} Mortgage Loan Officer | ${ctx.fullName}` : undefined;
      return [t, alt].filter((x): x is string => Boolean(x) && x!.length <= 65).map((code, i) => ({ label: `Option ${i + 1}`, code }));
    }
    case "description": {
      const d = suggestedDescription(ctx);
      return d ? [{ label: "Option 1", code: d }] : [];
    }
    case "h1":
      return ctx.city
        ? [
            { label: "Option 1", code: `Mortgage Loan Officer in ${placeName(ctx)}` },
            { label: "Option 2", code: `Home Loans in ${ctx.city} and Nearby Towns` },
          ]
        : [{ label: "Option 1", code: "Mortgage Loan Officer for Home Buyers and Homeowners" }];
    case "intro":
      return [{ label: "Intro paragraph", code: ruleIntro(ctx) }];
    case "faq": {
      const items = ruleFaq(ctx);
      return [
        { label: "Questions and answers for your page", code: faqText(items) },
        { label: "Code so Google can read them", code: faqSchema(items) },
      ];
    }
    case "schema": {
      const code = suggestedSchema(ctx, pageUrl);
      return code ? [{ label: "Business code for Google", code }] : [];
    }
    case "footer": {
      const line = suggestedFooterLine(ctx);
      return line ? [{ label: "Footer text", code: line }] : [];
    }
    case "phone": {
      const digits = (ctx.phone ?? "").replace(/\D/g, "");
      if (digits.length !== 10) return [];
      const shown = `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`;
      return [{ label: "Tap-to-call link", code: `<a href="tel:+1${digits}">${escapeHtml(shown)}</a>` }];
    }
  }
}

/** Kinds Cerebro writes; the rest are built by rule. */
const AI_KINDS: ReadonlySet<FixKind> = new Set(["title", "description", "h1", "intro", "faq"]);

const LIMITS: Partial<Record<FixKind, { min: number; max: number }>> = {
  title: { min: 25, max: 62 },
  description: { min: 110, max: 160 },
  h1: { min: 10, max: 70 },
  intro: { min: 250, max: 1000 },
};

function systemPrompt(kind: FixKind, ctx: OfficerSiteContext, report: SeoReport): string {
  const facts = [
    ctx.fullName ? `Name: ${ctx.fullName}` : "",
    ctx.company ? `Company: ${ctx.company}` : "",
    ctx.city ? `City: ${placeName(ctx)}` : ctx.state ? `State: ${ctx.state}` : "",
  ]
    .filter(Boolean)
    .join("\n");
  const page = report.page;
  const current = page
    ? `What the page says now:\nTitle: ${page.title || "(none)"}\nDescription: ${page.description || "(none)"}\nMain headline: ${page.h1 || "(none)"}`
    : "";
  const task: Record<string, string> = {
    title: "Write 3 different page titles for the loan officer's home page. Each 40 to 60 characters, with their name or company, the words mortgage or home loans, and their city. One per line, nothing else.",
    description:
      "Write 3 different meta descriptions for the home page. Each 120 to 155 characters: who they help, where, and an invitation to call or reach out. One per line, nothing else.",
    h1: "Write 3 different main headlines (H1) for the home page. Each under 60 characters, saying what they do and where. One per line, nothing else.",
    intro:
      "Write one intro paragraph of 60 to 110 words for the top of the home page, in the third person if a name is given, naming the city naturally once or twice. Plain text only, no heading.",
    faq: "Write 5 questions home buyers in their area ask a loan officer, each with an honest answer of 1 to 3 sentences. Format exactly:\nQ: question\nA: answer\n(blank line between pairs). Nothing else.",
  };
  return [
    "You are Cerebro, YPN USA's marketing assistant, writing website copy for a licensed mortgage loan officer.",
    "Rules: no interest rates, APRs, percentages, payment or down-payment amounts; no guarantees, approval or closing timelines; no 'best' or 'lowest' or '#1' claims; no urgency; no years in business, loan counts, reviews or awards; do not write any NMLS number. Use only the facts below. Plain US English.",
    facts,
    current,
    task[kind],
  ]
    .filter(Boolean)
    .join("\n\n");
}

function parseLines(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, "").replace(/^["“]|["”]$/g, "").trim())
    .filter(Boolean);
}

function parseFaq(text: string): { q: string; a: string }[] {
  const items: { q: string; a: string }[] = [];
  const re = /Q:\s*([\s\S]+?)\n\s*A:\s*([\s\S]+?)(?=\n\s*Q:|$)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text.trim()))) {
    const q = m[1].replace(/\s+/g, " ").trim();
    const a = m[2].replace(/\s+/g, " ").trim();
    if (q.length >= 8 && q.length <= 160 && a.length >= 20 && a.length <= 600) items.push({ q, a });
  }
  return items.slice(0, 6);
}

/** Checks Cerebro's draft. Returns the options when good, or the problems to send back. */
export function validateAiFix(kind: FixKind, text: string, nmlsId?: string): { options?: FixOption[]; problems: string[] } {
  if (kind === "faq") {
    const items = parseFaq(text);
    if (items.length < 4) return { problems: ["Use exactly the Q: and A: format with 5 pairs."] };
    const problems = checkMarketingCompliance({ fields: { faq: faqText(items) }, nmlsId });
    if (problems.length) return { problems };
    return {
      problems: [],
      options: [
        { label: "Questions and answers for your page", code: faqText(items) },
        { label: "Code so Google can read them", code: faqSchema(items) },
      ],
    };
  }
  const limit = LIMITS[kind]!;
  const lines = kind === "intro" ? [text.replace(/\s+/g, " ").trim()] : parseLines(text);
  const good = lines.filter((line) => line.length >= limit.min && line.length <= limit.max && !/<|>|https?:/i.test(line));
  const problems = checkMarketingCompliance({ fields: Object.fromEntries(good.map((line, i) => [`option ${i + 1}`, line])), nmlsId });
  if (good.length === 0) return { problems: [`Each one must be ${limit.min} to ${limit.max} characters.`] };
  if (problems.length) return { problems };
  const unique = [...new Set(good)].slice(0, 3);
  return { problems: [], options: unique.map((code, i) => ({ label: kind === "intro" ? "Intro paragraph" : `Option ${i + 1}`, code })) };
}

export async function fixItForMe(input: {
  checkId: string;
  report: SeoReport;
  context: OfficerSiteContext;
  provider?: AiProvider | null;
}): Promise<FixResult> {
  const kind = FIX_FOR_CHECK[input.checkId];
  if (!kind) throw new FixUnavailableError("There's no ready-made fix for this one. Ask Cerebro below to walk you through it.");
  const ctx = input.context;
  const pageUrl = input.report.finalUrl;
  const base = { checkId: input.checkId, kind, where: FIX_WHERE[kind] };

  const provider = input.provider === undefined ? getAiProvider() : input.provider;
  if (AI_KINDS.has(kind) && provider) {
    const system = systemPrompt(kind, ctx, input.report);
    let request = "Write it now.";
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        const result = await provider.generate({
          system,
          messages: [{ role: "user", content: request }],
          maxTokens: kind === "faq" ? 1200 : 500,
          timeoutMs: 25_000,
          toolChoice: "none",
        });
        const checked = validateAiFix(kind, result.text, ctx.nmlsId);
        if (checked.options && checked.options.length) return { ...base, source: "cerebro", options: checked.options };
        request = `Rewrite it and fix these problems:\n- ${checked.problems.join("\n- ")}`;
      } catch (error) {
        console.error("[website-seo] fix-it draft failed", error instanceof Error ? error.message : error);
        break;
      }
    }
  }

  const options = ruleOptions(kind, ctx, pageUrl);
  if (options.length === 0) {
    throw new FixUnavailableError("Add your name, NMLS ID and phone to your profile first, so the fix can use your real details.");
  }
  return { ...base, source: "rule", options };
}
