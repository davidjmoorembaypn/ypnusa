import assert from "node:assert/strict";
import { test } from "node:test";
import { freeSignupHref } from "./checkout";
import { sanitizeFunnelParams } from "./funnel-events";
import {
  websiteCheckCampaignUrl,
  websiteCheckPartnerFromCampaign,
  websiteCheckPartnerFromSignup,
} from "./website-check-campaign";

const pilot = "central_valley_branch_pilot";

test("an emailed scorecard can be forwarded without losing the original partner", () => {
  const email = new URL(websiteCheckCampaignUrl(pilot, "partner_email"));
  assert.equal(email.pathname, "/tools/website-seo-check");
  const shared = new URL(websiteCheckCampaignUrl(websiteCheckPartnerFromCampaign(email.searchParams), "partner_share"));
  assert.equal(shared.searchParams.get("utm_medium"), "partner_share");
  assert.equal(websiteCheckPartnerFromCampaign(shared.searchParams), pilot);
  assert.deepEqual([...shared.searchParams.keys()], ["utm_source", "utm_medium", "utm_campaign"]);
});

test("the scorecard partner is carried in the existing free sign-in destination", () => {
  const href = freeSignupHref("website_check", undefined, pilot);
  const next = new URL(href, "https://ypnus.com").searchParams.get("next");
  assert.equal(next, "/onboarding?signup_entry=website_check&signup_partner=central_valley_branch_pilot");
  assert.equal(websiteCheckPartnerFromSignup(new URL(next!, "https://ypnus.com").searchParams), pilot);
  assert.equal(websiteCheckPartnerFromSignup(new URLSearchParams({ signup_entry: "zip", signup_partner: pilot })), undefined);
});

test("campaign, signup and analytics omit unrelated or invalid partner data", () => {
  assert.equal(websiteCheckPartnerFromCampaign(new URLSearchParams({ utm_source: pilot, utm_medium: "referral" })), undefined);
  for (const invalid of ["broker@example.com", "https://broker.example/", "broker-5595550123", "a".repeat(49)]) {
    const campaign = new URL(websiteCheckCampaignUrl(invalid, "partner_share"));
    assert.equal(campaign.searchParams.get("utm_source"), "scorecard_share");
    assert.doesNotMatch(freeSignupHref("website_check", undefined, invalid), /signup_partner/);
    assert.deepEqual(sanitizeFunnelParams({ partner: invalid, source: "website_check" }), { source: "website_check" });
  }
  assert.deepEqual(sanitizeFunnelParams({ partner: pilot, source: "website_check" }), { partner: pilot, source: "website_check" });
});
