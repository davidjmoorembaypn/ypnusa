import { readDb } from "@/lib/db";
import { cerebroOverview, zipLockInfo } from "@/lib/mcp/tools";
import type { SessionPayload } from "@/lib/session";
import { isLiveSubscription } from "@/lib/subscription-live";
import { checkZipForViewer } from "@/lib/zip-availability";
import type { AccountDirectory } from "./sessionContext";
import type { CerebroAdapters } from "./tools";

/**
 * The adapters the live site uses.
 *
 * Reads go to the app's own records. The four tools that change something are NOT connected:
 * - A ZIP code locks only at the first payment on a paid plan, through checkout and the payment
 *   webhook. Cerebro does not lock or release one directly.
 * - A plan changes in the billing portal, not from chat.
 * - Cerebro does not send text messages (docs/CEREBRO_AGENTIC_PLAN.md, "Rules that stay fixed").
 * So an approved action is recorded and answered with where to do it instead. Connecting a real
 * executor is a product decision for the owner and a separate, reviewed change.
 */

const NOT_CONNECTED = "not_enabled";

function normalize(email: string | undefined): string {
  return (email ?? "").trim().toLowerCase();
}

export const productionDirectory: AccountDirectory = {
  nmlsIdFor(session: SessionPayload): string | null {
    const email = normalize(session.email);
    const officer = readDb().loanOfficers.find((record) => normalize(record.email) === email);
    return officer?.nmlsId ?? null;
  },
  ownedZipCodesFor(session: SessionPayload): string[] {
    const email = normalize(session.email);
    if (!email) return [];
    // Same rule the rest of the app uses for "is this ZIP code yours" (checkZipForViewer): a ZIP
    // code on one of this officer's live plans counts only if the ledger says they hold it.
    return readDb()
      .revenueSubscriptions.filter((sub) => normalize(sub.ownerEmail) === email && isLiveSubscription(sub))
      .flatMap((sub) => sub.claimedZips)
      .filter((zip) => checkZipForViewer({ email }, zip).yours);
  },
};

export const productionAdapters: CerebroAdapters = {
  zipRegistry: {
    async status(zip, viewer) {
      const answer = checkZipForViewer({ email: viewer.email }, zip);
      return { valid: answer.valid, available: answer.available, yours: answer.yours };
    },
    async lock() {
      return { ok: false, detail: NOT_CONNECTED };
    },
    async release() {
      return { ok: false, detail: NOT_CONNECTED };
    },
  },
  mcpDirectory: {
    async search(query) {
      const info = zipLockInfo();
      const overview = cerebroOverview();
      const entries = [
        { title: "How ZIP code locking works", text: info.howItWorks.join(" ") },
        { title: "What Cerebro does", text: [overview.summary, ...overview.whatItDoes].join(" ") },
      ];
      const words = query.toLowerCase().split(/\W+/).filter((word) => word.length > 3);
      const hits = entries.filter((entry) => words.some((word) => entry.text.toLowerCase().includes(word)));
      return hits.length ? hits : entries;
    },
  },
  sms: {
    async send() {
      return { ok: false, detail: NOT_CONNECTED };
    },
  },
  billing: {
    async updateTier() {
      return { ok: false, detail: NOT_CONNECTED };
    },
  },
};

/** What to tell the loan officer after approving an action whose executor is not connected. */
export const NOT_CONNECTED_REPLY: Record<string, string> = {
  lock_zip_territory: "Recorded, but nothing was changed. A ZIP code locks at your first payment on a paid plan: use Check your ZIP to start.",
  release_zip_territory: "Recorded, but nothing was changed. To release a ZIP code, cancel that plan in the billing portal or contact support.",
  update_stripe_tier: "Recorded, but nothing was changed. Change your plan from the billing portal on your dashboard.",
  send_twilio_sms: "Recorded, but nothing was sent. Cerebro does not send text messages.",
};
