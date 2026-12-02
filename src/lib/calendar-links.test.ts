import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { googleCalendarUrl, outlookCalendarUrl } from "./calendar-links";

const event = {
  title: "Mortgage call with Dana Reyes",
  startIso: "2026-12-03T18:30:00.000Z",
  endIso: "2026-12-03T19:00:00.000Z",
  details: "Dana Reyes will call you at (559) 555-0142.",
  location: "Phone call to (559) 555-0142",
};

describe("add-to-calendar links", () => {
  it("fills in Google Calendar's event page", () => {
    const url = new URL(googleCalendarUrl(event));
    assert.equal(url.origin + url.pathname, "https://calendar.google.com/calendar/render");
    assert.equal(url.searchParams.get("action"), "TEMPLATE");
    assert.equal(url.searchParams.get("text"), event.title);
    assert.equal(url.searchParams.get("dates"), "20261203T183000Z/20261203T190000Z");
    assert.equal(url.searchParams.get("location"), event.location);
  });

  it("fills in Outlook's new event page", () => {
    const url = new URL(outlookCalendarUrl(event));
    assert.equal(url.origin + url.pathname, "https://outlook.live.com/calendar/0/deeplink/compose");
    assert.equal(url.searchParams.get("subject"), event.title);
    assert.equal(url.searchParams.get("startdt"), "2026-12-03T18:30:00Z");
    assert.equal(url.searchParams.get("enddt"), "2026-12-03T19:00:00Z");
    assert.equal(url.searchParams.get("body"), event.details);
  });
});
