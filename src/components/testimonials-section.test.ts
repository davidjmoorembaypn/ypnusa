import assert from "node:assert/strict";
import { createElement } from "react";
import { describe, it } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { TESTIMONIALS, visibleTestimonials, type Testimonial } from "../content/testimonials";
import { TestimonialsSection } from "./testimonials-section";

const SAMPLE: Testimonial = { quote: "Sample words for the test only.", name: "Test Person", role: "Loan officer", permissionOn: "2026-01-02" };

describe("testimonials", () => {
  it("ships with no entries, so no section shows until real ones are added", () => {
    assert.equal(TESTIMONIALS.length, 0);
    assert.equal(renderToStaticMarkup(createElement(TestimonialsSection)), "");
  });

  it("shows an entry only when it has a quote, name, role and a recorded permission date", () => {
    assert.equal(visibleTestimonials([SAMPLE]).length, 1);
    for (const broken of [{ ...SAMPLE, quote: " " }, { ...SAMPLE, name: "" }, { ...SAMPLE, role: "" }, { ...SAMPLE, permissionOn: "" }, { ...SAMPLE, permissionOn: "soon" }]) {
      assert.equal(visibleTestimonials([broken]).length, 0);
    }
  });

  it("renders the quote, the person and the no-promise note", () => {
    const html = renderToStaticMarkup(createElement(TestimonialsSection, { testimonials: [{ ...SAMPLE, market: "Fresno, CA", nmlsId: "123456" }] }));
    assert.match(html, /Sample words for the test only\./);
    assert.match(html, /Test Person/);
    assert.match(html, /Fresno, CA/);
    assert.match(html, /NMLS #123456/);
    assert.match(html, /none of these is a promise/);
  });
});
