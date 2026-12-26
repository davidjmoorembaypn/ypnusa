import { randomBytes } from "node:crypto";
import { prepareOutreach } from "@/lib/outreach";
import { runSchemaMigrations } from "@/lib/persistence/schema";
import { createPgClient, databaseSettings, type SqlClient } from "@/lib/persistence/sql-client";
import type { BorrowerLeadRecord, FollowUpPlan, LoanOfficerRecord, ScheduledFollowUpRecord } from "@/lib/types";
import { createPepperRing, type PepperRing } from "./phone-hash";

/** Shared by the tests in this folder. Nothing here is used by the app. */

// A full record, so a new plan added to the type fails to compile here until it is listed.
const PLANS: Record<FollowUpPlan, true> = {
  immediate_confirmation_email: true, immediate_sms_ack: true, day_1_educational_email: true, day_3_book_call_email: true, day_5_urgency_email: true,
  day_30_check_in: true, day_60_check_in: true, day_90_check_in: true, in_contract_checklist_email: true, in_contract_home_prep_email: true,
  in_contract_status_processing: true, in_contract_status_underwriting: true, in_contract_status_clear_to_close: true,
};
export const FOLLOW_UP_PLANS_FOR_TEST = Object.keys(PLANS) as FollowUpPlan[];

export const OFFICER_FOR_TEST = {
  id: "lo_1", name: "Dana Reyes", email: "dana@example.com", company: "Example Lending", nmlsId: "123456", companyNmlsId: "98765",
  licenses: ["CA", "NY", "TX"].map((state) => ({ state, number: "1" })), equalHousing: "opportunity",
} as unknown as LoanOfficerRecord;

export function preparedForTest(plan: FollowUpPlan, channel: "sms" | "email", zip: string) {
  const lead = { id: "lead_1", answers: { name: "Sam", zip } } as unknown as BorrowerLeadRecord;
  const job = { id: "job_1", plan, channel, recipient: "", borrowerLeadId: "lead_1" } as unknown as ScheduledFollowUpRecord;
  return prepareOutreach(job, { officer: OFFICER_FOR_TEST, lead });
}

/** New random keys every run: no test depends on a fixed one, and none is written down. */
export const newPepper = (version: number) => ({ version, key: randomBytes(32) });
export const newRing = (): PepperRing => createPepperRing([newPepper(1)]);

const url = process.env.TEST_DATABASE_URL?.trim();
/** For `describe`: these tests need several real connections, which the in-process database cannot give. */
export const needsServer = { skip: url ? false : "TEST_DATABASE_URL is not set" } as const;

/** An empty database of its own on the test server, with every migration run, and how to remove it. */
export async function freshDatabase(name: string, poolSize = 10): Promise<{ db: SqlClient; address: string; drop: () => Promise<void> }> {
  const settings = (connectionString: string) => ({ ...databaseSettings({ ...process.env, DATABASE_URL: connectionString })!, poolSize, connectTimeoutMs: 20_000, statementTimeoutMs: 20_000 });
  const database = `cerebro_${name}_${process.pid}_${randomBytes(3).toString("hex")}`;
  const admin = await createPgClient(settings(url!));
  await admin.exec(`create database ${database}`);
  const address = new URL(url!);
  address.pathname = `/${database}`;
  const db = await createPgClient(settings(address.toString()));
  await runSchemaMigrations(db);
  return {
    db,
    address: address.toString(),
    drop: async () => {
      await db.close();
      await admin.exec(`drop database ${database}`);
      await admin.close();
    },
  };
}
