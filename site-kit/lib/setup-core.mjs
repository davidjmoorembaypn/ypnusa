// The setup steps. Every step first looks at what is already there, so running it again is safe.
// The outside world (AWS, the web, the keyboard) is passed in, so tests can use stand-ins.
import { createHash, randomBytes } from "node:crypto";
import { execFileSync } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { names, wantedSettings } from "./config.mjs";
import { resend, stripe } from "./services.mjs";
import { SETUP_KEYS, checkValue } from "./settings.mjs";

const KIT = join(dirname(fileURLToPath(import.meta.url)), "..");
const AMI = "/aws/service/ami-amazon-linux-latest/al2023-ami-kernel-default-x86_64";

export function planText(c) {
  const n = names(c);
  const lines = [
    `Plan for ${c.domain}`,
    `  AWS account ${c.awsAccountId}, region ${c.region}`,
    `  1. Private storage bucket for backups and status: ${n.bucket}`,
    `  2. One ${c.instanceType} server with 30 GB of disk and a fixed address (this costs money every month)`,
    `  3. Private settings saved in AWS under ${n.settings}`,
  ];
  if (c.stripe) lines.push(`  4. Stripe webhook (${c.stripe.mode} mode) at ${n.url}${c.stripe.webhookPath}`);
  if (c.email) lines.push(`  5. Resend domain ${c.domain} and a key that can only send from it`);
  lines.push(`  6. The site itself, from the newest release of github.com/${c.repo}`);
  lines.push("  It does not buy anything else, change DNS, or touch any other site.");
  return lines.join("\n");
}

const MARK = { ok: "DONE   ", waiting: "WAITING", you: "YOU    ", problem: "PROBLEM" };
export function reportText(c, rows) {
  const body = rows.map((r) => `  ${MARK[r.state]}  ${r.name}: ${r.detail}`).join("\n");
  const left = rows.filter((r) => r.state !== "ok").length;
  return `\nReport for ${c.domain}\n${body}\n\n${left ? `${left} item(s) still open.` : "Everything passed. The site is ready for your go-live yes."}`;
}

/** Shell settings for the server. Every value was checked by parseConfig first. */
export function siteConf(c, { leAgreed }) {
  const q = (v) => `'${String(v).replace(/'/g, "'\\''")}'`;
  return [
    ["SITE_NAME", c.name],
    ["SITE_DOMAIN", c.domain],
    ["SITE_WWW", c.www ? 1 : 0],
    ["SITE_REGION", c.region],
    ["SITE_BUCKET", names(c).bucket],
    ["SITE_LE_AGREED", leAgreed ? 1 : 0],
  ]
    .map(([k, v]) => `${k}=${q(v)}\n`)
    .join("");
}

export function dnsRecords(c, ip, emailRecords = []) {
  const rows = [{ type: "A", name: "@", value: ip, why: "site" }];
  if (c.www) rows.push({ type: "CNAME", name: "www", value: c.domain, why: "site" });
  for (const r of emailRecords) {
    rows.push({ type: r.type, name: r.name, value: r.value, ...(r.priority != null ? { priority: r.priority } : {}), why: "email" });
  }
  return rows;
}

