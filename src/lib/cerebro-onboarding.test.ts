import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { buildWelcomeEmail } from "./cerebro-onboarding";
import { PLACEHOLDER_OFFICER_NAME } from "./crm";

describe("welcome email after a ZIP code locks", () => {
  it("links only to pages that exist", () => {
    const { html } = buildWelcomeEmail("Ana Ruiz", "93720", true);
    const paths = [...html.matchAll(/href="https?:\/\/[^/"]+(\/[^"?#]*)?/g)].map((match) => match[1] ?? "/");
    assert.ok(paths.includes("/onboarding"));
    assert.ok(paths.includes("/dashboard/google-profile"));
    for (const route of paths) {
      assert.ok(fs.existsSync(path.join(process.cwd(), "src/app", route, "page.tsx")), `${route} has no page`);
    }
  });

  it("promises first drafts only when the weekly run is on", () => {
    assert.match(buildWelcomeEmail("Ana Ruiz", "93720", true).html, /first marketing kit/);
    assert.doesNotMatch(buildWelcomeEmail("Ana Ruiz", "93720", false).html, /first marketing kit/);
  });

  it("greets a buyer with no name yet without a placeholder", () => {
    for (const name of ["", PLACEHOLDER_OFFICER_NAME]) {
      const { subject, html } = buildWelcomeEmail(name, "93720", false);
      assert.equal(subject, "Welcome to YPN USA: your ZIP code 93720 is locked");
      assert.match(html, /Hi there,/);
    }
    assert.match(buildWelcomeEmail("Ana Ruiz", "93720", false).subject, /^Welcome to YPN USA, Ana: your ZIP code/);
  });
});
