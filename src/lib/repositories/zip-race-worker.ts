/**
 * Test helper, run as its own process by json-zip-race.test.ts: one "payment" claiming a ZIP
 * code in the shared data file. Waits for the start time so every worker claims at once, then
 * prints what it was told.
 */
import { JsonSubscriptionRepository } from "./json-repositories";

async function main(): Promise<void> {
  const [zip, who, startAt] = process.argv.slice(2);
  const wait = Number(startAt) - Date.now();
  if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
  const now = new Date().toISOString();
  const outcome = await new JsonSubscriptionRepository().saveWithZipClaim(
    { id: `sub_${who}`, createdAt: now, startedAt: now, tier: "growth", status: "active", source: "stripe_webhook", stripeCustomerId: `cus_${who}`, stripeSubscriptionId: `stripe_${who}`, claimedZips: [] },
    zip,
  );
  process.stdout.write(JSON.stringify({ who, zipClaimed: outcome.zipClaimed, zipConflict: outcome.zipConflict }));
}

void main();
