/**
 * Backlink tooling for ypnus.com. See docs/BACKLINK_STRATEGY.md.
 *
 *   npm run backlinks -- disavow     build ops/backlinks/disavow.txt from the newest snapshot
 *   npm run backlinks -- prospects   build ops/backlinks/prospects.csv from the newest link gap
 *   npm run backlinks -- pitches     build ops/backlinks/pitches/<county>.md data pitch drafts
 *   npm run backlinks -- check       fetch every page in placements.csv and report on its link
 *
 * The first three only read and write files in this repo. "check" fetches the pages listed in
 * ops/backlinks/placements.csv (pages that already link here) and nothing else. No command
 * submits a form, posts anywhere or sends an email.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { REPORT_COUNTIES } from "@/content/market-report";
import {
  buildDisavowFile,
  countyDataPitch,
  findLinkTo,
  judgeReferringDomains,
  prospectsCsv,
  rankProspects,
  type BacklinkRow,
  type GapRow,
  type ProspectRule,
} from "@/lib/backlinks";

const DIR = join(process.cwd(), "ops/backlinks");
const SNAPSHOTS = join(DIR, "snapshots");
const ORIGIN = "https://ypnus.com";
const HOST = "ypnus.com";

/** The newest snapshots/<prefix>-YYYY-MM-DD.json and the date in its name. */
function newestSnapshot(prefix: string): { path: string; date: string } {
  const files = readdirSync(SNAPSHOTS)
    .filter((name) => name.startsWith(`${prefix}-`) && name.endsWith(".json"))
    .sort();
  const name = files[files.length - 1];
  if (!name) throw new Error(`No ${prefix}-<date>.json in ${SNAPSHOTS}`);
  return { path: join(SNAPSHOTS, name), date: name.slice(prefix.length + 1, -".json".length) };
}

function readLines(path: string): string[] {
  return readFileSync(path, "utf8")
    .split("\n")
    .map((line) => line.replace(/#.*$/, "").trim())
    .filter(Boolean);
}

function disavow() {
  const { path, date } = newestSnapshot("backlinks");
  const rows = (JSON.parse(readFileSync(path, "utf8")) as { backlinks: BacklinkRow[] }).backlinks;
  const keep = new Set(readLines(join(DIR, "keep.txt")));
  const verdicts = judgeReferringDomains(rows, keep);
  writeFileSync(join(DIR, "disavow.txt"), buildDisavowFile(verdicts, date));
  const count = (verdict: string) => verdicts.filter((v) => v.verdict === verdict).length;
  console.log(`${rows.length} links from ${verdicts.length} sites (snapshot ${date}).`);
  console.log(`disavow ${count("disavow")}, review ${count("review")}, keep ${count("keep")}`);
  for (const v of verdicts.filter((x) => x.verdict !== "disavow")) console.log(`  ${v.verdict.padEnd(7)} ${v.domain}  (${v.reason})`);
  console.log("Wrote ops/backlinks/disavow.txt. Read it, then upload it in Search Console yourself.");
}

function prospects() {
  const { path, date } = newestSnapshot("link-gap");
  const gap = (JSON.parse(readFileSync(path, "utf8")) as { gap: GapRow[] }).gap;
  const rules = JSON.parse(readFileSync(join(DIR, "rules.json"), "utf8")) as Record<string, ProspectRule>;
  const ranked = rankProspects(gap, rules);
  const out = join(DIR, "prospects.csv");
  // Keep the hand-filled columns (status, date, live_url, notes) for rows already in the file.
  const done = new Map<string, string[]>();
  if (existsSync(out)) {
    for (const line of readFileSync(out, "utf8").split("\n").slice(1)) {
      const cells = parseCsvLine(line);
      if (cells.length >= 13 && cells.slice(9, 13).some(Boolean)) done.set(cells[1], cells.slice(9, 13));
    }
  }
  const csv = prospectsCsv(ranked)
    .split("\n")
    .map((line, index) => {
      if (index === 0 || !line) return line;
      const kept = done.get(parseCsvLine(line)[1]);
      return kept ? [...parseCsvLine(line).slice(0, 9), ...kept].map(csvCell).join(",") : line;
    })
    .join("\n");
  writeFileSync(out, csv);
  const byTier = new Map<string, number>();
  for (const p of ranked) byTier.set(p.tier, (byTier.get(p.tier) ?? 0) + 1);
  console.log(`${gap.length} gap domains (snapshot ${date}): ${[...byTier].map(([tier, n]) => `${tier} ${n}`).join(", ")}`);
  console.log("Wrote ops/backlinks/prospects.csv (skips left out).");
}

function csvCell(text: string): string {
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function parseCsvLine(line: string): string[] {
  const cells: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") {
      cells.push(cell);
      cell = "";
    } else cell += ch;
  }
  cells.push(cell);
  return cells;
}

function pitches() {
  const dir = join(DIR, "pitches");
  mkdirSync(dir, { recursive: true });
  for (const county of REPORT_COUNTIES) {
    const pitch = countyDataPitch(county, ORIGIN);
    const md = [
      `# Data pitch: ${county.name}, ${county.stateCode}`,
      "",
      "Draft only. Find a real person, fill in every square bracket, and send it yourself: one email, and at most one follow-up a week or more later. Rules: docs/BACKLINK_OUTREACH_DRAFTS.md.",
      "",
      `Page offered: ${pitch.url}`,
      "",
      "## Who to look for",
      "",
      ...pitch.recipients.map((r) => `- ${r}`),
      "",
      "## Email",
      "",
      `**Subject:** ${pitch.subject}`,
      "",
      "```",
      pitch.body,
      "```",
      "",
    ].join("\n");
    writeFileSync(join(dir, `${pitch.slug}.md`), md);
  }
  console.log(`Wrote ${REPORT_COUNTIES.length} drafts to ops/backlinks/pitches/.`);
}

async function check() {
  const lines = readFileSync(join(DIR, "placements.csv"), "utf8").split("\n").slice(1).filter(Boolean);
  let missing = 0;
  for (const line of lines) {
    const [source] = parseCsvLine(line);
    let status = "";
    try {
      const response = await fetch(source, {
        redirect: "follow",
        headers: { "user-agent": "Mozilla/5.0 (compatible; link-check)" },
        signal: AbortSignal.timeout(20_000),
      });
      if (!response.ok) status = `HTTP ${response.status}`;
      else {
        const link = findLinkTo(await response.text(), HOST);
        status = link.found ? `ok ${link.nofollow ? "nofollow" : "followed"} "${link.anchor ?? ""}" -> ${link.href}` : "LINK MISSING";
      }
    } catch (error) {
      status = `could not fetch (${error instanceof Error ? error.message : String(error)})`;
    }
    if (!status.startsWith("ok")) missing++;
    console.log(`${status}\n  ${source}`);
  }
  console.log(`${lines.length} pages checked, ${missing} need a look.`);
  // A page that blocks scripts, or renders its links with JavaScript, shows up here too:
  // open it in a browser before writing to anyone.
}

const commands: Record<string, () => void | Promise<void>> = { disavow, prospects, pitches, check };
const command = commands[process.argv[2] ?? ""];
if (!command) {
  console.error(`Usage: npm run backlinks -- <${Object.keys(commands).join("|")}>`);
  process.exit(1);
}
Promise.resolve(command()).catch((error) => {
  console.error(error);
  process.exit(1);
});
