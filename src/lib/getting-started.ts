import { readDb } from "@/lib/db";
import { officerForViewer } from "@/lib/google-calendar";
import { viewerHoldsZip } from "@/lib/lead-feed";
import type { EntitlementStatus } from "@/lib/session";

export interface GettingStartedStep {
  id: "profile" | "zip" | "calendar";
  title: string;
  detail: string;
  href: string;
  action: string;
  done: boolean;
}

/**
 * The three things a new loan officer does once, in order, shown at the top of the dashboard
 * until all are done: profile (so Cerebro and the borrower page know who they are), the ZIP
 * code lock (their first payment) and Google Calendar (so Cerebro books around real times).
 */
export function gettingStartedSteps(viewer: {
  sub: string;
  email: string;
  role: string;
  status: EntitlementStatus;
}): GettingStartedStep[] {
  const onboarding = readDb().agentOnboarding.find((record) => record.userId === viewer.sub);
  const profile = onboarding?.officerProfile;
  const profileDone = Boolean(profile?.fullName && profile.nmlsId && profile.phone);
  const zipDone = viewer.role === "admin" || viewerHoldsZip({ email: viewer.email });
  const calendarDone = Boolean(officerForViewer(viewer)?.googleRefreshToken);
  const trialing = viewer.status === "trialing";

  return [
    {
      id: "profile",
      title: "Add your name, NMLS number and phone",
      detail: "Cerebro and your borrower page use them. Takes about 2 minutes.",
      href: "/onboarding",
      action: "Set up profile",
      done: profileDone,
    },
    {
      id: "zip",
      title: "Lock your ZIP code",
      detail: trialing
        ? "Your ZIP code locks to you at your first payment. Until then another loan officer can take it."
        : "Your ZIP code locks to you at your first payment on a paid plan, from $99 a month.",
      href: trialing ? "/billing" : "/pricing",
      action: trialing ? "Pay now and lock it" : "See plans",
      done: zipDone,
    },
    {
      id: "calendar",
      title: "Connect Google Calendar",
      detail: "Cerebro then books borrowers only into times you're free.",
      href: "/portal/appointments",
      action: "Connect calendar",
      done: calendarDone,
    },
  ];
}
