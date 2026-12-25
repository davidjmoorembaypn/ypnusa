// Runs while the test copy is built. Points every live checkout, billing and site link in the
// build at the test copy itself, then fails the build if a live payment link is left.
import fs from "node:fs";
import path from "node:path";

const root = process.argv[2];
const HOME = "http://localhost:3000";
const RULES = [
  [/https:\/\/(?:buy|billing)\.stripe\.com\/[A-Za-z0-9_\/]*/g, `${HOME}/test-copy/payments-off`],
  [/https:\/\/(?:www\.|app\.)?ypnus\.com(?![A-Za-z0-9.-])/g, HOME],
];
const LIVE_PAYMENT = /(?:buy|billing)\.stripe\.com\/[A-Za-z0-9]/;

function* files(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name !== "node_modules") yield* files(full);
    } else if (/\.(?:js|cjs|mjs|json|html|rsc|txt|xml|body|meta|webmanifest)$/.test(entry.name)) yield full;
  }
}

let changed = 0;
const left = [];
for (const file of files(root)) {
  const before = fs.readFileSync(file, "utf8");
  let after = before;
  for (const [find, put] of RULES) after = after.replace(find, put);
  if (after !== before) {
    fs.writeFileSync(file, after);
    changed += 1;
  }
  if (LIVE_PAYMENT.test(after)) left.push(path.relative(root, file));
}
if (left.length > 0) {
  console.error(`Stopped: live payment links are still in ${left.length} file(s): ${left.slice(0, 5).join(", ")}`);
  process.exit(1);
}
if (changed === 0) {
  console.error("Stopped: nothing was replaced, so the build does not look like ypnus.com.");
  process.exit(1);
}
console.log(`Live links replaced in ${changed} files.`);
