import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, describe, it } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "ypn-zip-page-"));
process.env.LOANPILOT_DATA_DIR = dataDir;

const PB = "!1m18!1m12!1m3!1d3224.1!2d-119.38!3d36.54!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x80949a:0x1a2b!2sExample%20Home%20Loans!5e0!3m2!1sen!2sus";
const EMBED = `<iframe src="https://www.google.com/maps/embed?pb=${PB}" width="600" height="450" style="border:0;" allowfullscreen="" loading="lazy"></iframe>`;

describe("ZIP code page settings", async () => {
  const settings = await import("./zip-page-settings");
  const { OfficerGoogleReviews } = await import("@/components/local-seo/officer-google-reviews");
  const { readDb, writeDb, saveAgentOnboarding, readAgentOnboarding } = await import("./db");
  const { publicZipPaymentScenario } = await import("./zip-payment-scenario");
  const { draftOnboardingRecord } = await import("./agent-onboarding");
  after(() => fs.rmSync(dataDir, { recursive: true, force: true }));

  it("takes links to a business on Google and nothing else", () => {
    for (const ok of [
      "https://g.page/r/CabcDEF123/review",
      "maps.app.goo.gl/AbCdEf123",
      "https://share.google/AbCdEf123",
      "https://www.google.com/maps/place/Example+Home+Loans/@36.5,-119.3,17z",
      "https://search.google.com/local/reviews?placeid=ChIJ1234567890abc",
      "https://maps.google.com/?cid=1234567890",
    ]) assert.ok(settings.cleanReviewsLink(ok)?.startsWith("https://"), ok);
    for (const bad of [
      "", "https://example.com/reviews", "https://google.com.evil.example/maps/place/x", "javascript:alert(1)", "https://www.google.com/url?q=https://evil.example",
      "https://user:pw@g.page/r/abc", "https://g.page/", "https://www.yelp.com/biz/x", "https://goo.gl/abc123", 42,
    ]) assert.equal(settings.cleanReviewsLink(bad), null, String(bad));
  });

  it("keeps only Google's embed address out of the pasted code", () => {
    const clean = settings.cleanMapEmbed(EMBED);
    assert.ok(clean?.startsWith("https://www.google.com/maps/embed?pb=!1m18"));
    assert.equal(settings.cleanMapEmbed(clean), clean);
    for (const bad of [
      '<iframe src="https://evil.example/maps/embed?pb=!1m18!x"></iframe>', '<script src="https://www.google.com/maps/embed?pb=!1m18!1"></script><img onerror=x>'.replace("!1m18!1", "x"),
      "https://www.google.com/maps/embed?pb=<b>", "https://www.google.com/maps/embed/v1/place?key=abc", "4.9 stars",
    ]) assert.equal(settings.cleanMapEmbed(bad), null, bad);
  });

  it("asks the officer to say the profile is theirs, and names the problem", () => {
    assert.deepEqual(settings.parseZipPageSettings({ reviewsUrl: "", mapEmbed: "" }), { ok: true, value: {} });
    const unsaid = settings.parseZipPageSettings({ reviewsUrl: "https://g.page/r/Cabc123" });
    assert.equal(!unsaid.ok && unsaid.field, "ownProfile");
    const wrong = settings.parseZipPageSettings({ reviewsUrl: "https://example.com", ownProfile: true });
    assert.equal(!wrong.ok && wrong.field, "reviewsUrl");
    assert.deepEqual(settings.parseZipPageSettings({ reviewsUrl: "https://g.page/r/Cabc123", ownProfile: true, paymentEstimate: true }), {
      ok: true,
      value: { reviewsUrl: "https://g.page/r/Cabc123", paymentEstimate: true },
    });
  });

  it("shows nothing without a profile, and never a typed-in score", () => {
    const profile = { fullName: "Lena Example", nmlsId: "1234567", phone: "5595550100", slug: "lena", updatedAt: "2026-12-31" };
    const render = (value?: object, lang?: "es") => renderToStaticMarkup(createElement(OfficerGoogleReviews, { officer: value === undefined ? null : { profile, settings: { updatedAt: "2026-12-31", ...value } }, lang }));
    assert.equal(render(), "");
    assert.equal(render({}), "");
    assert.equal(render({ paymentEstimate: true }), "");
    const both = render({ reviewsUrl: "https://g.page/r/Cabc123", mapEmbedUrl: settings.cleanMapEmbed(EMBED) });
    assert.match(both, /What people say about Lena Example/);
    assert.match(both, /<iframe src="https:\/\/www\.google\.com\/maps\/embed\?pb=/);
    assert.match(both, /EntityDetails\.aspx\/individual\/1234567"/);
    assert.doesNotMatch(both, /★|\d\.\d (?:stars|out of)/);
    assert.match(render({ reviewsUrl: "https://g.page/r/Cabc123" }, "es"), /Leer las reseñas en Google/);
  });

  it("survives a save from setup, and turns the payment estimate on only for the officer who asked", () => {
    const now = new Date().toISOString();
    writeDb((db) => {
      db.accounts.push({ id: "acct_1", email: "lo@example.com", role: "mlo", createdAt: now, source: "stripe_checkout" } as never);
      db.revenueSubscriptions.push({ id: "s1", createdAt: now, startedAt: now, tier: "pro", status: "active", source: "stripe_webhook", ownerEmail: "lo@example.com", claimedZips: ["93291"] } as never);
      db.agentOnboarding.push({ ...draftOnboardingRecord("acct_1", "lo@example.com", now), officerProfile: { fullName: "Lena Example", nmlsId: "1234567", phone: "5595550100", slug: "lena", updatedAt: now } });
    });
    const held = () => publicZipPaymentScenario("93291") !== null;
    const open = publicZipPaymentScenario("93292") !== null;
    assert.equal(held(), false);
    settings.saveZipPageSettings("acct_1", "lo@example.com", { paymentEstimate: true });
    assert.equal(held(), open);
    saveAgentOnboarding({ ...readAgentOnboarding("acct_1")!, zipPage: undefined });
    assert.equal(readDb().agentOnboarding[0].zipPage?.paymentEstimate, true);
    settings.saveZipPageSettings("acct_1", "lo@example.com", {});
    assert.equal(held(), false);
  });
});
