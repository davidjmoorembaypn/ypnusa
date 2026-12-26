import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { FOLLOW_UP_PLANS_FOR_TEST, OFFICER_FOR_TEST, preparedForTest } from "./test-support";
import { evaluateHardenedGate, tenantDrift, wordingFindings, type ClassifierHook, type GateInput } from "./gate";
import { normalizeText, readingsOf } from "./normalize";
import { CEREBRO_POLICY, type CerebroPolicy } from "./policy";

const identity = { nmlsId: "123456", companyNmlsId: "98765", equalHousing: true };
const noon = new Date("2026-06-10T19:00:00Z"); // A Wednesday, 12:00 in California.

function text(change: Partial<GateInput> = {}, sms: Partial<NonNullable<GateInput["sms"]>> = {}): GateInput {
  return {
    eventId: "act_1", tenantId: "lo_1", channel: "sms", body: "Hi Sam, do you have time for a quick call this week? Reply STOP to opt out.",
    tenant: { locked: identity, current: identity },
    sms: { isSuppressed: async () => false, consent: "granted", campaignApproved: true, timeZones: ["America/Los_Angeles"], state: "CA", ...sms },
    ...change,
  };
}
const outcome = async (input: GateInput, deps: Parameters<typeof evaluateHardenedGate>[1] = {}) => {
  const decision = await evaluateHardenedGate(input, { now: noon, ...deps });
  return decision.outcome === "ALLOWED" ? "ALLOWED" : `${decision.outcome}:${decision.reason}${decision.outcome === "QUARANTINED" ? `:${decision.severity}` : ""}`;
};

