import { runSchemaMigrations } from "../src/lib/persistence/schema";
import { openTestDatabase } from "./cerebro-test-db";

/** Creates the site's tables in a throwaway test database, with the same code the site runs at start. */
async function main() {
  const db = await openTestDatabase();
  try {
    const applied = await runSchemaMigrations(db);
    const again = await runSchemaMigrations(db);
    if (again.length > 0) throw new Error(`Migrations ran twice: ${again.join(", ")}`);
    console.log(applied.length > 0 ? `Applied: ${applied.join(", ")}` : "Already up to date.");
  } finally {
    await db.close();
  }
}

main().catch((error) => {
  console.error("cerebro-migrate FAILED:", error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
