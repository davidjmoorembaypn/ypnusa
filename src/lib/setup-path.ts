import { readDb } from "@/lib/db";
import { officerForViewer } from "@/lib/google-calendar";
import { viewerHoldsZip } from "@/lib/lead-feed";
import { normalizeDoneIds } from "@/lib/local-listings";
import { getPricingTier } from "@/lib/pricing";
import type { EntitlementStatus } from "@/lib/session";

export type SetupStepId = "profile" | "zip" | "calendar" | "google" | "reviews";

export interface SetupStep {
  id: SetupStepId;
  /** One word for the progress trail. */
  short: string;
  title: string;
  /** One line on what it does for the officer, so they know why it's next. */
  why: string;
  /** Rough time it takes the officer. */
  minutes: number;
  href: string;
  button: string;
  done: boolean;
}

export interface SetupPath {
  steps: SetupStep[];
  doneCount: number;
}

export interface SetupViewer {
  sub: string;
  email: string;
  role: string;
  status: EntitlementStatus;
}

/**
 * The few one-time things only the loan officer can do, in the order they matter: say who they
 * are, lock a ZIP code, let Cerebro see their calendar, prove to Google the listing is theirs, and
 * hand over their review link. Everything after that Cerebro does or prepares
 * (src/lib/cerebro-desk.ts, src/lib/moves.ts).
 *
 * The calendar and review steps need an officer record, which an account gets with its plan, so an
 * account without one isn't sent to a page that can't save anything. Done-ness comes only from what
 * is really saved, so a step is never ticked for something that didn't happen.
 */
export function setupPath(viewer: SetupViewer): SetupPath {
  const db = readDb();
  const profile = db.agentOnboarding.find((record) => record.userId === viewer.sub)?.officerProfile;
  const officer = officerForViewer(viewer);
  const listings = new Set(normalizeDoneIds(db.localListings.find((record) => record.userId === viewer.sub)?.done));
  const trialing = viewer.status === "trialing";
  // A paid plan (not a trial) with no ZIP code: its pick was taken first or checkout carried none.
  const paidWithoutZip = viewer.status === "active" || viewer.status === "past_due";

  const steps: SetupStep[] = [
    {
      id: "profile",
      short: "Profile",
      title: "Add your name, NMLS number and phone",
      why: "Cerebro signs everything it writes with these, so it can't start without them.",
      minutes: 2,
      href: "/onboarding?step=profile",
      button: "Add my details",
      done: Boolean(profile?.fullName && profile.nmlsId && profile.phone),
    },
    {
      id: "zip",
      short: "ZIP code",
      title: "Lock your ZIP code",
      why: paidWithoutZip
        ? "Your plan includes a ZIP code. Pick an open one and every borrower request from it comes only to you."
        : trialing
          ? "Locks at your first payment. Then every borrower request from that ZIP code comes only to you. Until then another loan officer can take it."
          : `Then every borrower request from that ZIP code comes only to you. On the Free plan another loan officer can take it any time. From ${getPricingTier("growth").price} a month.`,
      minutes: 2,
      href: paidWithoutZip ? "/dashboard#pick-zip" : trialing ? "/billing" : "/pricing",
      button: paidWithoutZip ? "Pick my ZIP code" : trialing ? "Pay now and lock it" : "Lock my ZIP code",
      done: viewer.role === "admin" || viewerHoldsZip({ email: viewer.email }),
    },
    ...(officer
      ? [
          {
            id: "calendar" as const,
            short: "Calendar",
            title: "Connect Google Calendar",
            why: "Cerebro then books borrowers into times you're really free, and you never go back and forth.",
            minutes: 1,
            href: "/portal/appointments",
            button: "Connect calendar",
            done: Boolean(officer.googleRefreshToken),
          },
        ]
      : []),
    {
      id: "google",
      short: "Google",
      title: "Get on Google Maps",
      why: "Cerebro has written every answer Google asks for. You sign in, paste them and enter Google's code.",
      minutes: 10,
      href: "/dashboard/listings",
      button: "Open my answers",
      done: listings.has("google"),
    },
    ...(officer
      ? [
          {
            id: "reviews" as const,
            short: "Reviews",
            title: "Paste your Google review link",
            why: "Do it once. After each closing, Cerebro writes the thank-you email that asks for a review.",
            minutes: 1,
            href: "/dashboard/borrowers",
            button: "Save my link",
            done: Boolean(officer.reviewUrl),
          },
        ]
      : []),
  ];
  return { steps, doneCount: steps.filter((step) => step.done).length };
}
