// The only door into the test copy. The app itself sits on a Docker network with no internet, so it
// cannot charge, text, email or call anything. This door:
//   - tells search engines to stay out,
//   - stops the pages from loading Google Analytics or any other outside script,
//   - puts a "TEST COPY" label on every page,
//   - signs you in as the made-up loan officer at /test-copy/sign-in (email sign-in needs live keys).
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import { OFFICER } from "./sample-data.mjs";

const APP = { host: process.env.APP_HOST || "app", port: 3000 };
const KEYS = "/data/test-keys.json";
const NO_ROBOTS = "noindex, nofollow, noarchive";
const LABEL =
  '<div style="position:fixed;left:8px;bottom:8px;z-index:2147483647;background:#b91c1c;color:#fff;' +
  'font:600 13px/1.2 system-ui,sans-serif;padding:6px 10px;border-radius:6px;pointer-events:none">TEST COPY</div>';

function page(res, status, title, body) {
  res.writeHead(status, { "content-type": "text/html; charset=utf-8", "x-robots-tag": NO_ROBOTS, "cache-control": "no-store" });
  res.end(
    `<!doctype html><meta name="viewport" content="width=device-width"><title>${title}</title>` +
      `<body style="font:16px/1.5 system-ui,sans-serif;max-width:34rem;margin:3rem auto;padding:0 1rem"><h1>${title}</h1><p>${body}</p>${LABEL}`,
  );
}

function sessionCookie(req) {
  const { SESSION_SECRET } = JSON.parse(fs.readFileSync(KEYS, "utf8"));
  const now = Math.floor(Date.now() / 1000);
  const body = Buffer.from(
    JSON.stringify({ sub: OFFICER.id, email: OFFICER.email, role: "mlo", iat: now, exp: now + 7 * 86_400, tier: "elite", subscriptionStatus: "active" }),
  ).toString("base64url");
  const signature = crypto.createHmac("sha256", SESSION_SECRET).update(body).digest("base64url");
  const secure = req.headers["x-forwarded-proto"] === "https" ? "; Secure" : "";
  return `ypnus_session=${body}.${signature}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${7 * 86_400}${secure}`;
}

/** Keeps the site's own rules but drops every outside address, so nothing is loaded from or sent to one. */
function localOnly(csp) {
  return csp
    .split(";")
    .map((rule) => rule.trim())
    .filter((rule) => rule && rule !== "upgrade-insecure-requests")
    .map((rule) => rule.split(/\s+/).filter((part) => !/^https?:/.test(part)).join(" "))
    .join("; ");
}

const server = http.createServer((req, res) => {
  const path = req.url.split("?")[0];
  if (path === "/robots.txt") {
    res.writeHead(200, { "content-type": "text/plain", "x-robots-tag": NO_ROBOTS });
    return res.end("User-agent: *\nDisallow: /\n");
  }
  if (path === "/test-copy/payments-off") {
    return page(res, 200, "Payments are off here", 'This is the test copy, so no card can be charged. <a href="/">Back to the home page</a>');
  }
  if (path === "/test-copy/sign-in") {
    try {
      res.writeHead(302, { location: "/dashboard", "set-cookie": sessionCookie(req), "x-robots-tag": NO_ROBOTS, "cache-control": "no-store" });
      return res.end();
    } catch {
      return page(res, 503, "Still starting", "Wait a minute, then reload this page.");
    }
  }

  const headers = { ...req.headers, "accept-encoding": "identity" };
  const forward = http.request({ ...APP, method: req.method, path: req.url, headers }, (answer) => {
    const out = { ...answer.headers, "x-robots-tag": NO_ROBOTS };
    delete out["strict-transport-security"];
    if (out["content-security-policy"]) out["content-security-policy"] = localOnly(out["content-security-policy"]);
    const isPage = String(out["content-type"] || "").startsWith("text/html") && req.method === "GET";
    if (isPage) delete out["content-length"];
    res.writeHead(answer.statusCode, out);
    answer.pipe(res, { end: !isPage });
    if (isPage) answer.on("end", () => res.end(LABEL));
  });
  forward.on("error", () => {
    if (!res.headersSent) page(res, 503, "Still starting", "The test copy is starting. Wait a minute, then reload this page.");
    else res.destroy();
  });
  req.pipe(forward);
});

server.listen(3000, "0.0.0.0", () => console.log("[test copy] open http://localhost:3000"));
