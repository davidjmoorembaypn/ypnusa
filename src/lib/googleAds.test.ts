import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, it } from "node:test";
import { parseGoogleAdsConfig } from "./google-ads-config";
import {
  adClickFromParams,
  captureAdClick,
  configureGoogleAds,
  parseAdClick,
  parseCheckoutReference,
  readAdClick,
  sendConversion,
  serializeAdClick,
  shouldKeepAdClick,
  shouldTrackWithGoogleAds,
  withAdClick,
} from "./googleAds";
import { normalizeZip } from "./zip-format";
import { isKnownZip } from "./zip-known";

const LINK = "https://buy.stripe.com/bJe5kC4ZQffXdGxghg3AY0L";

describe("Google Ads ids", () => {
  it("stays off until the id and both labels are set and well formed", () => {
    assert.equal(parseGoogleAdsConfig(undefined, undefined, undefined), null);
    assert.equal(parseGoogleAdsConfig("", "", ""), null);
    assert.equal(parseGoogleAdsConfig("AW-123456789", "AbCdEfGh", ""), null);
    assert.equal(parseGoogleAdsConfig("G-CXD3D62J2Q", "AbCdEfGh", "IjKlMnOp"), null);
  });

  it("accepts a label pasted with its account id in front", () => {
    assert.deepEqual(parseGoogleAdsConfig(" aw-123456789 ", "AW-123456789/AbCd_EfGh", "IjKl-MnOp"), {
      id: "AW-123456789",
      signupLabel: "AbCd_EfGh",
      purchaseLabel: "IjKl-MnOp",
    });
  });

  it("cannot be switched on in the release build while the Privacy Policy still rules out advertising cookies", () => {
    const workflow = readFileSync(".github/workflows/release-build.yml", "utf8");
    const id = /NEXT_PUBLIC_GOOGLE_ADS_ID:\s*"?([^"\n]*)"?/.exec(workflow)?.[1].trim();
    assert.notEqual(id, undefined, "NEXT_PUBLIC_GOOGLE_ADS_ID is missing from release-build.yml");
    if (!id) return;
    const policy = readFileSync("src/app/privacy-policy/page.tsx", "utf8").replace(/\s+/g, " ");
    assert.doesNotMatch(policy, /do not use third-party advertising cookies/);
    assert.match(policy, /Google Ads/);
  });
});

describe("ad clicks", () => {
  it("reads the three click ids and ignores anything else", () => {
    const now = new Date("2026-12-28T00:00:00Z");
    assert.deepEqual(adClickFromParams(new URLSearchParams("gclid=test_gclid_123&zip=93618"), now), {
      gclid: "test_gclid_123",
      clickedAt: now.toISOString(),
    });
    assert.equal(adClickFromParams(new URLSearchParams("gclid=<script>")), null);
    assert.equal(adClickFromParams(new URLSearchParams("utm_source=google")), null);
  });

  it("keeps a click for 90 days", () => {
    const now = new Date("2026-12-28T00:00:00Z");
    const raw = serializeAdClick({ gbraid: "0AAAAAtest", clickedAt: now.toISOString() });
    const later = (days: number) => new Date(now.getTime() + days * 86_400_000);
    assert.deepEqual(parseAdClick(raw, later(89)), { gbraid: "0AAAAAtest", clickedAt: now.toISOString() });
    assert.equal(parseAdClick(raw, later(91)), null);
    assert.equal(parseAdClick("gclid=test_gclid_123", now), null);
    assert.equal(parseAdClick("%%%", now), null);
  });
});

describe("the click on a Stripe Payment Link", () => {
  it("rides behind the ZIP code and splits back exactly", () => {
    const url = new URL(withAdClick(`${LINK}?client_reference_id=93618`, { gclid: "Cj0-KC_Q12345" }));
    const reference = url.searchParams.get("client_reference_id");
    assert.equal(reference, "93618_gclid_Cj0-KC_Q12345");
    assert.deepEqual(parseCheckoutReference(reference), { zip: "93618", click: { gclid: "Cj0-KC_Q12345" } });
  });

  it("never turns digits in a click id into a ZIP code, even for code that only strips digits", () => {
    const reference = new URL(withAdClick(LINK, { wbraid: "93720abc93618" })).searchParams.get("client_reference_id");
    assert.deepEqual(parseCheckoutReference(reference), { click: { wbraid: "93720abc93618" } });
    // What a build from before this change would read.
    assert.equal(isKnownZip(normalizeZip(reference)), false);
    assert.equal(normalizeZip("93618_gclid_Cj0-KC_Q12345"), "93618");
  });

  it("fits Stripe's 200 characters at the longest", () => {
    const click = adClickFromParams(new URLSearchParams({ gbraid: "x".repeat(187) }));
    const reference = new URL(withAdClick(`${LINK}?client_reference_id=93618`, click)).searchParams.get("client_reference_id")!;
    assert.equal(reference.length, 200);
    assert.match(reference, /^[A-Za-z0-9_-]+$/);
    assert.equal(adClickFromParams(new URLSearchParams({ gclid: "x".repeat(188) })), null);
  });

  it("leaves other links, unknown references and visitors without a click alone", () => {
    const click = { gclid: "test_gclid_123" };
    assert.equal(withAdClick("https://ypnus.com/pricing", click), "https://ypnus.com/pricing");
    assert.equal(withAdClick("https://buy.stripe.com.evil.example/x", click), "https://buy.stripe.com.evil.example/x");
    assert.equal(withAdClick(LINK, null), LINK);
    const done = withAdClick(LINK, click);
    assert.equal(withAdClick(done, { gclid: "another_click" }), done);
  });

  it("passes a plain ZIP code through as before", () => {
    assert.deepEqual(parseCheckoutReference("93618"), { zip: "93618" });
    assert.deepEqual(parseCheckoutReference(null), {});
  });
});

