import { createPgClient, databaseSettings, type SqlClient } from "../src/lib/persistence/sql-client";

/**
 * Opens the database in DATABASE_URL for the Cerebro gate scripts, and only when it is on this
 * machine: these scripts create tables and write test rows, so they must never reach the live
 * database by accident.
 */
export function assertLocalDatabase(url: string | undefined): string {
  const value = url?.trim();
  if (!value) throw new Error("DATABASE_URL is not set. Point it at a throwaway test database.");
  const parsed = new URL(value);
  // pg lets ?host= in the address replace the host, so that counts too.
  for (const host of [parsed.hostname, ...parsed.searchParams.getAll("host")]) {
    if (!["localhost", "127.0.0.1", "[::1]"].includes(host)) {
      throw new Error("DATABASE_URL is not on this machine. The Cerebro gate only runs on a throwaway local database.");
    }
  }
  return value;
}

export async function openTestDatabase(): Promise<SqlClient> {
  const settings = databaseSettings({ DATABASE_URL: assertLocalDatabase(process.env.DATABASE_URL) } as unknown as NodeJS.ProcessEnv);
  if (!settings) throw new Error("DATABASE_URL could not be read.");
  return createPgClient({ ...settings, poolSize: 1 });
}