describe("the send gate", () => {
  it("lets an ordinary text through", async () => assert.equal(await outcome(text()), "ALLOWED"));

  it("checks STOP first, then consent, then the carrier registration, then the hour", async () => {
    const night = { now: new Date("2026-06-10T10:00:00Z") };
    const everythingWrong = { consent: "opted_out", campaignApproved: false, timeZones: [] } as const;
    assert.equal(await outcome(text({}, { ...everythingWrong, isSuppressed: async () => true }), night), "BLOCKED:sms_stopped");
    assert.equal(await outcome(text({}, everythingWrong), night), "BLOCKED:sms_opted_out");
    assert.equal(await outcome(text({}, { ...everythingWrong, consent: "none" }), night), "BLOCKED:sms_no_consent");
    assert.equal(await outcome(text({}, { campaignApproved: false, timeZones: [] }), night), "HELD:sms_campaign_not_approved");
    assert.equal(await outcome(text({}, { timeZones: [] })), "HELD:time_zone_unknown");
    assert.equal(await outcome(text(), night), "HELD:quiet_hours");
  });

  it("does not look anything else up once the number said STOP", async () => {
    let asked = false;
    await outcome(text({}, { isSuppressed: async () => true }), { classifier: async () => ((asked = true), { severity: null }) });
    assert.equal(asked, false);
  });

  it("holds the text when the STOP list cannot be read or answers nonsense", async () => {
    assert.equal(await outcome(text({}, { isSuppressed: async () => { throw new Error("down"); } })), "HELD:sms_stop_list_unreachable");
    assert.equal(await outcome(text({}, { isSuppressed: async () => undefined as unknown as boolean })), "BLOCKED:sms_stopped");
    assert.equal(await outcome({ ...text(), sms: undefined }), "HELD:sms_details_missing");
  });

  it("keeps a message for a person when the officer's license details moved", async () => {
    const drift = (current: Partial<typeof identity>, body = "Hello", locked: { nmlsId?: string; companyNmlsId?: string; equalHousing: boolean } = identity) =>
      tenantDrift({ channel: "email", body, tenant: { locked, current: { ...identity, ...current } } }).map(({ id, severity }) => `${id}:${severity}`);
    assert.deepEqual(drift({}), []);
    assert.deepEqual(drift({ nmlsId: "999999" }), ["nmls_changed:P1"]);
    assert.deepEqual(drift({ companyNmlsId: "1" }), ["company_nmls_changed:P1"]);
    assert.deepEqual(drift({ equalHousing: false }), ["equal_housing_off:P1"]);
    assert.deepEqual(drift({}, "Hello", { equalHousing: true, companyNmlsId: "98765" }), ["nmls_missing:P1"]);
    assert.deepEqual(drift({}, "Dana Reyes, NMLS #123456. Acme, NMLS #98765."), []);
    assert.deepEqual(drift({}, "Dana Reyes, NMLS ID: 555555"), ["nmls_other:P1"]);
    assert.equal(await outcome(text({ tenant: { locked: identity, current: { ...identity, nmlsId: "1111" } } })), "QUARANTINED:tenant_drift:P1");
  });

  it("refuses a star rating nobody verified in page data", async () => {
    const page = (hasVerifiedReviews: boolean): GateInput => ({
      ...text(), channel: "schema", sms: undefined, body: '{"aggregateRating":{"ratingValue":"5"}}',
      schema: { hasVerifiedReviews }, sync: { kind: "schema", changed: 1, removed: 0, existing: 50 },
    });
    assert.equal(await outcome(page(false)), "QUARANTINED:tenant_drift:P1");
    assert.equal(await outcome(page(true)), "ALLOWED");
  });

  it("limits business profile, page data and CRM changes", async () => {
    const base = { ...text(), sms: undefined, body: "New post" };
    const gbp = (action: string, postsThisRun = 1) => outcome({ ...base, channel: "gbp", gbp: { action, postsThisRun } });
    assert.equal(await gbp("post"), "ALLOWED");
    assert.equal(await gbp("address"), "QUARANTINED:channel_rule:P1");
    assert.equal(await gbp("something_new"), "QUARANTINED:channel_rule:P1");
    assert.equal(await gbp("post", 2), "QUARANTINED:channel_rule:P2");
    const sync = (changed: number, removed: number) => outcome({ ...base, channel: "schema", body: "{}", sync: { kind: "schema", changed, removed, existing: 100 } });
    assert.equal(await sync(10, 10), "ALLOWED");
    assert.equal(await sync(11, 0), "QUARANTINED:channel_rule:P2");
    assert.equal(await sync(1, 11), "QUARANTINED:channel_rule:P1");
    assert.equal(await sync(Number.NaN, 0), "QUARANTINED:channel_rule:P2");
    const crm = (...fields: string[]) => outcome({ ...base, channel: "crm", body: "{}", crm: { fields } });
    assert.equal(await crm("name", "zip"), "ALLOWED");
    assert.equal(await crm("name", "ssn"), "QUARANTINED:channel_rule:P1");
    assert.equal(await crm("dateOfBirth"), "QUARANTINED:channel_rule:P1");
    assert.equal(await crm("favoriteColor"), "QUARANTINED:channel_rule:P2");
    assert.equal(await crm(), "QUARANTINED:channel_rule:P1");
  });

  it("lets an officer's own approval pass P3 wording only", async () => {
    const pushy = text({ body: "Act now to set up a call." });
    assert.equal(await outcome(pushy), "QUARANTINED:wording:P3");
    assert.equal(await outcome({ ...pushy, approvedByPerson: true }), "ALLOWED");
    assert.equal(await outcome(text({ body: "We have the lowest rates.", approvedByPerson: true })), "QUARANTINED:wording:P2");
    assert.equal(await outcome(text({ body: "Guaranteed approval!", approvedByPerson: true })), "QUARANTINED:wording:P1");
  });
});

