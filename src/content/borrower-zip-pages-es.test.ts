import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { BORROWER_ZIP_PAGES, borrowerProgramSections, borrowerZipPage } from "./borrower-zip-pages";
import { borrowerProgramSectionsEs, borrowerZipPageEs, SPANISH_ZIPS } from "./borrower-zip-pages-es";
import { downPaymentHelpArea } from "./down-payment-help";
import { buildZipLocalIntel } from "./zip-local-intel";
import { zipIntelFaqsEs } from "./zip-local-intel-es";
import { replyViolations } from "@/lib/ai/reply-guard";
import { readsSpanish } from "@/lib/lang";
import { spanishZipUrl, zipCanonicalUrl, zipLanguages } from "@/lib/zip-index";

/** Figures that must match: percentages, dollar amounts, years, ZIP codes. Written-out counts are not compared. */
const figures = (text: string) => [...new Set(text.match(/\$?\d[\d,.]*%?/g) ?? [])].map((n) => n.replace(/[.,]$/, "")).sort();

describe("Spanish ZIP code pages", () => {
  it("cover exactly the hand-written pages", () => {
    assert.deepEqual([...SPANISH_ZIPS].sort(), BORROWER_ZIP_PAGES.map((page) => page.zip).sort());
    assert.equal(borrowerZipPageEs("90210"), undefined);
  });

  it("say the same as the English: same notes, same questions, same figures", () => {
    for (const zip of SPANISH_ZIPS) {
      const en = borrowerZipPage(zip)!;
      const es = borrowerZipPageEs(zip)!;
      assert.equal(es.localNotes.length, en.localNotes.length, zip);
      assert.equal(es.faqs.length, en.faqs.length, zip);
      assert.deepEqual(figures(es.intro), figures(en.intro), `${zip} intro`);
      en.localNotes.forEach((note, i) => assert.deepEqual(figures(es.localNotes[i].body), figures(note.body), `${zip} ${note.heading}`));
      en.faqs.forEach((faq, i) => assert.deepEqual(figures(es.faqs[i].a), figures(faq.a), `${zip} ${faq.q}`));
      for (const key of Object.keys(en.programNotes) as Array<keyof typeof en.programNotes>) assert.deepEqual(figures(es.programNotes[key]), figures(en.programNotes[key]), `${zip} ${key}`);
      const programs = borrowerProgramSections(en);
      borrowerProgramSectionsEs(es, programs).forEach((section, i) => {
        assert.deepEqual(figures(section.body), figures(programs[i].body), `${zip} ${section.key}`);
        assert.equal(section.guideHref, programs[i].guideHref);
        assert.equal(section.source?.url, programs[i].source?.url);
      });
    }
  });

  it("are written in Spanish, are not copies of each other, and promise nothing", () => {
    const seen = new Map<string, string>();
    for (const zip of SPANISH_ZIPS) {
      const page = borrowerZipPageEs(zip)!;
      for (const text of [page.intro, ...page.localNotes.map((note) => note.body), ...page.faqs.map((faq) => faq.a), ...Object.values(page.programNotes)]) {
        assert.ok(readsSpanish(text), `${zip}: ${text}`);
        assert.deepEqual(replyViolations(text).filter((rule) => rule === "rate_quote" || rule === "sensitive_request"), [], text);
        assert.doesNotMatch(text, /—|ZIP/, text);
        assert.equal(seen.get(text), undefined, `${zip} repeats ${seen.get(text)}: ${text}`);
        seen.set(text, zip);
      }
    }
  });

  it("have the shared facts and program notes in Spanish too", () => {
    for (const zip of SPANISH_ZIPS) {
      const intel = buildZipLocalIntel(zip, new Date("2026-12-31"))!;
      const faqs = zipIntelFaqsEs(intel);
      // Outside the flagship list the English has two extra questions that don't belong on this page.
      const english = intel.faqs.filter((faq) => !/^(Who can help me|Can a loan officer get)/.test(faq.q));
      assert.equal(faqs.length, english.length);
      faqs.forEach((faq, i) => assert.deepEqual(figures(faq.a), figures(english[i].a), faq.q));
      const area = downPaymentHelpArea({ zip, city: intel.city, state: "CA", county: borrowerZipPage(zip)!.county }, new Date("2026-12-31"))!;
      for (const program of area.programs) assert.deepEqual(figures(program.aboutEs), figures(program.about), program.id);
    }
  });

  it("name the loan officer who holds the ZIP code, with the NMLS ID only once it was checked", () => {
    const owner = { userId: "u", slug: "lena", zips: ["93291"], profile: { fullName: "Lena Example", nmlsId: "1234567", phone: "5595550100", slug: "lena", updatedAt: "" } };
    const answer = (extra: object) => zipIntelFaqsEs(buildZipLocalIntel("93291")!, { ...owner, ...extra })[0].a;
    assert.match(answer({}), /^Lena Example es quien atiende el código postal 93291/);
    assert.doesNotMatch(answer({}), /1234567/);
    assert.match(answer({ nmlsCheckedAt: "2026-12-31" }), /NMLS #1234567/);
  });

  it("name each other with hreflang, and only where both exist", () => {
    assert.deepEqual(zipLanguages("93291"), { "en-US": zipCanonicalUrl("93291"), "es-US": spanishZipUrl("93291"), "x-default": zipCanonicalUrl("93291") });
    assert.equal(zipLanguages("90210"), undefined);
  });
});
