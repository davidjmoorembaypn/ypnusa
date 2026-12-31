import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readlinkSync, rmSync, writeFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";
import { promisify } from "node:util";
import { names, parseConfig } from "../../site-kit/lib/config.mjs";
import { createSetup, dnsRecords, planText, siteConf } from "../../site-kit/lib/setup-core.mjs";
import { checkValue, envLine } from "../../site-kit/lib/settings.mjs";

const KIT = join(process.cwd(), "site-kit");
const run = promisify(execFile);
const example = () => ({
  ...JSON.parse(readFileSync(join(KIT, "site.example.json"), "utf8")),
  awsAccountId: "111122223333",
  repo: "owner/site",
});
const conf = (over: object = {}) => parseConfig(JSON.stringify({ ...example(), ...over }));

const RK = `rk_live_${"a1".repeat(20)}`;
const RE = `re_${"b2".repeat(12)}`;
const WH = `whsec_${"c3".repeat(16)}`;

describe("site-kit: values", () => {
  it("keeps one copy of a key pasted three times, however it was glued", () => {
    for (const raw of [RE.repeat(3), `${RE}\n${RE}\n${RE}`, ` ${RE} ${RE} ${RE} `]) {
      const r = checkValue("RESEND_API_KEY", raw);
      assert.equal(r.ok && r.value, RE);
      assert.match(String(r.note), /3 times/);
    }
  });
  it("refuses the wrong kind of key and never repeats it", () => {
    for (const [name, raw] of [
      ["STRIPE_SETUP_KEY", `sk_live_${"z".repeat(40)}`],
      ["STRIPE_WEBHOOK_SECRET", RE],
      ["RESEND_API_KEY", RE + `re_${"d4".repeat(12)}`],
      ["GOOGLE_OAUTH_CLIENT_ID", "not-a-google-client-id"],
      ["RESEND_API_KEY", `${RE}\nEVIL=1`],
    ]) {
      const r = checkValue(name, raw);
      assert.equal(r.ok, false, name);
      assert.ok(!String(r.problem).includes(raw.slice(8)), name);
    }
  });
  it("quotes values for the service file and refuses line breaks", () => {
    assert.equal(envLine("A", 'x"y\\z $5'), 'A="x\\"y\\\\z \\$5"');
    assert.throws(() => envLine("A", "x\nB=1"));
  });
});

describe("site-kit: site file", () => {
  it("accepts the example once the account and repo are filled in", () => {
    assert.equal(names(conf()).bucket, "site-example-111122223333-us-east-2");
    assert.match(planText(conf()), /costs money every month/);
  });
  it("refuses mistakes and anything that could reach a shell", () => {
    assert.throws(() => parseConfig(readFileSync(join(KIT, "site.example.json"), "utf8")), /awsAccountId/);
    for (const bad of [
      { domain: "www.example.com" },
      { domain: "https://example.com" },
      { domain: "example.com'; id" },
      { name: "a b" },
      { repo: "x/$(id)" },
      { healthPath: "/a b" },
      { plainSettings: { MY_API_KEY: "x" } },
      { plainSettings: { NODE_OPTIONS: "x" } },
      { email: { from: "me@other.com" } },
    ]) assert.throws(() => conf(bad), JSON.stringify(bad));
  });
  it("writes shell settings bash reads back unchanged", async () => {
    const { stdout } = await run("bash", ["-c", `${siteConf(conf(), { leAgreed: true })}\necho "$SITE_DOMAIN $SITE_WWW $SITE_LE_AGREED"`]);
    assert.equal(stdout, "example.com 1 1\n");
  });
  it("lists DNS records, with the mail priority", () => {
    const rows = dnsRecords(conf(), "203.0.113.9", [{ type: "MX", name: "send", value: "mail", priority: 10 }]);
    assert.deepEqual(rows.map((r: { type: string; name: string }) => `${r.type} ${r.name}`), ["A @", "CNAME www", "MX send"]);
    assert.equal((rows[2] as { priority?: number }).priority, 10);
  });
});

