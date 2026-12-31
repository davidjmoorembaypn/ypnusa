#!/usr/bin/env node
// Sets up one site. Run it in AWS CloudShell:
//   node site-kit/setup.mjs site.json              set up, or carry on where it stopped
//   node site-kit/setup.mjs site.json --plan       show what it would do; changes nothing
//   node site-kit/setup.mjs site.json --check      only the final report
//   node site-kit/setup.mjs site.json --replace RESEND_API_KEY     put in a new value
//   node site-kit/setup.mjs site.json --test-email also send one email to the owner
import { readFileSync } from "node:fs";
import { resolve4 } from "node:dns/promises";
import { awsCli } from "./lib/aws.mjs";
import { keyboard } from "./lib/ask.mjs";
import { parseConfig } from "./lib/config.mjs";
import { createSetup, planText, reportText } from "./lib/setup-core.mjs";

const USAGE = "Usage: node site-kit/setup.mjs site.json [--plan | --check | --replace NAME] [--test-email]";

async function main() {
  const args = process.argv.slice(2);
  const file = args.shift();
  if (!file || file.startsWith("-")) throw new Error(USAGE);
  const flags = { plan: false, check: false, testEmail: false, replace: "" };
  while (args.length) {
    const a = args.shift();
    if (a === "--plan") flags.plan = true;
    else if (a === "--check") flags.check = true;
    else if (a === "--test-email") flags.testEmail = true;
    else if (a === "--replace" && args[0]) flags.replace = args.shift();
    else throw new Error(USAGE);
  }
  const config = parseConfig(readFileSync(file, "utf8"));
  if (flags.plan) return console.log(planText(config));

  const setup = createSetup({
    config,
    aws: awsCli(config.region),
    http: fetch,
    ask: flags.check ? null : keyboard(),
    dns: resolve4,
    log: (m) => console.log(m),
  });
  await setup.checkAccount();
  if (flags.replace) await setup.replace(flags.replace);
  else if (!flags.check) await setup.run();
  const report = await setup.check({ testEmail: flags.testEmail });
  console.log(reportText(config, report));
  if (report.some((r) => r.state === "problem")) process.exitCode = 1;
}

main().catch((e) => {
  console.error(`\nSTOPPED: ${e.message}`);
  process.exitCode = 1;
});
