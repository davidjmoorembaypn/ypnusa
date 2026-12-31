import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { freeSignupHref } from "@/lib/checkout";
import { marketingUrl } from "@/lib/site";
import { checkZip, nearbyOpenZips } from "../tools";
import { ZIP_CARD_MIME_TYPE, ZIP_CARD_TOOL, ZIP_CARD_URI, zipCardSentence, type ZipCardAnswer } from "./data";
import { ZIP_CARD_HTML } from "./html.generated";

/**
 * The ZIP code card: an MCP App (https://modelcontextprotocol.io/extensions/apps), which is a small page a
 * chat app shows inside the conversation. Two registrations make one: a tool whose `_meta.ui.resourceUri`
 * names a page, and that page as a resource.
 *
 * Both are written by hand here instead of with `registerAppTool` from @modelcontextprotocol/ext-apps,
 * because that helper needs version 2 of the MCP SDK and this server runs version 1. The messages are the
 * same; `zip-card.test.ts` compares these names with the official package so they cannot drift apart.
 *
 * A chat app that cannot show cards ignores `_meta` and gets the same answer as a sentence.
 */

export interface ZipCardDeps {
  check: typeof checkZip;
  nearby: typeof nearbyOpenZips;
  now: () => Date;
}

const DEFAULT_DEPS: ZipCardDeps = { check: checkZip, nearby: nearbyOpenZips, now: () => new Date() };

function links(zip: string | null): ZipCardAnswer["links"] {
  const plans = new URL(marketingUrl("/pricing"));
  if (zip) plans.searchParams.set("zip", zip);
  plans.searchParams.set("utm_source", "ai_chat");
  plans.searchParams.set("utm_medium", "zip_code_card");
  plans.hash = "paid-plans";
  return { plans: plans.toString(), startFree: marketingUrl(freeSignupHref("zip", zip ?? undefined)) };
}

/** The live answer for the card. Same ledger lookup as check_zip_availability. */
export async function zipCardAnswer(rawZip: string | undefined, deps: ZipCardDeps = DEFAULT_DEPS): Promise<ZipCardAnswer> {
  const checkedAt = deps.now().toISOString();
  if (!rawZip?.trim()) {
    return { status: "ready", zip: null, city: null, state: null, message: "Type a 5-digit ZIP code to see whether it is open.", nearby: [], checkedAt, links: links(null) };
  }
  const answer = deps.check(rawZip);
  if (!answer.valid) {
    return { status: "invalid", zip: null, city: null, state: null, message: answer.message, nearby: [], checkedAt, links: links(null) };
  }
  // A failed nearby lookup must not hide the answer the officer asked for.
  const nearby = answer.available ? [] : await deps.nearby(answer.zip, 3).then((found) => found.neighbors, () => []);
  return {
    status: answer.available ? "open" : "locked",
    zip: answer.zip,
    city: answer.city,
    state: answer.state,
    message: answer.message,
    nearby,
    checkedAt,
    links: links(answer.zip),
  };
}

export function registerZipCard(server: McpServer, deps: ZipCardDeps = DEFAULT_DEPS): void {
  server.registerTool(
    ZIP_CARD_TOOL,
    {
      title: "Show the ZIP code checker",
      description:
        "Shows an interactive card where a mortgage loan officer types a ZIP code and sees whether it is open or already held by a YPN USA loan officer, with open ZIP codes nearby when it is taken. Use it when a person asks about one ZIP code or wants to look some up. Pass the ZIP code if they gave one, or leave it out to open an empty checker. In a chat that cannot show cards, the answer comes back as text. Checking does not hold a ZIP code: it locks only at a paid plan's first payment.",
      inputSchema: { zip: z.string().max(12).optional().describe("A 5-digit US ZIP code to check first, for example 93618. Leave out to open an empty checker.") },
      annotations: { title: "Show the ZIP code checker", readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
      // The flat key is the older spelling of the same thing; some chat apps still read it.
      _meta: { ui: { resourceUri: ZIP_CARD_URI }, "ui/resourceUri": ZIP_CARD_URI },
    },
    async ({ zip }) => {
      try {
        const answer = await zipCardAnswer(zip, deps);
        return { content: [{ type: "text", text: zipCardSentence(answer) }], structuredContent: { ...answer } };
      } catch {
        return { content: [{ type: "text", text: "YPN USA could not check that ZIP code just now. Please try again shortly." }], isError: true };
      }
    },
  );

  server.registerResource(
    "YPN USA ZIP code checker",
    ZIP_CARD_URI,
    { title: "YPN USA ZIP code checker", description: "The card show_zip_code_checker opens.", mimeType: ZIP_CARD_MIME_TYPE },
    async () => ({
      contents: [
        {
          uri: ZIP_CARD_URI,
          mimeType: ZIP_CARD_MIME_TYPE,
          text: ZIP_CARD_HTML,
          // Empty on purpose: the page is one self-contained file and contacts nothing on the internet.
          _meta: { ui: { csp: { connectDomains: [], resourceDomains: [] }, prefersBorder: true } },
        },
      ],
    }),
  );
}
