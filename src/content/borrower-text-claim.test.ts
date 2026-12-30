import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";

/**
 * Cerebro does not text borrowers: Twilio has not approved the campaign (owner, Dec 30 2026: take the
 * claim off the site until it does). It emails them and drafts texts for the loan officer to send.
 * When texting is live, change the wording and delete this test.
 */
const CLAIMS = [
  /follows? up[^.<]{0,60}\bby (email and text|text and email)\b/i,
  /<\/a> texts borrowers|Cerebro texts\b/i,
  /\btexts only with consent\b/i,
  /\b(SMS and email|email and SMS|text and email) (nurture|sequences?|follow-up)\b/i,
  /\bimmediate(ly)?,?( an?)?( personalized)? (text|SMS)\b/i,
  /\bpersonalized (text|SMS) and email\b/i,
  /\bSMS acknowledg/i,
];

/** Retired imports that redirect elsewhere, other vendors' features and general advice. */
const ALLOWED = [/Which Mortgage AI Tools Follow Up by Text and Email/, /email and SMS sequences that don/, /starts text and email follow-up/, /conversational automated SMS and email sequences/, /automated,? multi-channel SMS and email/i, /automated text and email follow-up/];

function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return files(full);
    return /\.(tsx?|json)$/.test(entry.name) && !/\.test\./.test(entry.name) ? [full] : [];
  });
}

describe("borrower texting", () => {
  it("no page or email says Cerebro texts borrowers", () => {
    const found: string[] = [];
    for (const file of [...files("src/content"), ...files("src/components"), ...files("src/app"), "src/lib/mlo-drip.ts"]) {
      const text = readFileSync(file, "utf8");
      for (const claim of CLAIMS) {
        for (const match of text.matchAll(new RegExp(claim, `${claim.flags}g`))) {
          const around = text.slice(Math.max(0, match.index - 80), match.index + 120);
          if (!ALLOWED.some((allowed) => allowed.test(around))) found.push(`${file}: ${around.replace(/\s+/g, " ")}`);
        }
      }
    }
    assert.deepEqual(found, []);
  });
});
