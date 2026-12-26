import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { SCHEMA_MIGRATIONS, type SchemaMigration } from "../src/lib/persistence/schema";

/**
 * A migration that has shipped has already run on the live database, so editing it changes nothing
 * there and leaves the live tables different from what the code expects. This compares every
 * migration on the base branch with this branch: each must still be there, unchanged, in the same
 * order. New ones may only be added at the end.
 */
async function main() {
  const base = process.argv[2] ?? "origin/main";
  if (!/^[\w./-]+$/.test(base) || base.startsWith("-")) throw new Error(`Not a branch name: ${base}`);
  const source = execFileSync("git", ["show", `${base}:src/lib/persistence/schema.ts`], { encoding: "utf8", maxBuffer: 8 * 1024 * 1024 });
  // Outside the project, so the type check and lint never see it.
  const file = join(mkdtempSync(join(tmpdir(), "schema-on-base-")), "schema.ts");
  writeFileSync(file, source);
  const shipped = ((await import(pathToFileURL(file).href)) as { SCHEMA_MIGRATIONS: SchemaMigration[] }).SCHEMA_MIGRATIONS;
  shipped.forEach((migration, index) => {
    const mine = SCHEMA_MIGRATIONS[index];
    if (mine?.version !== migration.version) throw new Error(`${migration.version} was removed, renamed or moved (found ${mine?.version ?? "nothing"} in its place).`);
    if (mine.sql !== migration.sql) throw new Error(`${migration.version} was edited after it shipped. Add a new migration instead.`);
  });
  const added = SCHEMA_MIGRATIONS.slice(shipped.length).map((migration) => migration.version);
  console.log(`${shipped.length} shipped migration(s) unchanged. New in this branch: ${added.join(", ") || "none"}.`);
}

main().catch((error) => {
  console.error("check-migrations-frozen FAILED:", error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