describe("in the browser", () => {
  const g = globalThis as Record<string, unknown>;
  const names = ["NEXT_PUBLIC_GOOGLE_ADS_ID", "NEXT_PUBLIC_GADS_SIGNUP_LABEL", "NEXT_PUBLIC_GADS_PURCHASE_LABEL"] as const;
  let sent: unknown[][] = [];
  let store: Map<string, string>;

  function openPage(search: string, privacySignal = false) {
    sent = [];
    const localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) };
    g.window = { location: { search, protocol: "https:", origin: "https://ypnus.com" }, localStorage, gtag: (...args: unknown[]) => sent.push(args) };
    g.document = { cookie: "" };
    Object.defineProperty(globalThis, "navigator", { value: { globalPrivacyControl: privacySignal }, configurable: true });
  }

  beforeEach(() => {
    store = new Map();
    process.env[names[0]] = "AW-123456789";
    process.env[names[1]] = "SignupLabel";
    process.env[names[2]] = "PurchaseLabel";
  });
  afterEach(() => {
    for (const name of names) delete process.env[name];
    delete g.window;
    delete g.document;
  });

  it("saves the click in a first-party cookie for 90 days and reads it back", () => {
    openPage("?gclid=test_gclid_123");
    captureAdClick();
    const cookie = (g.document as { cookie: string }).cookie;
    assert.match(cookie, /^ypn_ad_click=.*; Max-Age=7776000; Path=\/; SameSite=Lax; Secure$/);
    assert.equal(readAdClick()?.gclid, "test_gclid_123");
    (g.document as { cookie: string }).cookie = "";
    assert.equal(readAdClick()?.gclid, "test_gclid_123", "falls back to localStorage");
  });

  it("does nothing under Global Privacy Control, or with the ids unset", () => {
    openPage("?gclid=test_gclid_123", true);
    captureAdClick();
    configureGoogleAds();
    assert.equal(sendConversion({ kind: "purchase", transactionId: "cs_1", value: 99, currency: "USD" }), false);
    delete process.env[names[0]];
    openPage("?gclid=test_gclid_123");
    captureAdClick();
    configureGoogleAds();
    assert.deepEqual([sent, store.size, (g.document as { cookie: string }).cookie], [[], 0, ""]);
  });

  it("sends each conversion once, with the hashed email first, and only marks it sent when Google says so", () => {
    openPage("");
    const purchase = { kind: "purchase", transactionId: "cs_live_abc", value: 199, currency: "USD", emailSha256: "ab".repeat(32) } as const;
    let told = 0;
    assert.equal(sendConversion(purchase, () => (told += 1)), true);
    assert.equal(sendConversion(purchase), false);
    const names = sent.map((call) => `${call[0]} ${call[1]}`);
    assert.deepEqual(names.slice(-2), ["set user_data", "event conversion"]);
    const event = sent.at(-1)![2] as Record<string, unknown> & { event_callback: () => void };
    assert.deepEqual([event.send_to, event.value, event.currency, event.transaction_id], ["AW-123456789/PurchaseLabel", 199, "USD", "cs_live_abc"]);
    assert.equal(store.size, 0);
    event.event_callback();
    event.event_callback();
    assert.deepEqual([told, store.get("ypn-ads-sent:cs_live_abc")], [1, "1"]);
  });

  it("uses the sign-up label for a new account", () => {
    openPage("");
    sendConversion({ kind: "signup", transactionId: "acct_1", value: 15, currency: "USD" });
    assert.equal((sent.at(-1)![2] as { send_to: string }).send_to, "AW-123456789/SignupLabel");
  });

  it("runs on marketing pages only, never on borrower or signed-in pages", () => {
    for (const path of ["/", "/pricing", "/blog/some-post", "/login"]) assert.equal(shouldTrackWithGoogleAds(path), true, path);
    for (const path of ["/lo/jane-doe", "/open-house/100-example-st", "/dashboard", "/onboarding", "/login/verify", "/checkout/complete"]) assert.equal(shouldTrackWithGoogleAds(path), false, path);
    for (const path of ["/", "/login", "/dashboard", "/loans"]) assert.equal(shouldKeepAdClick(path), true, path);
    for (const path of ["/lo/jane-doe", "/open-house/100-example-st", "/embed/intake", null]) assert.equal(shouldKeepAdClick(path), false, String(path));
  });
});
