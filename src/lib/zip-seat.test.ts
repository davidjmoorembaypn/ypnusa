import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, describe, it } from "node:test";

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "ypn-seat-"));
process.env.LOANPILOT_DATA_DIR = dataDir;

describe("Claim Your ZIP Code page", async () => {
  const { CLAIM_PAGE_PATH, SEAT_COPY, WAITLIST_SOURCE, claimShareText, claimedPlace, seatResultFrom, seatText } = await import("./zip-seat");
  const { GET } = await import("../app/api/territory/check/route");
  const { POST } = await import("../app/api/demo-request/route");
  const { readDb, writeDb } = await import("./db");
  const { payNowUrlForTier } = await import("./checkout");
  const { isDemoRequestSource } = await import("./demo-autoreply");
  const { siteAssistantFor } = await import("./site-assistant");
  const { default: sitemap } = await import("../app/sitemap");
  after(() => fs.rmSync(dataDir, { recursive: true, force: true }));

  const ask = async (zip: string) => (await GET(new Request(`https://ypnus.com/api/territory/check?zip=${zip}`))).json();

  function hold(tier: "growth" | "pro" | "elite", zip: string, status: "active" | "trialing" | "cancelled" = "active") {
    writeDb((db) => {
      db.revenueSubscriptions.push({
        id: `sub_${zip}`,
        createdAt: new Date().toISOString(),
        startedAt: new Date().toISOString(),
        tier,
        status,
        source: "stripe_webhook",
        ownerEmail: `${zip}@example.com`,
        claimedZips: status === "trialing" ? [] : [zip],
        ...(status === "trialing" ? { pendingZip: zip } : {}),
      } as (typeof db.revenueSubscriptions)[number]);
    });
  }

  it("shows open only for a real ZIP code that no live paid plan holds", async () => {
    assert.deepEqual(seatResultFrom("93618", await ask("93618")), { zip: "93618", status: "open", city: "Dinuba", state: "CA" });
  });

  it("shows claimed for a ZIP code held on any paid plan, as the page says", async () => {
    hold("growth", "93291");
    hold("pro", "93277");
    hold("elite", "93720");
    for (const zip of ["93291", "93277", "93720"]) assert.equal(seatResultFrom(zip, await ask(zip))?.status, "claimed", zip);
  });

  it("does not show a trial or an ended plan as claimed", async () => {
    hold("elite", "93654", "trialing");
    hold("elite", "93631", "cancelled");
    for (const zip of ["93654", "93631"]) assert.equal(seatResultFrom(zip, await ask(zip))?.status, "open", zip);
  });

  it("never shows an unknown ZIP code as open", async () => {
    for (const zip of ["00000", "99999"]) assert.deepEqual(seatResultFrom(zip, await ask(zip)), { zip, status: "not_open", city: null, state: null });
  });

  it("shows no status at all when the answer is missing, broken or for another ZIP code", () => {
    const good = { ok: true, source: "ledger", zip: "93618", valid: true, available: true };
    for (const body of [null, "x", {}, { ok: false }, { ...good, zip: "93291" }, { ...good, available: undefined }, { ...good, valid: undefined }, { ...good, source: "cache" }])
      assert.equal(seatResultFrom("93618", body), null, JSON.stringify(body));
    assert.equal(seatResultFrom("9361", { ...good, zip: "9361" }), null);
  });

  it("opens the $299 Exclusive checkout with the ZIP code filled in", () => {
    const url = new URL(payNowUrlForTier("elite", "93618") ?? "");
    assert.equal(url.hostname, "buy.stripe.com");
    assert.equal(url.searchParams.get("client_reference_id"), "93618");
    assert.equal(seatText(SEAT_COPY.open.button, "93618"), "Claim 93618 — $299/month");
  });

  it("saves a waitlist request in the existing contact storage, holds nothing and emails no demo", async () => {
    const response = await POST(
      new Request("https://ypnus.com/api/demo-request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: "Test Officer", workEmail: "wait@example.com", zip: "93291", phone: "", role: "Loan officer", source: WAITLIST_SOURCE, consent: true }),
      }),
    );
    const body = await response.json();
    assert.equal(response.status, 200);
    assert.match(body.message, /added you to the waitlist/);
    assert.equal(body.demoUrl, undefined);
    assert.equal(isDemoRequestSource(WAITLIST_SOURCE), false);
    const saved = readDb().demoRequests.find((item) => item.id === body.id);
    assert.deepEqual([saved?.zip, saved?.source, saved?.consent, saved?.demoEmailAttempts], ["93291", WAITLIST_SOURCE, true, undefined]);
  });

  it("writes the share post with the ledger's city", () => {
    assert.equal(
      claimShareText(claimedPlace({ zip: "93618", city: "Dinuba" })),
      "I claimed Dinuba on the YPN USA territory map. Mortgage Loan Officers: is your ZIP code still open? Check it: https://ypnus.com/claim-your-zip-code",
    );
    assert.equal(claimedPlace({ zip: "93618", city: null }), "ZIP code 93618");
  });

  it("is in the sitemap once, and the floating chat stays off it", () => {
    assert.equal(sitemap().filter((entry) => entry.url.endsWith(CLAIM_PAGE_PATH)).length, 1);
    assert.equal(siteAssistantFor(CLAIM_PAGE_PATH), null);
  });

  it("does not say the seat belongs to the Exclusive plan alone", () => {
    const files = ["src/app/claim-your-zip-code/page.tsx", "src/lib/zip-seat.ts", "src/components/claim-zip/seat-checker.tsx"];
    for (const file of files) {
      const code = fs.readFileSync(file, "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
      assert.doesNotMatch(code, /Exclusive (?:YPN USA )?(?:seat|pin|subscriber)|one-seat/, file);
      assert.doesNotMatch(code, /NMLS|DRE\b/, file);
    }
  });

  it("promises no public map of names, pin, demand or automatic waitlist notice", () => {
    const page = fs.readFileSync("src/app/claim-your-zip-code/page.tsx", "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
    assert.doesNotMatch(page, /\bpin\b|public territory map|find you on the map|stay open/i);
    assert.doesNotMatch(SEAT_COPY.claimed.message, /tell you|notify|let you know/i);
  });
});