export function createSetup({ config: c, aws, http, ask, dns, log, sleep = (ms) => new Promise((r) => setTimeout(r, ms)) }) {
  const n = names(c);
  const webhookUrl = c.stripe ? n.url + c.stripe.webhookPath : "";

  async function checkAccount() {
    const got = await aws.account();
    if (got !== c.awsAccountId) throw new Error(`You are signed in to AWS account ${got}, but this site belongs in ${c.awsAccountId}. Sign in to the right one and run it again. Nothing was changed.`);
  }

  const have = async () => new Set((await aws.parameterNames(n.settings)).map((p) => p.slice(n.settings.length)));

  async function askValue(name, spec, { optional = false } = {}) {
    for (let tries = 0; tries < 4; tries++) {
      const raw = await ask(`${spec.label ?? name}${optional && !/Enter/.test(spec.label ?? "") ? " (press Enter to skip)" : ""}`, { hidden: !spec.visible });
      if (optional && !raw.trim()) return null;
      const r = checkValue(name, raw, spec);
      if (r.ok) {
        if (r.note) log(`  Fixed: ${r.note}.`);
        return r.value;
      }
      log(`  Not saved: ${r.problem}. Try again.`);
    }
    throw new Error(`${name} was not right after 4 tries. Run the same line again when you have it.`);
  }

  async function setupKey(name, path) {
    const saved = await aws.readParameter(path + name);
    if (saved && checkValue(name, saved, SETUP_KEYS[name]).ok) return saved;
    if (!ask) return null;
    const value = await askValue(name, SETUP_KEYS[name]);
    await aws.putParameter(path + name, value, { overwrite: Boolean(saved) });
    return value;
  }

  // ---- steps -------------------------------------------------------------------------

  async function confirm() {
    // Ask again if the server size changed, because the bill changes with it.
    if ((await aws.readParameter(`${n.setup}APPROVED`)) === c.instanceType) return;
    log(planText(c));
    const a = await ask(`This starts a server that AWS bills for. Type the domain (${c.domain}) to go ahead, or anything else to stop.`);
    if (a.trim().toLowerCase() !== c.domain) throw new Error("Stopped at your request. Nothing was changed.");
    await aws.putParameter(`${n.setup}APPROVED`, c.instanceType, { secret: false, overwrite: true });
  }

  async function certificateTerms() {
    if (await aws.readParameter(`${n.setup}LETSENCRYPT_AGREED`)) return true;
    const a = await ask("The free security certificate comes from Let's Encrypt. Its terms are at https://letsencrypt.org/repository/\nType yes if you agree to them, or press Enter to decide later.");
    if (a.trim().toLowerCase() !== "yes") return false;
    await aws.putParameter(`${n.setup}LETSENCRYPT_AGREED`, new Date().toISOString(), { secret: false });
    return true;
  }

  async function ownSettings() {
    const saved = await have();
    for (const s of wantedSettings(c)) {
      if (saved.has(s.name) || s.from === "kit") continue;
      if (s.from === "generated") {
        await aws.putParameter(n.settings + s.name, randomBytes(s.bytes).toString("hex"));
        log(`${s.name}: created`);
        continue;
      }
      const value = await askValue(s.name, s, { optional: !s.required });
      if (value === null) continue;
      await aws.putParameter(n.settings + s.name, value);
      log(`${s.name}: saved`);
    }
  }

  async function stripeAccountProblem(api, key) {
    if (!key.startsWith(`rk_${c.stripe.mode}_`)) return `the Stripe key is not a ${c.stripe.mode} key`;
    if (!c.stripe.accountId) return "";
    const account = await api.account();
    if (account && account.id !== c.stripe.accountId) return `the Stripe key belongs to ${account.name || "another account"} (${account.id}), not ${c.stripe.accountId}`;
    return "";
  }

  async function setUpStripe() {
    if (!c.stripe || (await have()).has("STRIPE_WEBHOOK_SECRET")) return;
    const key = await setupKey("STRIPE_SETUP_KEY", n.setup);
    const api = stripe(http, key);
    const wrong = await stripeAccountProblem(api, key);
    if (wrong) throw new Error(`Wrong Stripe key: ${wrong}. Run this again with --replace STRIPE_SETUP_KEY.`);
    const old = await api.webhooksFor(webhookUrl);
    if (old.length) {
      // Stripe shows the secret only when a webhook is made, and deleting someone's webhook is not ours to do.
      log(`Stripe already has a webhook for ${webhookUrl}, and its secret cannot be read again. Delete it in Stripe if it is not in use, then run this again. Skipping it for now.`);
      return;
    }
    const hook = await api.createWebhook(webhookUrl, c.stripe.events, c.name);
    await saveOrUndo("STRIPE_WEBHOOK_SECRET", hook.secret, () => api.deleteWebhook(hook.id));
    log("Stripe webhook: created, and its secret is saved");
  }

  /** Saves a value that is shown only once. If saving fails, removes what was just made so a retry is clean. */
  async function saveOrUndo(name, raw, undo) {
    try {
      const r = checkValue(name, raw);
      if (!r.ok) throw new Error(`${name}: ${r.problem}`);
      await aws.putParameter(n.settings + name, r.value);
    } catch (e) {
      await undo().catch(() => log(`Could not remove the unused item behind ${name}. Remove it by hand before trying again.`));
      throw e;
    }
  }

  async function setUpEmail() {
    if (!c.email) return [];
    const key = await setupKey("RESEND_MASTER_KEY", n.shared);
    const api = resend(http, key);
    let domain = await api.domain(c.domain);
    if (!domain) {
      domain = await api.createDomain(c.domain);
      log("Resend domain: added");
    }
    if (!(await have()).has("RESEND_API_KEY")) {
      const made = await api.createKey(`${c.name} site`, domain.id);
      await saveOrUndo("RESEND_API_KEY", made.token, () => api.deleteKey(made.id));
      log("Email key for this site: created and saved");
    }
    return domain.records ?? [];
  }

  async function setUpBucket() {
    const own = ["--bucket", n.bucket, "--expected-bucket-owner", c.awsAccountId];
    const exists = await aws.run(["s3api", "head-bucket", ...own]).then(() => true, (e) => {
      if (/404|Not Found|NoSuchBucket/.test(e.message)) return false;
      throw e;
    });
    if (!exists) {
      const where = c.region === "us-east-1" ? [] : ["--create-bucket-configuration", `LocationConstraint=${c.region}`];
      await aws.run(["s3api", "create-bucket", "--bucket", n.bucket, ...where]);
      log("Storage bucket: created");
    }
    await aws.run(["s3api", "put-public-access-block", ...own, "--public-access-block-configuration", "BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true"]);
    await aws.run(["s3api", "put-bucket-versioning", ...own, "--versioning-configuration", "Status=Enabled"]);
    const rules = {
      Rules: [
        { ID: "backups", Status: "Enabled", Filter: { Prefix: "backups/" }, Expiration: { Days: 90 }, NoncurrentVersionExpiration: { NoncurrentDays: 30 } },
        { ID: "old-copies", Status: "Enabled", Filter: { Prefix: "status/" }, NoncurrentVersionExpiration: { NoncurrentDays: 7 } },
      ],
    };
    await aws.run(["s3api", "put-bucket-lifecycle-configuration", ...own, "--lifecycle-configuration", JSON.stringify(rules)]);
  }

  async function upload(key, content) {
    const dir = mkdtempSync(join(tmpdir(), "site-kit-"));
    try {
      const f = join(dir, "file");
      writeFileSync(f, content, { mode: 0o600 });
      await aws.run(["s3api", "put-object", "--bucket", n.bucket, "--expected-bucket-owner", c.awsAccountId, "--key", key, "--body", f]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }

  async function uploadKit(leAgreed) {
    const dir = mkdtempSync(join(tmpdir(), "site-kit-"));
    try {
      for (const d of ["lib", "server"]) cpSync(join(KIT, d), join(dir, "kit", d), { recursive: true });
      writeFileSync(join(dir, "kit", "site.json"), JSON.stringify(c, null, 2));
      writeFileSync(join(dir, "kit", "site.conf"), siteConf(c, { leAgreed }));
      // Same input gives the same file, so the server only reinstalls the kit when something changed.
      execFileSync("tar", ["--sort=name", "--mtime=@0", "--owner=0", "--group=0", "--numeric-owner", "--mode=u=rwX,go=rX", "-cf", "kit.tar", "kit"], { cwd: dir });
      const tar = readFileSync(join(dir, "kit.tar"));
      await upload("kit/kit.tar", tar);
      await upload("kit/kit.tar.sha256", `${createHash("sha256").update(tar).digest("hex")}\n`);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }

  async function stack() {
    try {
      return (await aws.run(["cloudformation", "describe-stacks", "--stack-name", n.stack])).Stacks[0];
    } catch (e) {
      if (/does not exist/.test(e.message)) return null;
      throw e;
    }
  }
  const serverIp = (s) => s?.Outputs?.find((o) => o.OutputKey === "PublicIp")?.OutputValue;

  async function setUpServer() {
    const old = await stack();
    if (old && /^(ROLLBACK_|CREATE_FAILED|DELETE_)/.test(old.StackStatus)) {
      throw new Error(`An earlier try left the AWS stack ${n.stack} in the state ${old.StackStatus}. Delete that stack in CloudFormation, then run this again.`);
    }
    const params = [`SiteName=${c.name}`, `BucketName=${n.bucket}`, `InstanceType=${c.instanceType}`];
    // The system image is picked once. Changing it later would replace the server and its disk.
    if (!old) params.push(`ImageId=${(await aws.run(["ssm", "get-parameter", "--name", AMI])).Parameter.Value}`);
    log(old ? "Server: checking for changes" : "Server: starting it (a few minutes)");
    await aws.run(
      ["cloudformation", "deploy", "--template-file", join(KIT, "server", "stack.json"), "--stack-name", n.stack, "--capabilities", "CAPABILITY_IAM", "--no-fail-on-empty-changeset", "--parameter-overrides", ...params],
      "",
      { text: true },
    );
    const ip = serverIp(await stack());
    if (!ip) throw new Error("AWS finished, but gave no server address.");
    return ip;
  }

  async function run() {
    await confirm();
    const leAgreed = await certificateTerms();
    await ownSettings();
    const emailRecords = await setUpEmail();
    await setUpStripe();
    await setUpBucket();
    await uploadKit(leAgreed);
    const ip = await setUpServer();
    const records = dnsRecords(c, ip, emailRecords);
    // Claude can read this file and enter the records, so nobody has to copy them.
    await upload("status/dns.json", JSON.stringify({ domain: c.domain, records }, null, 2));
    log("\nDNS records this domain needs (leave its other MX and TXT records alone, and remove any AAAA record on @ or www):");
    for (const r of records) log(`  ${r.type}  ${r.name}  ${r.priority != null ? `${r.priority} ` : ""}${r.value}`);
    if (c.google) {
      log("\nFor the Google sign-in key, enter exactly:");
      log(`  Authorized JavaScript origin: ${n.url}`);
      log(`  Authorized redirect URI:      ${n.url}${c.google.callbackPath}`);
    }
  }

  async function replace(name) {
    const spec = wantedSettings(c).find((s) => s.name === name);
    const setupSpec = SETUP_KEYS[name];
    if (!spec && !setupSpec) throw new Error(`${name} is not a setting this site uses.`);
    const path = spec ? n.settings : name === "RESEND_MASTER_KEY" ? n.shared : n.setup;
    const value = await askValue(name, spec ?? setupSpec);
    await aws.putParameter(path + name, value, { overwrite: true });
    log(`${name}: saved.${spec ? " The server picks it up by itself within about 5 minutes." : ""}`);
  }

  // ---- report ------------------------------------------------------------------------

  async function get(url, opts) {
    try {
      const res = await http(url, { redirect: "manual", signal: AbortSignal.timeout(20_000), ...opts });
      return { status: res.status, location: res.headers?.get?.("location") ?? "" };
    } catch {
      return { status: 0, location: "" };
    }
  }

  async function serverStatus() {
    const dir = mkdtempSync(join(tmpdir(), "site-kit-"));
    try {
      const f = join(dir, "s");
      await aws.run(["s3api", "get-object", "--bucket", n.bucket, "--expected-bucket-owner", c.awsAccountId, "--key", "status/server.json", f]);
      return JSON.parse(readFileSync(f, "utf8"));
    } catch {
      return null;
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }

  async function check({ testEmail = false } = {}) {
    const rows = [];
    const add = (name, state, detail) => rows.push({ name, state, detail });
    const saved = await have();

    for (const s of wantedSettings(c)) {
      if (saved.has(s.name)) add(s.name, "ok", "saved");
      else if (s.required) add(s.name, "problem", "missing");
      else if (s.group === "google") add(s.name, "you", "create it in Google Cloud, then run the setup line again");
    }

    const st = await stack();
    const ip = serverIp(st);
    add("Server", ip ? "ok" : "problem", ip ? `running at ${ip}` : "not created yet");

    const status = await serverStatus();
    if (!status) add("Server report", "waiting", "none yet; a new server needs about 10 minutes");
    else {
      const age = Math.round((Date.now() - Date.parse(status.at)) / 60_000);
      const late = !(age <= 20);
      add("Server report", late ? "problem" : "ok", `last sent ${age} minutes ago`);
      for (const p of status.problems ?? []) add("Server", "problem", p);
      add("Backup", status.lastBackup ? "ok" : "waiting", status.lastBackup ? `last one ${status.lastBackup}` : "none yet");
    }

    const seen = ip ? await dns(c.domain).catch(() => []) : [];
    const pointed = seen.length === 1 && seen[0] === ip;
    if (ip) add("Domain", pointed ? "ok" : "waiting", pointed ? "points at the server" : `add the DNS records; ${c.domain} should point only at ${ip}`);

    if (pointed) {
      if (!(await aws.readParameter(`${n.setup}LETSENCRYPT_AGREED`))) add("Security certificate", "you", "run the setup line again and answer the certificate question");
      for (const p of [c.healthPath, ...c.smokePaths]) {
        const r = await get(n.url + p);
        add(`Page ${p}`, r.status === 200 ? "ok" : "problem", r.status === 200 ? "loads over https" : `answered ${r.status || "nothing"} (a new certificate can take 10 minutes)`);
      }
      if (c.www) {
        const r = await get(`https://www.${c.domain}/`);
        const good = r.status === 301 && r.location === `${n.url}/`;
        add("www", good ? "ok" : "problem", good ? "sends visitors to the main address" : `answered ${r.status || "nothing"}`);
      }
      if (c.stripe) {
        // An unsigned message must be refused. That proves the address exists and checks signatures.
        const r = await get(webhookUrl, { method: "POST", body: "{}", headers: { "Content-Type": "application/json" } });
        const good = [400, 401, 403].includes(r.status);
        add("Stripe address", good ? "ok" : "problem", good ? "refuses unsigned messages, as it should" : `answered ${r.status || "nothing"} to an unsigned message; it should refuse it`);
      }
    }

    if (c.stripe) await stripeRow(add);
    if (c.email) await emailRow(add, testEmail);
    return rows;
  }

  async function stripeRow(add) {
    const key = await aws.readParameter(`${n.setup}STRIPE_SETUP_KEY`);
    if (!key) return add("Stripe webhook", "problem", "no setup key saved");
    try {
      const api = stripe(http, key);
      const wrong = await stripeAccountProblem(api, key);
      if (wrong) return add("Stripe account", "problem", wrong);
      const account = await api.account();
      add("Stripe account", account ? "ok" : "you", account ? `${account.name || "unnamed"} (${account.id})` : "the key may not read the account name; check in Stripe that the key is in the right account");
      const hooks = await api.webhooksFor(webhookUrl);
      const missing = c.stripe.events.filter((e) => !hooks[0]?.enabled_events.some((x) => x === e || x === "*"));
      if (!hooks.length) add("Stripe webhook", "problem", "not found in Stripe");
      else if (hooks.length > 1) add("Stripe webhook", "problem", `${hooks.length} webhooks point at the same address; keep one`);
      else if (hooks[0].status !== "enabled") add("Stripe webhook", "problem", "switched off in Stripe");
      else if (missing.length) add("Stripe webhook", "problem", `does not send ${missing.join(", ")}`);
      else add("Stripe webhook", "ok", "on, with every event");
    } catch (e) {
      add("Stripe webhook", "problem", e.message);
    }
  }

  async function emailRow(add, testEmail) {
    const key = await aws.readParameter(`${n.shared}RESEND_MASTER_KEY`);
    if (!key) return add("Email", "problem", "no Resend key saved");
    try {
      const api = resend(http, key);
      let d = await api.domain(c.domain);
      if (!d) return add("Email", "problem", "the domain is not in Resend");
      if (d.status !== "verified") {
        await api.verify(d.id);
        await sleep(5000);
        d = (await api.domain(c.domain)) ?? d;
      }
      if (d.status !== "verified") return add("Email", "waiting", "Resend has not confirmed the DNS records yet");
      add("Email", "ok", "the domain is confirmed");
      if (testEmail) {
        const to = (await aws.readParameter(`${n.settings}ADMIN_EMAILS`)).split(",")[0];
        // Sent with the site's own key, so this proves the key the site uses.
        const own = resend(http, await aws.readParameter(`${n.settings}RESEND_API_KEY`));
        await own.send({ from: c.email.from, to: [to], subject: `Test email from ${c.domain}`, text: `Email from ${c.domain} works. Sent by the site setup kit.` });
        add("Test email", "ok", "sent; check your inbox and spam folder");
      }
    } catch (e) {
      add("Email", "problem", e.message);
    }
  }

  return { checkAccount, run, replace, check, setUpStripe, setUpEmail, ownSettings, uploadKit };
}