// Stand-ins for AWS, Stripe, Resend and the keyboard.
function world({ account = "111122223333", stripeAccount = "acct_right", failPut = "" } = {}) {
  const params = new Map<string, string>();
  const objects = new Map<string, Buffer>();
  const hooks: { id: string; url: string; status: string; enabled_events: string[] }[] = [];
  const domains: { id: string; name: string; status: string; records: unknown[] }[] = [];
  const keys: string[] = [];
  const calls: string[] = [];
  const asked: string[] = [];
  const logs: string[] = [];
  let stack: { StackStatus: string; Outputs: { OutputKey: string; OutputValue: string }[] } | null = null;
  const err = (m: string) => Object.assign(new Error(m), { code: "" });
  const aws = {
    account: async () => account,
    parameterNames: async (p: string) => [...params.keys()].filter((k) => k.startsWith(p)),
    readParameter: async (k: string) => params.get(k) ?? null,
    putParameter: async (k: string, v: string, { overwrite = false } = {}) => {
      if (failPut && k.endsWith(failPut)) throw err("AWS: no");
      if (params.has(k) && !overwrite) throw err("AWS: ParameterAlreadyExists");
      params.set(k, v);
    },
    run: async (a: string[]) => {
      calls.push(a.join(" "));
      const arg = (f: string) => a[a.indexOf(f) + 1];
      if (a[1] === "head-bucket") throw err("AWS: An error occurred (404): Not Found");
      if (a[1] === "put-object") objects.set(arg("--key"), readFileSync(arg("--body")));
      if (a[1] === "get-object") throw err("AWS: NoSuchKey");
      if (a[1] === "get-parameter") return { Parameter: { Value: "ami-123" } };
      if (a[1] === "describe-stacks") {
        if (!stack) throw err("AWS: Stack does not exist");
        return { Stacks: [stack] };
      }
      if (a[1] === "deploy") stack = { StackStatus: "CREATE_COMPLETE", Outputs: [{ OutputKey: "PublicIp", OutputValue: "203.0.113.9" }] };
      return {};
    },
  };
  const http = async (url: string, o: { method?: string; body?: string } = {}) => {
    const m = o.method ?? "GET";
    const path = new URL(url).pathname;
    calls.push(`${m} ${path}`);
    const ok = (d: unknown) => new Response(JSON.stringify(d), { status: 200 });
    if (url.includes("api.stripe.com")) {
      if (path === "/v1/account") return ok({ id: stripeAccount, settings: { dashboard: { display_name: "Test Co" } } });
      if (m === "GET") return ok({ data: hooks, has_more: false });
      if (m === "DELETE") return ok({ deleted: hooks.splice(0).length });
      const form = new URLSearchParams(o.body);
      hooks.push({ id: "we_1", url: form.get("url")!, status: "enabled", enabled_events: form.getAll("enabled_events[]") });
      return ok({ id: "we_1", secret: WH });
    }
    if (path === "/domains" && m === "GET") return ok({ data: domains, has_more: false });
    if (path === "/domains") {
      domains.push({ id: "d1", name: "example.com", status: "not_started", records: [{ type: "TXT", name: "resend._domainkey", value: "p=1" }] });
      return ok(domains[0]);
    }
    if (path === "/domains/d1") return ok(domains[0]);
    if (path === "/api-keys") {
      const body = JSON.parse(o.body!);
      assert.equal(body.permission, "sending_access");
      assert.equal(body.domain_id, "d1");
      keys.push("k1");
      return ok({ id: "k1", token: RE });
    }
    if (path === "/api-keys/k1") return ok({ deleted: keys.pop() });
    return ok({});
  };
  const answers: Record<string, string> = { "Type the domain": "example.com", "Type yes": "yes", email: "owner@example.com", "Stripe restricted": RK, "Resend key": `${RE}${RE}` };
  const ask = async (q: string, { hidden = false } = {}) => {
    asked.push(`${hidden ? "hidden" : "shown"}:${q}`);
    return Object.entries(answers).find(([k]) => q.includes(k))?.[1] ?? "";
  };
  const make = (over: object = {}) =>
    createSetup({ config: conf(over), aws, http, ask, dns: async () => [], log: (m: string) => logs.push(m), sleep: async () => {} });
  return { make, params, objects, hooks, keys, calls, asked, logs, answers };
}

