// Starts the test copy of the app: makes its own random keys and sample data on the first start,
// refuses to run with any live key, then starts the normal server.
import crypto from "node:crypto";
import fs from "node:fs";
import { sampleStore } from "./sample-data.mjs";

const DATA = process.env.LOANPILOT_DATA_DIR || "/data";
const KEYS = `${DATA}/test-keys.json`;
const STORE = `${DATA}/store.json`;

const LIVE_KEYS = [
  "STRIPE_SECRET_KEY", "STRIPE_WEBHOOK_SECRET", "TWILIO_AUTH_TOKEN", "TWILIO_ACCOUNT_SID", "RESEND_API_KEY",
  "SENDGRID_API_KEY", "OUTREACH_WEBHOOK_URL", "OPENAI_API_KEY", "ANTHROPIC_API_KEY", "GEMINI_API_KEY",
  "GOOGLE_OAUTH_CLIENT_SECRET", "AWS_SECRET_ACCESS_KEY", "INTAKE_EXTERNAL_WEBHOOK_URL",
];
const found = LIVE_KEYS.filter((name) => process.env[name]);
if (found.length > 0) {
  console.error(`Stopped: the test copy must not have live keys. Remove: ${found.join(", ")}`);
  process.exit(1);
}

if (!fs.existsSync(KEYS)) {
  const keys = { SESSION_SECRET: crypto.randomBytes(32).toString("hex"), PII_ENCRYPTION_KEY: crypto.randomBytes(32).toString("base64") };
  fs.writeFileSync(KEYS, JSON.stringify(keys), { mode: 0o600 });
}
Object.assign(process.env, JSON.parse(fs.readFileSync(KEYS, "utf8")));

if (!fs.existsSync(STORE)) {
  fs.writeFileSync(STORE, JSON.stringify(sampleStore()));
  console.log("[test copy] made-up sample data added");
}

// The settings above must be in place before the server loads.
await import("/app/server.js");
