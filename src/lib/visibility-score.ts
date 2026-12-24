import { claimedZipsForEmail } from "@/lib/accounts";
import type { VisibilityPhaseId } from "@/lib/visibility-phases";
import { readDb } from "@/lib/db";
import { GBP_POSTS_PER_MONTH, GBP_REVIEW_GOAL } from "@/lib/gbp-playbook";
import { listingsProgress } from "@/lib/local-listings";
import { isOfficerProfileComplete, publicOfficerPageFor } from "@/lib/officer-profile";

/** A website SEO check at or above this score counts as tuned (the checker grades out of 100). */
export const WEBSITE_SEO_GOOD_SCORE = 80;

/**
 * Local Visibility Score: a setup checklist for a loan officer, computed only from
 * data the app really has. Steps the app can't do yet are listed as "coming soon"
 * and are left out of the percentage, so the score never rewards something fake.
 */
export interface VisibilityStep {
  id: string;
  label: string;
  done: boolean;
  /** What Cerebro is asked when the loan officer taps "Do it with Cerebro". */
  cerebroPrompt?: string;
  /** Link for steps finished outside the chat (e.g. pricing to lock a ZIP code). */
  href?: string;
  hrefLabel?: string;
  comingSoon?: boolean;
  /** How much the step counts toward the score (default 1). Reviews count most, per the GBP research. */
  weight?: number;
  /** Which stage of the Google local checklist the step belongs to (see VISIBILITY_PHASES). */
  phase: VisibilityPhaseId;
}

export { VISIBILITY_PHASES, type VisibilityPhaseId } from "@/lib/visibility-phases";

export interface VisibilityScore {
  percent: number;
  doneCount: number;
  totalCount: number;
  steps: VisibilityStep[];
}

const PROMPTS = {
  plan: "Give me a step-by-step plan to get visible in my ZIP code this month.",
  gbpDraft:
    "Draft my Google Business Profile for a mortgage loan officer: my real business name with no added keywords, an accurate primary category plus relevant additional categories, a description that names my main service and city naturally, services, service areas by ZIP code, and NMLS disclosure text. Ask me for anything you need.",
  gbpPost: `Write this week's Google Business Profile post for my ZIP code, written for borrowers, with a compliant call to action. Plan on ${GBP_POSTS_PER_MONTH} posts a month.`,
  reviews: `Help me get to ${GBP_REVIEW_GOAL}+ Google reviews: write a short, compliant text and email with my direct review link to send right after closing, and a weekly plan so reviews come in steadily, not in bursts. Don't ask clients to use keywords.`,
  reviewReplies:
    "Write short, human replies I can use for my Google reviews (5-star, 4-star and negative), with no loan details, and remind me to reply to every review.",
} as const;

/** Earlier wording of the same Cerebro asks, so officers who already did a step keep credit for it. */
const LEGACY_PROMPTS: Partial<Record<keyof typeof PROMPTS, string[]>> = {
  gbpDraft: [
    "Draft my Google Business Profile for a mortgage loan officer: business name rules, primary and secondary categories, description, services, service areas by ZIP code, and NMLS disclosure text. Ask me for anything you need.",
  ],
  gbpPost: ["Write my first Google Business Profile post for my ZIP code, with a compliant call to action."],
  reviews: ["Write a short, compliant text and email asking past clients for a Google review."],
};

