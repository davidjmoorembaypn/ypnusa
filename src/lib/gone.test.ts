import assert from "node:assert/strict";
import fs from "node:fs";
import { describe, it } from "node:test";
import * as wpJson from "../app/wp-json/[[...path]]/route";
import * as wpAdmin from "../app/wp-admin/[[...path]]/route";
import * as wpLogin from "../app/wp-login.php/route";

describe("retired WordPress paths", () => {
  it("answer 410 Gone to every method, with noindex", async () => {
    for (const route of [wpJson, wpAdmin, wpLogin]) {
      for (const method of ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"] as const) {
        const response = route[method]();
        assert.equal(response.status, 410, method);
        assert.equal(response.headers.get("x-robots-tag"), "noindex");
      }
      assert.match(await route.GET().text(), /permanently removed/);
    }
  });

  it("the WordPress SSO callback, its health check and its helper are gone", () => {
    for (const gone of ["src/app/api/auth/callback/route.ts", "src/app/api/health/sso/route.ts", "src/lib/sso.ts"]) {
      assert.equal(fs.existsSync(gone), false, gone);
    }
  });

  it("Apache proxies to the Next.js app only, never to ypnus.com, which is the server itself", () => {
    const conf = fs.readFileSync("aws/apache/zz-ypnus-com.conf.tmpl", "utf8");
    const directives = conf
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => /^ProxyPass(Reverse|Match)?\s/.test(line));
    // Old WordPress addresses fall through to the app (404, 410 or a redirect). A rule that sent them
    // to https://ypnus.com/ looped back to this server and froze the site in Dec 2026.
    assert.deepEqual(directives, [
      "ProxyPass        / http://127.0.0.1:3000/ retry=0 connectiontimeout=5 timeout=60",
      "ProxyPassReverse / http://127.0.0.1:3000/",
    ]);
  });
});
