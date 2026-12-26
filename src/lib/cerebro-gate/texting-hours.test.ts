import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isFederalHoliday, isRealTimeZone, textingHoursDecision, whereabouts } from "./texting-hours";

const LA = "America/Los_Angeles";
const NY = "America/New_York";
const at = (iso: string, zones: readonly unknown[] | undefined, state?: string) => {
  const decision = textingHoursDecision(new Date(iso), zones, state);
  return decision.open ? "open" : decision.reason === "quiet_hours" ? decision.retryAt : decision.reason;
};

describe("texting hours", () => {
  it("is open from 8:00 to 20:59 local time and shut at 21:00", () => {
    assert.equal(at("2026-06-10T14:59:59Z", [LA], "CA"), "2026-06-10T15:00:00.000Z");
    assert.equal(at("2026-06-10T15:00:00Z", [LA], "CA"), "open");
    assert.equal(at("2026-06-11T03:59:59Z", [LA], "CA"), "open");
    assert.equal(at("2026-06-11T04:00:00Z", [LA], "CA"), "2026-06-11T15:00:00.000Z");
  });

  it("keeps 8 a.m. local across both clock changes", () => {
    // 2026: clocks go forward on March 8 and back on November 1.
    assert.equal(at("2026-03-07T10:00:00Z", [NY], "NY"), "2026-03-07T13:00:00.000Z");
    assert.equal(at("2026-03-08T10:00:00Z", [NY], "NY"), "2026-03-08T12:00:00.000Z");
    assert.equal(at("2026-10-31T10:00:00Z", [NY], "NY"), "2026-10-31T12:00:00.000Z");
    assert.equal(at("2026-11-01T10:00:00Z", [NY], "NY"), "2026-11-01T13:00:00.000Z");
    // 9 p.m. the evening before each change, waiting across the missing and the repeated hour.
    assert.equal(at("2026-03-08T02:00:00Z", [NY], "NY"), "2026-03-08T12:00:00.000Z");
    assert.equal(at("2026-11-01T01:00:00Z", [NY], "NY"), "2026-11-01T13:00:00.000Z");
  });

  it("never opens in the night, for any US zone, at every quarter hour of both clock-change weekends", () => {
    for (const zone of [NY, "America/Chicago", "America/Denver", "America/Phoenix", LA, "America/Anchorage", "America/Adak", "Pacific/Honolulu"]) {
      const clock = new Intl.DateTimeFormat("en-US", { timeZone: zone, hour: "numeric", hourCycle: "h23" });
      for (const start of ["2026-03-07T00:00:00Z", "2026-10-31T00:00:00Z"]) {
        for (let i = 0; i < 4 * 24 * 4; i += 1) {
          const now = new Date(Date.parse(start) + i * 15 * 60_000);
          const hour = Number(clock.format(now));
          assert.equal(textingHoursDecision(now, [zone], "NY").open, hour >= 8 && hour < 21, `${zone} ${now.toISOString()}`);
        }
      }
    }
  });

  it("sends nothing when the time zone is missing or not a real place", () => {
    assert.equal(at("2026-06-10T19:00:00Z", undefined), "time_zone_unknown");
    assert.equal(at("2026-06-10T19:00:00Z", []), "time_zone_unknown");
    const bad: unknown[] = ["", " ", "UTC", "GMT", "Etc/GMT+8", "etc/utc", "+05:00", "-08:00", "PST", "EST5EDT", "America", "America/", "America/Nowhere", "../etc/passwd",
      "America/Los_Angeles; drop table", "Mars/Olympus", null, undefined, 0, NaN, {}, [], "\u0000", "Ａmerica/Los_Angeles", "a".repeat(10_000)];
    for (const zone of bad) {
      assert.equal(isRealTimeZone(zone), false, String(zone).slice(0, 40));
      // One bad zone beside a good one is still "not known".
      assert.equal(at("2026-06-10T19:00:00Z", [LA, zone]), "time_zone_unknown", String(zone).slice(0, 40));
    }
    assert.equal(at("not a date", [LA]), "time_zone_unknown");
  });

  it("survives 5,000 random strings as time zones without opening or crashing", () => {
    // A small repeatable generator, so a failure can be run again.
    let seed = 20261225;
    const next = () => (seed = (seed * 1103515245 + 12345) % 2147483648);
    const letters = "ABCabc/_+-:0123 \u200bé\n.";
    for (let i = 0; i < 5_000; i += 1) {
      const zone = Array.from({ length: next() % 24 }, () => letters[next() % letters.length]).join("");
      const decision = textingHoursDecision(new Date("2026-06-10T19:00:00Z"), [zone]);
      assert.equal(decision.open, false, JSON.stringify(zone));
    }
  });

  it("needs every zone of a state that has two", () => {
    const { state, timeZones } = whereabouts("32501"); // Pensacola: Florida, which has two zones.
    assert.equal(state, "FL");
    assert.deepEqual(timeZones, [NY, "America/Chicago"]);
    assert.equal(at("2026-06-10T12:30:00Z", timeZones, state), "2026-06-10T13:00:00.000Z"); // 8:30 Eastern, 7:30 Central.
    assert.deepEqual(whereabouts("00000").timeZones, []);
    assert.deepEqual(whereabouts(undefined).timeZones, []);
  });

  it("applies the stricter state hours", () => {
    assert.equal(at("2026-06-11T00:30:00Z", [NY], "NY"), "open"); // 8:30 p.m.
    assert.equal(at("2026-06-11T00:30:00Z", [NY], "MD"), "2026-06-11T12:00:00.000Z");
    assert.equal(at("2026-06-14T15:00:00Z", ["America/Chicago"], "TX"), "2026-06-14T17:00:00.000Z"); // Sunday opens at noon in Texas.
    // Good Friday is not a federal holiday. Saturday evening in Louisiana waits past Sunday.
    assert.equal(at("2026-06-14T01:30:00Z", ["America/Chicago"], "LA"), "2026-06-15T13:00:00.000Z");
    // Pennsylvania on Christmas Day, a Friday, waits for Saturday 9 a.m.
    assert.equal(at("2026-12-25T17:00:00Z", [NY], "PA"), "2026-12-26T14:00:00.000Z");
    // State not known: the narrowest hours of all.
    assert.equal(at("2026-06-10T23:30:00Z", [NY]), "2026-06-11T13:00:00.000Z");
  });

  it("knows the federal holidays, and the day one is kept when it falls on a weekend", () => {
    for (const [y, m, d] of [[2026, 1, 19], [2026, 2, 16], [2026, 5, 25], [2026, 6, 19], [2026, 9, 7], [2026, 10, 12], [2026, 11, 11], [2026, 11, 26], [2026, 12, 25],
      [2026, 7, 3], [2026, 7, 4], [2027, 7, 5], [2021, 12, 31], [2028, 1, 1]]) {
      assert.equal(isFederalHoliday(y, m, d), true, `${y}-${m}-${d}`);
    }
    for (const [y, m, d] of [[2026, 7, 6], [2026, 12, 24], [2026, 11, 27], [2026, 12, 31]]) assert.equal(isFederalHoliday(y, m, d), false, `${y}-${m}-${d}`);
  });
});
