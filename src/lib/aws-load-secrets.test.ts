// Tests for aws/ops/ypnusa-load-secrets.sh. Runs the real script against stub aws, curl and
// systemctl commands and a temporary app.env, so nothing touches AWS or the network.
import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const SCRIPT = path.resolve(process.cwd(), "aws/ops/ypnusa-load-secrets.sh");

function setup(t: TestContext, appEnv: string) {
  const root = mkdtempSync(path.join(tmpdir(), "ls-test-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const params = path.join(root, "params");
  const stubs = path.join(root, "stubs");
  const envFile = path.join(root, "app.env");
  mkdirSync(params);
  mkdirSync(stubs);
  writeFileSync(envFile, appEnv);
  const stub = (name: string, body: string) => {
    writeFileSync(path.join(stubs, name), `#!/usr/bin/env bash\n${body}\n`);
    chmodSync(path.join(stubs, name), 0o755);
  };
  stub("aws", `while [ $# -gt 0 ]; do [ "$1" = --name ] && n="$2"; shift; done; cat "${params}/$(basename "$n")" 2>/dev/null || exit 254`);
  stub("systemctl", `echo "$*" >> "${root}/restarts"`);
  stub("sleep", "exit 0");
  // The app is healthy unless its settings contain the word "broken".
  stub("curl", `grep -q broken "${envFile}" && exit 22; echo '{"ok":true}'`);
  return {
    save: (name: string, value: string) => writeFileSync(path.join(params, name), `${value}\n`),
    settings: () => readFileSync(envFile, "utf8"),
    restarts: () => (existsSync(`${root}/restarts`) ? readFileSync(`${root}/restarts`, "utf8").trim().split("\n").length : 0),
    run: () =>
      spawnSync("bash", [SCRIPT], {
        encoding: "utf8",
        env: { ...process.env, PATH: `${stubs}:${process.env.PATH}`, YPNUSA_LS_ENV: envFile, YPNUSA_LS_STATE_DIR: path.join(root, "state"), YPNUSA_LS_TRIES: "2" },
      }),
  };
}

test("a changed value is loaded with one restart, and never printed", (t) => {
  const s = setup(t, "KEEP=1\nGOOGLE_OAUTH_CLIENT_SECRET=old-value");
  s.save("GOOGLE_OAUTH_CLIENT_SECRET", "new-value");
  const r = s.run();
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.equal(s.settings(), "KEEP=1\nGOOGLE_OAUTH_CLIENT_SECRET=new-value\n");
  assert.doesNotMatch(r.stdout + r.stderr, /new-value|old-value/);
  assert.equal(s.run().status, 0);
  assert.equal(s.restarts(), 1);
});

test("the owner list only grows", (t) => {
  const s = setup(t, 'ADMIN_EMAILS="First@Example.com, second@example.com"\nKEEP=1\n');
  s.save("ADMIN_EMAILS", "new@example.com,second@example.com");
  assert.equal(s.run().status, 0);
  assert.equal(s.settings(), "KEEP=1\nADMIN_EMAILS=first@example.com,second@example.com,new@example.com\n");
  assert.equal(s.run().status, 0);
  assert.equal(s.restarts(), 1);
});

test("the owner list is created when the server has none, and junk is ignored", (t) => {
  const s = setup(t, "KEEP=1\n");
  s.save("ADMIN_EMAILS", "not-an-email");
  assert.equal(s.run().status, 0);
  assert.equal(s.restarts(), 0);
  s.save("ADMIN_EMAILS", "new@example.com");
  assert.equal(s.run().status, 0);
  assert.equal(s.settings(), "KEEP=1\nADMIN_EMAILS=new@example.com\n");
});

test("values that break the app are undone and not tried again until they change", (t) => {
  const s = setup(t, "RESEND_API_KEY=good\n");
  s.save("RESEND_API_KEY", "broken");
  const r = s.run();
  assert.equal(r.status, 1);
  assert.match(r.stderr, /ROLLED BACK/);
  assert.equal(s.settings(), "RESEND_API_KEY=good\n");
  assert.equal(s.restarts(), 2);
  assert.equal(s.run().status, 0);
  assert.equal(s.restarts(), 2);
  s.save("RESEND_API_KEY", "better");
  assert.equal(s.run().status, 0);
  assert.equal(s.settings(), "RESEND_API_KEY=better\n");
});

test("nothing saved in Parameter Store changes nothing", (t) => {
  const s = setup(t, "KEEP=1\n");
  assert.equal(s.run().status, 0);
  assert.equal(s.settings(), "KEEP=1\n");
  assert.equal(s.restarts(), 0);
});
