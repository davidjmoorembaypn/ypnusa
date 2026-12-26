import type { Metadata } from "next";
import { requireSession } from "@/lib/auth";
import { readAgentOnboarding, readDb } from "@/lib/db";
import { resolveEntitlement, automationDailyLimitFor } from "@/lib/entitlements";
import { claimedZipsForEmail } from "@/lib/accounts";
import { officerPagePath, officerPhotoUrl, publicOfficerPageFor } from "@/lib/officer-profile";
import { OnboardingWizard } from "./wizard";

export const metadata: Metadata = { title: "Set up Cerebro", robots: { index: false, follow: false } };

export default async function OnboardingPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { step, zip } = await searchParams;
  const selectedZip = typeof zip === "string" && /^\d{5}$/.test(zip) ? zip : undefined;
  const destination = new URLSearchParams();
  if (selectedZip) destination.set("zip", selectedZip);
  if (step === "profile") destination.set("step", step);
  const session = await requireSession(destination.size ? `/onboarding?${destination}` : "/onboarding");
  const entitlement = resolveEntitlement(session);
  const profile = readAgentOnboarding(session.sub);
  const borrowerPage = publicOfficerPageFor(profile);
  // What Cerebro does for them today (the chat can change it too), so the page never shows a stale choice.
  const officer = readDb().loanOfficers.find((entry) => entry.id === session.sub);
  const initialReplyMode = (officer ? officer.cerebroReplyMode : profile?.replyMode) ?? "live";
  return (
    <OnboardingWizard
      email={session.email}
      initialProfile={profile}
      purchasedZip={session.email ? claimedZipsForEmail(session.email)[0] : undefined}
      selectedZip={selectedZip}
      tier={entitlement.tier}
      dailyLimit={automationDailyLimitFor(entitlement)}
      initialReplyMode={initialReplyMode}
      // ?step=profile (from the dashboard's "Complete your profile") reopens step 1.
      startAtProfile={step === "profile"}
      initialPhotoUrl={profile?.officerPhoto ? officerPhotoUrl(session.sub, profile.officerPhoto) : null}
      initialBorrowerPagePath={borrowerPage ? officerPagePath(borrowerPage.slug) : null}
    />
  );
}