describe("the AI checker hook", () => {
  const quick = { ...CEREBRO_POLICY, classifier: { ...CEREBRO_POLICY.classifier, timeoutMs: 20 } } as unknown as CerebroPolicy;

  it("holds the message at P1 when the checker fails, is slow or answers nonsense", async () => {
    const hooks: Record<string, ClassifierHook> = {
      fails: async () => { throw new Error("down"); },
      "fails at once": () => { throw new Error("down"); },
      "never answers": () => new Promise(() => undefined),
      "answers nothing": async () => undefined as never,
      "answers nonsense": async () => ({ severity: "fine" as never }),
    };
    for (const [name, classifier] of Object.entries(hooks)) {
      assert.equal(await outcome(text(), { classifier, policy: quick }), "QUARANTINED:classifier_unavailable:P1", name);
    }
  });

  it("tells a slow checker to stop", async () => {
    let stopped = false;
    await outcome(text(), { policy: quick, classifier: (_input, signal) => new Promise(() => signal.addEventListener("abort", () => (stopped = true))) });
    assert.equal(stopped, true);
  });

  it("can hold a message but never release one a rule held", async () => {
    assert.equal(await outcome(text(), { classifier: async () => ({ severity: "P2", reason: "odd tone" }) }), "QUARANTINED:classifier:P2");
    assert.equal(await outcome(text({ body: "Guaranteed approval" }), { classifier: async () => ({ severity: null }) }), "QUARANTINED:wording:P1");
    assert.equal(await outcome(text(), { classifier: async () => ({ severity: null }) }), "ALLOWED");
  });

  it("holds everything when a checker is required and none is connected", async () => {
    const required = { ...CEREBRO_POLICY, classifier: { timeoutMs: 20, required: true } } as unknown as CerebroPolicy;
    assert.equal(await outcome(text(), { policy: required }), "QUARANTINED:classifier_unavailable:P1");
  });
});

describe("disguised wording", () => {
  it("reads through hidden characters, look-alike letters, number swaps and spacing", () => {
    for (const disguised of [
      "gu\u200bar\u00adanteed approval", "ＧＵＡＲＡＮＴＥＥＤ approval", "guаrаnteed аpprоval", "gu4r4nt33d appr0val", "g u a r a n t e e d approval",
      "g.u.a.r.a.n.t.e.e.d approval", "guar-an-teed approval", "guarante\u0301ed approval", "\u202eguaranteed\u202c approval", "1nst4nt approval", "gu\u{e0061}aranteed approval",
    ]) {
      assert.ok(wordingFindings(disguised).some(({ severity }) => severity === "P1"), JSON.stringify(disguised));
    }
    assert.ok(wordingFindings("the 10west rate5 in town").some(({ id }) => id === "best_rate_claim"));
    assert.ok(wordingFindings("rates at 5.75%").some(({ id }) => id === "rate_or_payment"));
  });

  it("leaves ordinary numbers and punctuation alone", () => {
    assert.equal(normalizeText("  A   $1,200\npayment "), "a $1,200 payment");
    assert.ok(readingsOf("a 30yr loan, 203k, 1st home, $1,200").every((reading) => reading.includes("30yr") && reading.includes("203k")));
    for (const fine of ["Is a 30yr loan still what you want?", "Call me at (559) 512-0372 at 4:30.", "Congrats on the 1st home!", "Dana Reyes, NMLS #123456."]) {
      assert.deepEqual(wordingFindings(fine), [], fine);
    }
  });

  it("does not hold any message the app itself writes today", () => {
    for (const plan of FOLLOW_UP_PLANS_FOR_TEST) {
      for (const zip of ["93618", "10001", "75001"]) {
        for (const channel of ["sms", "email"] as const) {
          const { text: body } = preparedForTest(plan, channel, zip);
          const own = { nmlsId: OFFICER_FOR_TEST.nmlsId, companyNmlsId: OFFICER_FOR_TEST.companyNmlsId, equalHousing: true };
          assert.deepEqual([...wordingFindings(body), ...tenantDrift({ channel, body, tenant: { locked: own, current: own } })], [], `${plan} ${channel} ${zip}`);
        }
      }
    }
  });
});
