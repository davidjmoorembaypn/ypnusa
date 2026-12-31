// Reads and checks one site's site.json. The file holds no secrets.
import { SETTINGS } from "./settings.mjs";

const PATH = /^\/[A-Za-z0-9/_.-]*$/;
const RESERVED = ["NODE_ENV", "PORT", "HOSTNAME", "NODE_OPTIONS", "PATH", "LD_PRELOAD", "SITE_URL"];

export function parseConfig(text) {
  let c;
  try {
    c = JSON.parse(text);
  } catch (e) {
    throw new Error(`The site file is not valid JSON: ${e.message}`);
  }
  if (typeof c !== "object" || c === null || Array.isArray(c)) throw new Error("The site file must hold one JSON object.");
  const bad = [];
  const need = (ok, msg) => {
    if (!ok) bad.push(msg);
  };
  const str = (v, re) => typeof v === "string" && re.test(v);

  need(str(c.name, /^[a-z][a-z0-9-]{1,30}[a-z0-9]$/), "name: 3 to 32 lower-case letters, digits or dashes");
  need(str(c.domain, /^(?!www\.)([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/), "domain: like example.com, without https:// or www");
  need(str(c.repo, /^[A-Za-z0-9_-]+\/[A-Za-z0-9_][A-Za-z0-9_.-]*$/), "repo: like owner/site");
  need(str(c.awsAccountId, /^\d{12}$/) && c.awsAccountId !== "000000000000", "awsAccountId: the 12-digit number of the AWS account to use");

  c.www ??= true;
  c.region ??= "us-east-2";
  c.instanceType ??= "t3.small";
  c.healthPath ??= "/api/health";
  c.smokePaths ??= ["/"];
  c.dataDirSetting ??= "DATA_DIR";
  c.plainSettings ??= {};
  c.extraSettings ??= [];
  need(typeof c.www === "boolean", "www: true or false");
  need(str(c.region, /^[a-z]{2}-[a-z]+-\d$/), "region: like us-east-2");
  need(str(c.instanceType, /^(t3a?|m[67][ai]|c[67][ai])\.[a-z0-9]+$/), "instanceType: an Intel or AMD size like t3.small");
  need(str(c.healthPath, PATH), "healthPath: like /api/health");
  need(Array.isArray(c.smokePaths) && c.smokePaths.every((p) => str(p, PATH)), "smokePaths: a list of paths like /");
  const settingName = (n) => str(n, /^[A-Z][A-Z0-9_]{1,63}$/) && !RESERVED.includes(n);
  need(settingName(c.dataDirSetting), "dataDirSetting: a setting name like DATA_DIR");

  const extras = Array.isArray(c.extraSettings) ? c.extraSettings : [];
  need(Array.isArray(c.extraSettings) && extras.every((n) => settingName(n) && !(n in SETTINGS)), "extraSettings: new setting names in CAPITALS");
  const plain = c.plainSettings;
  const plainOk = typeof plain === "object" && plain !== null && !Array.isArray(plain);
  need(plainOk, "plainSettings: names and values");
  if (plainOk) {
    for (const [k, v] of Object.entries(plain)) {
      need(settingName(k) && typeof v === "string" && !/[\0\r\n]/.test(v), `plainSettings.${k}: needs a CAPITALS name and one line of text`);
      need(!(k in SETTINGS) && !extras.includes(k), `plainSettings.${k}: this one is a private setting; the kit asks for it instead`);
      need(!/(SECRET|TOKEN|PASSWORD|PRIVATE|API_KEY)/.test(k), `plainSettings.${k}: looks like a secret. List the name in extraSettings instead`);
    }
  }

  if (c.stripe) {
    need(["live", "test"].includes(c.stripe.mode), "stripe.mode: live or test");
    need(str(c.stripe.webhookPath, PATH), "stripe.webhookPath: like /api/webhooks/stripe");
    need(
      Array.isArray(c.stripe.events) && c.stripe.events.length > 0 && c.stripe.events.every((e) => str(e, /^[a-z0-9_.]+$/)),
      "stripe.events: at least one Stripe event name",
    );
    need(!c.stripe.accountId || str(c.stripe.accountId, /^acct_[A-Za-z0-9]+$/), "stripe.accountId: like acct_123, or empty");
  }
  if (c.email) need(str(c.email.from, /^[^\s@<>"]+@[^\s@<>"]+$/) && c.email.from.endsWith(`@${c.domain}`), "email.from: an address at the site's own domain");
  if (c.google) need(str(c.google.callbackPath, PATH), "google.callbackPath: like /api/auth/google/callback");

  if (bad.length) throw new Error(`Fix these lines in the site file:\n  - ${bad.join("\n  - ")}`);
  return c;
}

/** Where everything for this site lives. */
export function names(c) {
  return {
    stack: `site-${c.name}`,
    bucket: `site-${c.name}-${c.awsAccountId}-${c.region}`,
    settings: `/sites/${c.name}/`, // the server can read these
    setup: `/site-kit/${c.name}/`, // the server is refused these
    shared: "/site-kit/shared/", // the server is refused these
    url: `https://${c.domain}`,
  };
}

/** The settings this site can use, in the order they are asked for. */
export function wantedSettings(c) {
  const list = Object.entries(SETTINGS)
    .filter(([, s]) => (s.group === "stripe" ? c.stripe : s.group === "email" ? c.email : s.group === "google" ? c.google : true))
    .map(([name, s]) => ({ name, ...s }));
  for (const name of c.extraSettings) list.push({ name, from: "owner", label: name, required: false });
  return list;
}