describe("site-kit: setup", () => {
  it("sets everything up, hides every key, and changes nothing the second time", async () => {
    const w = world();
    await w.make().run();
    assert.equal(w.params.get("/sites/example/STRIPE_WEBHOOK_SECRET"), WH);
    assert.equal(w.params.get("/sites/example/RESEND_API_KEY"), RE);
    assert.equal(w.params.get("/site-kit/shared/RESEND_MASTER_KEY"), RE);
    assert.match(w.params.get("/sites/example/SESSION_SECRET")!, /^[0-9a-f]{64}$/);
    assert.equal(w.hooks[0].url, "https://example.com/api/webhooks/stripe");
    assert.ok(w.asked.filter((q) => /key|secret|token/i.test(q)).every((q) => q.startsWith("hidden:")));
    const said = [...w.logs, ...w.calls, ...[...w.objects.values()].map(String)].join("\n");
    for (const secret of [RK, RE, WH, w.params.get("/sites/example/SESSION_SECRET")!]) assert.ok(!said.includes(secret));

    const [kit, params] = [w.objects.get("kit/kit.tar")!, JSON.stringify([...w.params])];
    w.calls.length = 0;
    await w.make().run();
    assert.equal(JSON.stringify([...w.params]), params);
    assert.ok(kit.equals(w.objects.get("kit/kit.tar")!), "the kit file is the same, so the server does not reinstall it");
    assert.ok(!w.calls.some((c) => /^(POST|DELETE)/.test(c)));
    assert.ok(!w.calls.some((c) => c.includes("ImageId=")), "a later run never changes the system image");
    const report = await w.make().check();
    assert.ok(report.some((r: { name: string; state: string }) => r.name === "Stripe webhook" && r.state === "ok"));
  });
  it("stops before anything when the owner does not type the domain", async () => {
    const w = world();
    w.answers["Type the domain"] = "no";
    await assert.rejects(w.make().run(), /Nothing was changed/);
    assert.equal(w.params.size + w.calls.length, 0);
  });
  it("refuses the wrong AWS account", async () => {
    await assert.rejects(world({ account: "999999999999" }).make().checkAccount(), /belongs in 111122223333/);
  });
  it("refuses a Stripe key from another account", async () => {
    const w = world({ stripeAccount: "acct_other" });
    const s = { ...example().stripe, accountId: "acct_right" };
    await assert.rejects(w.make({ stripe: s }).setUpStripe(), /Wrong Stripe key/);
    assert.equal(w.hooks.length, 0);
  });
  it("removes the webhook or key it just made if its secret could not be saved", async () => {
    const w = world({ failPut: "STRIPE_WEBHOOK_SECRET" });
    await assert.rejects(w.make().setUpStripe());
    assert.equal(w.hooks.length, 0);
    const e = world({ failPut: "/RESEND_API_KEY" });
    await assert.rejects(e.make().setUpEmail());
    assert.equal(e.keys.length, 0);
  });
  it("never deletes a webhook it did not make", async () => {
    const w = world();
    w.hooks.push({ id: "we_old", url: "https://example.com/api/webhooks/stripe", status: "enabled", enabled_events: ["*"] });
    await w.make().setUpStripe();
    assert.deepEqual(w.hooks.map((h) => h.id), ["we_old"]);
    assert.match(w.logs.join(), /cannot be read again/);
  });
});

describe("site-kit: server files", () => {
  it("keeps the server away from the setup keys and out of SSH", () => {
    const r = JSON.parse(readFileSync(join(KIT, "server/stack.json"), "utf8")).Resources;
    const deny = r.Role.Properties.Policies[0].PolicyDocument.Statement.find((s: { Effect: string }) => s.Effect === "Deny");
    assert.ok(deny.NotResource.every((x: { "Fn::Sub": string }) => x["Fn::Sub"].includes("parameter/sites/${SiteName}")));
    assert.deepEqual(r.Firewall.Properties.SecurityGroupIngress.map((x: { FromPort: number }) => x.FromPort), [80, 443]);
  });
  it("writes web settings for before and after the certificate", async () => {
    const dir = mkdtempSync(join(tmpdir(), "kit-web-"));
    writeFileSync(join(dir, "site.conf"), siteConf(conf(), { leAgreed: true }));
    const env = { ...process.env, SITE_CONF: join(dir, "site.conf"), SITE_LE_LIVE: dir };
    const render = async () => (await run("bash", [join(KIT, "server/web.sh"), "--render"], { env })).stdout;
    assert.ok(!(await render()).includes(":443"));
    mkdirSync(join(dir, "example.com"));
    writeFileSync(join(dir, "example.com/fullchain.pem"), "x");
    const tls = await render();
    assert.ok(tls.includes("RewriteRule ^/?(.*)$ https://example.com/$1 [R=301,L]"));
    assert.ok(tls.includes("Redirect permanent / https://example.com/"));
    rmSync(dir, { recursive: true });
  });
});

