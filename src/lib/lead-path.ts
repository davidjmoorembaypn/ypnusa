import { readDb } from "@/lib/db";
import { officerForViewer } from "@/lib/google-calendar";
import { viewerHoldsZip } from "@/lib/lead-feed";
import type { EntitlementStatus } from "@/lib/session";
import { getPricingTier } from "@/lib/pricing";
import { computeVisibilityScore } from "@/lib/visibility-score";

export type LeadPathStepId = "profile" | "zip" | "calendar" | "gbp-draft" | "reviews" | "free-listings" | "gbp-post";

export type LeadPathAction =
  | { kind: "link"; href: string; label: string }
  | { kind: "cerebro"; prompt: string; label: string };

export interface LeadPathStep {
  id: LeadPathStepId;
  title: string;
  /** One line on how this step brings in borrowers, so the officer knows why it's next. */
  why: string;
  /** Rough time it takes the officer, shown next to the button. */
  minutes: number;
  action: LeadPathAction;
  done: boolean;
}

export interface LeadPath {
  steps: LeadPathStep[];
  doneCount: number;
  /** The first step not yet done, or null once every step is finished. */
  next: LeadPathStep | null;
}

/**
 * The fastest path from "just signed in" to mortgage leads, one step at a time, ordered by how
 * soon each step puts borrowers in front of the loan officer:
 *   1. profile: their ZIP code page and Cerebro can't show a borrower who they are without it
 *   2. ZIP code lock: borrower requests from that ZIP code then come only to them
 *   3. Google Calendar: Cerebro books those borrowers into real free times
 *   4-7. Google Business Profile, reviews, free listings, weekly posts: how borrowers in their
 *        area find them on Google and Maps. Cerebro writes each one.
 * Done-ness comes only from data the app really has (the same signals as the Local Visibility
 * Score), so a step is never ticked for something that didn't happen.
 */
export function leadPath(viewer: { sub: string; email: string; role: string; status: EntitlementStatus }): LeadPath {
  const onboarding = readDb().agentOnboarding.find((record) => record.userId === viewer.sub);
  const profile = onboarding?.officerProfile;
  const profileDone = Boolean(profile?.fullName && profile.nmlsId && profile.phone);
  const zipDone = viewer.role === "admin" || viewerHoldsZip({ email: viewer.email });
  const calendarDone = Boolean(officerForViewer(viewer)?.googleRefreshToken);
  const trialing = viewer.status === "trialing";
  // A paid plan (not a trial) with no ZIP code: its pick was taken first or checkout carried none.
  const paidWithoutZip = viewer.status === "active" || viewer.status === "past_due";
  const score = computeVisibilityScore({ userId: viewer.sub, email: viewer.email });
  const scoreStep = (id: string) => score.steps.find((step) => step.id === id);
  const cerebro = (id: string, label: string): LeadPathAction => ({
    kind: "cerebro",
    prompt: scoreStep(id)?.cerebroPrompt ?? "What should I do first to get mortgage leads in my ZIP code?",
    label,
  });
  const listings = scoreStep("free-listings");

  const steps: LeadPathStep[] = [
    {
      id: "profile",
      title: "Add your name, NMLS number and phone",
      why: "Your ZIP code page and Cerebro show these to every borrower who reaches out.",
      minutes: 2,
      action: { kind: "link", href: "/onboarding?step=profile", label: "Add my details" },
      done: profileDone,
    },
    {
      id: "zip",
      title: "Lock your ZIP code",
      why: paidWithoutZip
        ? "Your plan includes a ZIP code. Pick an open one and every borrower request from it comes only to you."
        : trialing
        ? "Locks at your first payment. Then every borrower request from that ZIP code comes only to you. Until then another loan officer can take it."
        : `Then every borrower request from that ZIP code comes only to you. On the Free plan another loan officer can take it any time. From ${getPricingTier("growth").price} a month.`,
      minutes: 2,
      action: paidWithoutZip
        ? { kind: "link", href: "/dashboard#pick-zip", label: "Pick my ZIP code" }
        : trialing
        ? { kind: "link", href: "/billing", label: "Pay now and lock it" }
        : { kind: "link", href: "/pricing", label: "Lock my ZIP code" },
      done: zipDone,
    },
    {
      id: "calendar",
      title: "Connect Google Calendar",
      why: "Cerebro then books borrowers straight into calls at times you're free, day or night.",
      minutes: 1,
      action: { kind: "link", href: "/portal/appointments", label: "Connect calendar" },
      done: calendarDone,
    },
    {
      id: "gbp-draft",
      title: "Set up your Google Business Profile",
      why: "Most local borrowers pick a loan officer from Google Maps. Cerebro writes your whole profile for you.",
      minutes: 5,
      action: cerebro("gbp-draft", "Have Cerebro write it"),
      done: scoreStep("gbp-draft")?.done ?? false,
    },
    {
      id: "reviews",
      title: "Start getting Google reviews",
      why: "Reviews decide who shows first on Maps. Cerebro writes the text and email to send each closed client.",
      minutes: 3,
      action: cerebro("reviews", "Have Cerebro write it"),
      done: scoreStep("reviews")?.done ?? false,
    },
    {
      id: "free-listings",
      title: "Get listed free on Bing, Apple Maps, Yelp and more",
      why: "More places borrowers can find you, with your details ready to copy and paste.",
      minutes: 15,
      action: { kind: "link", href: "/dashboard/listings", label: "Start my listings" },
      done: listings?.done ?? false,
    },
    {
      id: "gbp-post",
      title: "Post on Google once a week",
      why: "Weekly posts keep your profile active so Google keeps showing it. Cerebro writes this week's post.",
      minutes: 2,
      action: cerebro("gbp-post", "Have Cerebro write it"),
      done: scoreStep("gbp-post")?.done ?? false,
    },
  ];

  const doneCount = steps.filter((step) => step.done).length;
  return { steps, doneCount, next: steps.find((step) => !step.done) ?? null };
}
