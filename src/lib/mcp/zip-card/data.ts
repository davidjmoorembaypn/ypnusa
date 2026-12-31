/**
 * What the ZIP code card and the server agree on. Imported by both the server and the card's own
 * browser bundle, so it holds types and plain functions only: nothing that touches Node or the ledger.
 */

/** The tool that opens the card, and that the card calls for every later check. */
export const ZIP_CARD_TOOL = "show_zip_code_checker";
/** Bump the number when the card changes in a way a chat app must not mix with a stored older copy. */
export const ZIP_CARD_URI = "ui://ypn-usa/zip-code-checker-v1.html";
/** The MIME type MCP Apps hosts look for (RESOURCE_MIME_TYPE in @modelcontextprotocol/ext-apps). */
export const ZIP_CARD_MIME_TYPE = "text/html;profile=mcp-app";

/** A chat can reopen days later with the old answer. Past this age the card checks again by itself. */
export const ZIP_CARD_STALE_MS = 10 * 60_000;

export interface ZipCardNeighbor {
  zip: string;
  city: string;
  state: string;
  miles: number;
}

export interface ZipCardAnswer {
  /** "ready": opened with no ZIP code yet. The rest is the live answer from the paid ledger. */
  status: "ready" | "open" | "locked" | "invalid";
  zip: string | null;
  city: string | null;
  state: string | null;
  message: string;
  /** Open ZIP codes close by. Filled only when this one is locked. */
  nearby: ZipCardNeighbor[];
  /** When the ledger answered (ISO time). */
  checkedAt: string;
  links: { plans: string; startFree: string };
}

export type ZipCardView =
  | { kind: "ready" }
  | { kind: "answer"; answer: ZipCardAnswer & { status: "open" | "locked"; zip: string }; stale: boolean }
  | { kind: "invalid"; message: string }
  | { kind: "failed" };

const text = (value: unknown): string | null => (typeof value === "string" && value.trim() ? value : null);
const webLink = (value: unknown): string => (typeof value === "string" && /^https?:\/\//.test(value) ? value : "");

function neighbor(value: unknown): ZipCardNeighbor[] {
  const row = (value ?? {}) as Partial<ZipCardNeighbor>;
  if (typeof row.zip !== "string" || !/^\d{5}$/.test(row.zip) || typeof row.miles !== "number") return [];
  return [{ zip: row.zip, city: text(row.city) ?? "", state: text(row.state) ?? "", miles: row.miles }];
}

/**
 * Turns a tool result into what the card shows. Anything unexpected is "failed", never "open": the card
 * must not tell a loan officer a ZIP code is open unless the ledger said so.
 */
export function zipCardView(result: { isError?: boolean; structuredContent?: unknown } | null | undefined, now: number = Date.now()): ZipCardView {
  const data = result?.structuredContent as Partial<ZipCardAnswer> | null | undefined;
  if (!result || result.isError || !data || typeof data !== "object") return { kind: "failed" };
  if (data.status === "ready") return { kind: "ready" };
  if (data.status === "invalid") return { kind: "invalid", message: text(data.message) ?? "Enter a 5-digit US ZIP code." };
  if ((data.status !== "open" && data.status !== "locked") || typeof data.zip !== "string" || !/^\d{5}$/.test(data.zip)) return { kind: "failed" };

  const checked = Date.parse(data.checkedAt ?? "");
  return {
    kind: "answer",
    stale: !Number.isFinite(checked) || now - checked > ZIP_CARD_STALE_MS,
    answer: {
      status: data.status,
      zip: data.zip,
      city: text(data.city),
      state: text(data.state),
      message: text(data.message) ?? "",
      nearby: Array.isArray(data.nearby) ? data.nearby.flatMap(neighbor) : [],
      checkedAt: data.checkedAt ?? "",
      links: { plans: webLink(data.links?.plans), startFree: webLink(data.links?.startFree) },
    },
  };
}

/** "Clovis, CA", or an empty string when the place is unknown. */
export function zipPlaceLabel(place: { city: string | null; state: string | null }): string {
  return [place.city, place.state].filter(Boolean).join(", ");
}

/** One plain sentence for a chat that shows no cards, and for the model after a check made on the card. */
export function zipCardSentence(answer: Pick<ZipCardAnswer, "status" | "zip" | "city" | "state" | "message" | "nearby">): string {
  if (answer.status === "ready" || answer.status === "invalid" || !answer.zip) return answer.message;
  const place = zipPlaceLabel(answer);
  const where = `ZIP code ${answer.zip}${place ? ` (${place})` : ""}`;
  if (answer.status === "open") {
    return `${where} is open: no YPN USA loan officer holds it right now. Checking does not hold it; it locks at the first payment on a paid plan.`;
  }
  const near = answer.nearby.map((n) => `${n.zip}${zipPlaceLabel(n) ? ` (${zipPlaceLabel(n)}, ${n.miles} miles)` : ` (${n.miles} miles)`}`);
  return `${where} is taken: another YPN USA loan officer holds it. ${near.length ? `Open ZIP codes nearby: ${near.join(", ")}.` : "No open ZIP code was found close by."}`;
}