describe("site-kit: server jobs", () => {
  let root: string;
  let site: Server;
  let github: Server;
  let env: NodeJS.ProcessEnv;
  let tag = "app-build-aaaaaaa";
  let bundle: Buffer;
  let badSum = false;
  const at = (p: string) => join(root, p);
  const job = (name: string) =>
    run(process.execPath, [join(KIT, "server", name)], { env }).then((r) => ({ code: 0, out: r.stdout }), (e) => ({ code: e.code as number, out: `${e.stdout}${e.stderr}` }));
  const settings = (over: Record<string, string> = {}) => {
    const all: Record<string, string> = {
      SESSION_SECRET: "a".repeat(64), ADMIN_TOKEN: "b".repeat(48), CRON_SECRET: "c".repeat(48),
      ADMIN_EMAILS: "owner@example.com", STRIPE_WEBHOOK_SECRET: WH, RESEND_API_KEY: RE, ...over,
    };
    writeFileSync(at("params.json"), JSON.stringify({ Parameters: Object.entries(all).map(([k, v]) => ({ Name: `/sites/example/${k}`, Value: v })) }));
  };
  const build = async (body: string) => {
    mkdirSync(at("b/nodejs"), { recursive: true });
    writeFileSync(at("b/nodejs/server.js"), body);
    await run("tar", ["-czf", at("b.tgz"), "-C", at("b"), "nodejs"]);
    bundle = readFileSync(at("b.tgz"));
  };
  const listen = (s: Server) => new Promise<string>((r) => s.listen(0, "127.0.0.1", () => r(String((s.address() as AddressInfo).port))));

  before(async () => {
    root = mkdtempSync(join(tmpdir(), "kit-server-"));
    for (const d of ["bin", "opt/site/releases", "etc/site", "var/lib/site", "var/lib/site-kit", "backups"]) mkdirSync(at(d), { recursive: true });
    writeFileSync(at("site.json"), JSON.stringify({ ...conf(), healthPath: "/api/health" }));
    writeFileSync(at("site.conf"), siteConf(conf(), { leAgreed: true }));
    writeFileSync(at("bin/aws"), `#!/bin/bash\ncase "$*" in *get-parameters-by-path*) cat "${root}/params.json";; *"s3 cp"*) echo "$*" >> "${root}/s3.log"; [[ "$*" == *report.json* ]] && cp "${root}/var/lib/site-kit/report.json" "${root}/sent.json";; esac\nexit 0\n`);
    writeFileSync(at("bin/systemctl"), `#!/bin/bash\necho "$*" >> "${root}/systemctl.log"\n`);
    for (const b of ["aws", "systemctl"]) chmodSync(at(`bin/${b}`), 0o755);
    // Plays the website: healthy unless the installed build or a setting says BROKEN.
    site = createServer((_q, res) => {
      const cur = at("opt/site/current/server.js");
      const text = existsSync(cur) ? readFileSync(cur, "utf8") + readFileSync(at("etc/site/app.env"), "utf8") : "BROKEN";
      res.statusCode = text.includes("BROKEN") ? 500 : 200;
      res.end("{}");
    });
    github = createServer((q, res) => {
      const url = `http://127.0.0.1:${(github.address() as AddressInfo).port}`;
      if (q.url!.includes("/releases/latest")) {
        return res.end(JSON.stringify({ tag_name: tag, assets: ["app-build.tar.gz", "app-build.tar.gz.sha256"].map((name) => ({ name, url: `${url}/${name}` })) }));
      }
      if (q.url!.endsWith(".sha256")) return res.end(`${badSum ? "0".repeat(64) : createHash("sha256").update(bundle).digest("hex")}  app-build.tar.gz\n`);
      res.end(bundle);
    });
    const [sitePort, ghPort] = await Promise.all([listen(site), listen(github)]);
    env = {
      ...process.env, PATH: `${at("bin")}:${process.env.PATH}`, SITE_ROOT: root, SITE_JSON: at("site.json"), SITE_CONF: at("site.conf"),
      SITE_DATA: at("var/lib/site"), SITE_BACKUPS: at("backups"), SITE_STATE: at("var/lib/site-kit"), SITE_PORT: sitePort,
      SITE_GITHUB_API: `http://127.0.0.1:${ghPort}`, SITE_OWNER: `${process.getuid?.()}:${process.getgid?.()}`, SITE_WAIT_MS: "20",
    };
  });
  after(() => {
    site.close();
    github.close();
    rmSync(root, { recursive: true, force: true });
  });
  const live = () => readlinkSync(at("opt/site/current")).split("/").pop();
  const appEnv = () => readFileSync(at("etc/site/app.env"), "utf8");

  it("loads settings, then installs the first release", async () => {
    settings({ GITHUB_READ_TOKEN: `github_pat_${"x".repeat(60)}` });
    const s = await job("load-settings.mjs");
    assert.equal(s.code, 0, s.out);
    assert.ok(appEnv().includes(`RESEND_API_KEY="${RE}"`));
    assert.ok(!appEnv().includes("github_pat_"), "the website is never given the GitHub key");
    assert.ok(!s.out.includes(RE));
    await build("ok 1");
    const u = await job("update.mjs");
    assert.equal(u.code, 0, u.out);
    assert.equal(live(), "app-build-aaaaaaa");
    assert.match((await job("update.mjs")).out, /is the newest/);
  });
  it("keeps the old value when a saved one is wrong, and says so", async () => {
    settings({ RESEND_API_KEY: "oops" });
    assert.equal((await job("load-settings.mjs")).code, 0);
    assert.ok(appEnv().includes(`RESEND_API_KEY="${RE}"`));
    await job("status.mjs");
    assert.match(readFileSync(at("sent.json"), "utf8"), /RESEND_API_KEY was not used/);
  });
  it("puts the old settings back when new ones break the site, once", async () => {
    const good = appEnv();
    settings({ ADMIN_EMAILS: "BROKEN@example.com" });
    assert.equal((await job("load-settings.mjs")).code, 1);
    assert.equal(appEnv(), good);
    const restarts = readFileSync(at("systemctl.log"), "utf8");
    assert.match((await job("load-settings.mjs")).out, /not tried again/);
    assert.equal(readFileSync(at("systemctl.log"), "utf8"), restarts);
    settings();
    assert.equal((await job("load-settings.mjs")).code, 0);
  });
  it("keeps everything when AWS returns nothing", async () => {
    const good = appEnv();
    writeFileSync(at("params.json"), "{}");
    assert.equal((await job("load-settings.mjs")).code, 1);
    assert.equal(appEnv(), good);
    settings();
  });
  it("refuses a download that does not match its checksum", async () => {
    tag = "app-build-bbbbbbb";
    await build("ok 2");
    badSum = true;
    assert.match((await job("update.mjs")).out, /checksum/);
    badSum = false;
    assert.equal(live(), "app-build-aaaaaaa");
  });
  it("puts the old release back when the new one breaks, after a backup", async () => {
    tag = "app-build-ccccccc";
    await build("BROKEN");
    writeFileSync(at("var/lib/site/store.json"), "{}");
    const u = await job("update.mjs");
    assert.equal(u.code, 1);
    assert.match(u.out, /app-build-aaaaaaa was put back/);
    assert.equal(live(), "app-build-aaaaaaa");
    assert.match(readFileSync(at("s3.log"), "utf8"), /backups\/data-/);
    assert.match((await job("update.mjs")).out, /not tried again/);
    tag = "app-build-ddddddd";
    await build("ok 3");
    assert.equal((await job("update.mjs")).code, 0);
    assert.equal(live(), "app-build-ddddddd");
  });
});
