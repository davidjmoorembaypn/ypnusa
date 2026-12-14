import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { officerForEmail } from "@/lib/cerebro-queue";
import { gbpConsentUrl, gbpPublishEnabled } from "@/lib/google-business";
import { marketingUrl } from "@/lib/site";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Starts "Connect Google Business Profile" for the signed-in officer. Refuses while the feature is off. */
export async function GET() {
  const session = await getSession().catch(() => null);
  if (!session) return NextResponse.redirect(marketingUrl("/login?next=/dashboard/google-profile"));
  const back = (msg: string) => NextResponse.redirect(marketingUrl(`/dashboard/google-profile?msg=${encodeURIComponent(msg)}`));
  if (!gbpPublishEnabled()) return back("Posting to Google isn't switched on yet.");
  const officer = officerForEmail(session.email);
  if (!officer) return back("Finish your profile setup first, then connect Google.");
  return NextResponse.redirect(gbpConsentUrl(officer.id));
}