export function computeVisibilityScore(input: { userId: string; email: string }): VisibilityScore {
  const db = readDb();
  const onboarding = db.agentOnboarding.find((record) => record.userId === input.userId);
  const lockedZips = claimedZipsForEmail(input.email);
  const mySessions = db.chatSessions.filter(
    (session) => session.mode === "mlo_dashboard" && session.userId === input.userId,
  );
  const usedCerebro = mySessions.length > 0;
  // A Cerebro step counts as done once the loan officer has asked Cerebro for it.
  const askedText = (prompt: string) =>
    mySessions.some((session) => session.messages.some((message) => message.role === "user" && message.content.trim() === prompt));
  const asked = (key: keyof typeof PROMPTS) => [PROMPTS[key], ...(LEGACY_PROMPTS[key] ?? [])].some(askedText);
  const leads = db.crmLeads.filter((lead) => lead.assignedLoId === input.userId).length;
  const borrowerPage = publicOfficerPageFor(onboarding);
  const badgeHost = db.marketingKits.find((kit) => kit.userId === input.userId)?.badgeHost;
  const listings = listingsProgress(db.localListings.find((record) => record.userId === input.userId) ?? null);
  const seoCheck = db.websiteSeoChecks.find((record) => record.userId === input.userId);

  const steps: VisibilityStep[] = [
    {
      id: "zip",
      phase: "foundation",
      label: lockedZips.length ? `ZIP code ${lockedZips[0]} locked to you` : "Lock your exclusive ZIP code (paid plan)",
      done: lockedZips.length > 0,
      href: "/pricing",
      hrefLabel: "Lock my ZIP code",
    },
    {
      id: "profile",
      phase: "foundation",
      label: "Complete your profile: name, NMLS ID, phone and headshot",
      done: isOfficerProfileComplete(onboarding),
      href: "/onboarding?step=profile",
      hrefLabel: "Complete my profile",
    },
    {
      id: "onboarding",
      phase: "foundation",
      label: "Set your goal and guardrails in Activate Cerebro",
      done: (onboarding?.completedStep ?? 0) >= 5 || onboarding?.status === "active",
      href: "/onboarding",
      hrefLabel: "Finish setup",
    },
    {
      id: "cerebro",
      phase: "foundation",
      label: "Ask Cerebro for your local visibility plan",
      done: usedCerebro,
      cerebroPrompt: PROMPTS.plan,
    },
    {
      id: "gbp-draft",
      phase: "gbp",
      label: "Draft your Google Business Profile: real name (no keywords), categories, description, services, service area",
      done: asked("gbpDraft"),
      cerebroPrompt: PROMPTS.gbpDraft,
      weight: 2,
    },
    {
      id: "reviews",
      phase: "reviews",
      label: `Get to ${GBP_REVIEW_GOAL}+ Google reviews: ask every closed client with your direct review link, a few each week`,
      done: asked("reviews"),
      cerebroPrompt: PROMPTS.reviews,
      weight: 3,
    },
    {
      id: "review-replies",
      phase: "reviews",
      label: "Reply to every Google review, briefly and like a person",
      done: asked("reviewReplies"),
      cerebroPrompt: PROMPTS.reviewReplies,
    },
    {
      id: "gbp-post",
      phase: "gbp",
      label: "Post on your Google Business Profile once a week",
      done: asked("gbpPost"),
      cerebroPrompt: PROMPTS.gbpPost,
    },
    {
      id: "free-listings",
      phase: "listings",
      label:
        listings.done === listings.total
          ? `Listed on all ${listings.total} free sites`
          : `List yourself on ${listings.total} free sites (${listings.done} of ${listings.total} done)`,
      done: listings.done === listings.total,
      href: "/dashboard/listings",
      hrefLabel: listings.done > 0 ? "Continue my listings" : "Start my free listings",
    },
    {
      id: "website-badge",
      phase: "website",
      label: badgeHost ? `YPN USA badge is on ${badgeHost}` : "Add the YPN USA badge to your own website",
      done: Boolean(badgeHost),
      href: "/dashboard/tools#marketing-kit",
      hrefLabel: "Get my badge code",
    },
    {
      id: "website-seo",
      phase: "website",
      label: seoCheck
        ? seoCheck.score >= WEBSITE_SEO_GOOD_SCORE
          ? `Your website scores ${seoCheck.score}/100 for local search`
          : `Raise your website's local search score to ${WEBSITE_SEO_GOOD_SCORE}+ (now ${seoCheck.score}/100)`
        : "Check your own website for local search and fix what it finds",
      done: Boolean(seoCheck && seoCheck.score >= WEBSITE_SEO_GOOD_SCORE),
      href: "/dashboard/website-seo",
      hrefLabel: seoCheck ? "Re-check my website" : "Check my website",
    },
    {
      id: "first-lead",
      phase: "website",
      label: "Receive your first borrower lead",
      done: leads > 0,
    },
    {
      id: "borrower-page",
      phase: "website",
      label: borrowerPage
        ? "Your borrower page is live"
        : "Publish your borrower page (needs your profile and a locked ZIP code)",
      done: borrowerPage !== null,
      href: lockedZips.length ? "/onboarding?step=profile" : "/pricing",
      hrefLabel: lockedZips.length ? "Set up my page" : "Lock my ZIP code",
    },
    { id: "zip-pages", phase: "website", label: "Local ZIP code pages published for your territory", done: false, comingSoon: true },
    { id: "gbp-connect", phase: "gbp", label: "Connect Google Business Profile so Cerebro can post for you", done: false, comingSoon: true },
  ];

  const scored = steps.filter((step) => !step.comingSoon);
  const doneCount = scored.filter((step) => step.done).length;
  const weightOf = (step: VisibilityStep) => step.weight ?? 1;
  const totalWeight = scored.reduce((sum, step) => sum + weightOf(step), 0);
  const doneWeight = scored.filter((step) => step.done).reduce((sum, step) => sum + weightOf(step), 0);
  return {
    percent: totalWeight ? Math.round((doneWeight / totalWeight) * 100) : 0,
    doneCount,
    totalCount: scored.length,
    steps,
  };
}
