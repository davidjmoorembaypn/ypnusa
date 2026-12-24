import { test } from "node:test";
import assert from "node:assert/strict";
import { LOAN_OFFICER_MARKETS } from "@/content/hot-markets";
import { cityMarketFacts } from "@/content/california-city-markets";
import { marketFaq } from "@/content/mlo-markets";
import { cityPageFaq } from "@/content/loan-officer-city-faq";
import { formatCount, formatDollars } from "@/content/market-report";

const NOT_A_LENDER = marketFaq().find((f) => f.q.startsWith("Is YPN USA a lender"))!;

test("every city page keeps the approved compliance answers word for word", () => {
  for (const m of LOAN_OFFICER_MARKETS) {
    const faq = cityPageFaq(m);
    const last = faq[faq.length - 1];
    assert.equal(last.q, NOT_A_LENDER.q, m.slug);
    assert.equal(last.a, NOT_A_LENDER.a, m.slug);
    assert.match(faq[0].a, /Each ZIP code can be held by one YPN USA loan officer at a time\. Exclusivity applies within YPN USA\. Checking a ZIP code is free and does not reserve it; it locks at your first payment\./, m.slug);
  }
});

test("city FAQ questions are about that place, not questions any city could share", () => {
  for (const m of LOAN_OFFICER_MARKETS) {
    const faq = cityPageFaq(m);
    assert.ok(faq.length >= 3, `${m.slug} has only ${faq.length} questions`);
    for (const f of faq.slice(0, -1)) {
      const local = cityMarketFacts(m);
      const names = [m.city, local?.countyName, m.hot?.metroName].filter(Boolean) as string[];
      assert.ok(names.some((n) => f.q.includes(n)), `${m.slug}: "${f.q}" names no place`);
    }
  }
});

test("city FAQ figures are read from the page's own data", () => {
  for (const m of LOAN_OFFICER_MARKETS) {
    const text = cityPageFaq(m).map((f) => f.a).join(" ");
    for (const zip of cityMarketFacts(m)?.zipRows.slice(0, 6).map((r) => r.zip) ?? m.zipCodes.slice(0, 6)) assert.ok(text.includes(zip), `${m.slug} ${zip}`);
    const local = cityMarketFacts(m);
    if (local) {
      assert.ok(text.includes(formatCount(local.countyLoans)), m.slug);
      assert.ok(text.includes(formatDollars(local.avgPurchaseLoan)), m.slug);
      assert.ok(text.includes(`not ${m.city} alone`), m.slug);
    }
    if (m.hot) {
      assert.ok(text.includes(formatCount(m.hot.loansNow)), m.slug);
      assert.ok(text.includes("not leads or a forecast"), m.slug);
    }
  }
});

test("city FAQ makes no rate, ranking or lead promises", () => {
  for (const m of LOAN_OFFICER_MARKETS) {
    const text = cityPageFaq(m).map((f) => `${f.q} ${f.a}`).join(" ");
    assert.doesNotMatch(text, /guaranteed? (leads|results|closings)|interest rate|\bAPR\b|hottest|leads? (a|per) (month|week)|rank(s|ing)? (on|in) Google/i, m.slug);
  }
});
