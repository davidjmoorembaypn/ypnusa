import { NextResponse } from "next/server";
import { recordControlAudit } from "@/lib/admin-controls";
import { LEAD_COLUMNS, ZIP_COLUMNS, leadRows, zipRows } from "@/lib/admin-leads";
import { getSession, requireAdminSessionOrSecret } from "@/lib/auth";
import { toCsv } from "@/lib/csv";
import { StoreNotDurableError, readDb } from "@/lib/db";
import { jsonError, logApiError } from "@/lib/http";
import { enforceRateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/admin/leads/export?type=leads|zips: a spreadsheet of borrower leads or ZIP code
 * checks. Admins only. Each download is written to the change log before the file is sent, so
 * there is always a record that borrower details left the site.
 */
export async function GET(request: Request) {
  const denied = await requireAdminSessionOrSecret(request);
  if (denied) return denied;
  const limited = enforceRateLimit(request, { scope: "admin-leads-export", limit: 10, message: "Too many downloads. Wait a minute and try again." });
  if (limited) return limited;
  const type = new URL(request.url).searchParams.get("type");
  if (type !== "leads" && type !== "zips") return jsonError("Pick leads or zips.", 400, "INVALID_TYPE");
  try {
    const db = readDb();
    const rows = type === "leads" ? leadRows(db) : zipRows(db);
    const session = await getSession();
    recordControlAudit(session?.email ?? "server secret", "data_export", type === "leads" ? "borrower leads" : "ZIP code checks", `${rows.length} rows downloaded as CSV`);
    return new NextResponse(`\uFEFF${toCsv(type === "leads" ? LEAD_COLUMNS : ZIP_COLUMNS, rows)}`, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="ypn-usa-${type}-${new Date().toISOString().slice(0, 10)}.csv"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    if (error instanceof StoreNotDurableError) return jsonError("The download couldn't be logged, so nothing was sent. Try again in a minute.", 503, "NOT_LOGGED");
    logApiError("/api/admin/leads/export", error);
    return jsonError("Could not build the file.", 500, "EXPORT_FAILED");
  }
}
