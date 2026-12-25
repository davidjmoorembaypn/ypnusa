import type { Metadata } from "next";
import Link from "next/link";
import { SocialCoach } from "@/components/social/social-coach";
import { requireSession } from "@/lib/auth";
import { moveViewerFor } from "@/lib/moves";
import { FREE_SOCIAL_POSTS, MAX_SOCIAL_TEXT, SOCIAL_APPS, SOCIAL_AUDIENCES, socialPlanView } from "@/lib/social-plan";

export const metadata: Metadata = {
  title: "Social media coach",
  description: "Cerebro prepares your posts for Facebook, Instagram and LinkedIn, one at a time.",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default async function SocialPage() {
  const session = await requireSession("/dashboard/social");
  const view = socialPlanView(moveViewerFor(session));

  return (
    <main className="min-h-full bg-slate-50 px-4 py-8 text-slate-900 sm:px-6 sm:py-10">
      <div className="mx-auto max-w-3xl">
        <h1 className="text-3xl font-semibold tracking-tight">Social media coach</h1>
        <p className="mt-2 text-base text-slate-600">Cerebro writes the post, picks the photo idea and adds your NMLS lines. You copy it, post it and answer the comments.</p>
        {view.profileReady ? (
          <SocialCoach
            initial={view}
            apps={SOCIAL_APPS.map(({ id, name }) => ({ id, name }))}
            audiences={SOCIAL_AUDIENCES}
            maxText={MAX_SOCIAL_TEXT}
            freePosts={FREE_SOCIAL_POSTS}
          />
        ) : (
          <section className="mt-6 rounded-3xl border border-amber-200 bg-amber-50 p-6">
            <h2 className="text-lg font-semibold text-amber-950">First, add your name and NMLS number</h2>
            <p className="mt-2 text-base text-amber-950">Every mortgage post has to show them, so Cerebro puts them on each one for you.</p>
            <Link href="/onboarding?step=profile" className="mt-4 inline-flex min-h-12 items-center rounded-full bg-violet-700 px-6 py-3 text-base font-semibold text-white hover:bg-violet-800">
              Add my details
            </Link>
          </section>
        )}
      </div>
    </main>
  );
}
