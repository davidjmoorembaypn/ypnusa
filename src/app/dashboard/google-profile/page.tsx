import type { Metadata } from "next";
import Link from "next/link";
import { requireSession } from "@/lib/auth";
import { officerForEmail } from "@/lib/cerebro-queue";
import { GBP_POSTS_PER_MONTH, GBP_REVIEW_GOAL } from "@/lib/gbp-playbook";
import { gbpStatus } from "@/lib/google-business";
import { zipPlace } from "@/lib/geo/zip-geo";
import { defaultFeedZip } from "@/lib/lead-feed";
import { Card, DashboardShell } from "@/components/intelligence/dashboard-shell";
import { GbpKitPanel } from "@/components/intelligence/gbp-kit-panel";

export const metadata: Metadata = {
  title: "Google Business Profile kit",
  robots: { index: false, follow: false },
};

const PHOTO_IDEAS = [
  "You at your desk or meeting table",
  "The outside of your office, with the sign",
  "Your team, if you have one",
  "A local landmark near your office",
  "A closing-day photo, only with the client's written OK",
];

export default async function GoogleProfileKitPage({ searchParams }: { searchParams: Promise<{ msg?: string }> }) {
  const session = await requireSession("/dashboard/google-profile");
  const officer = officerForEmail(session.email);
  // Posting to Google is off unless the server setting is on: then the page is exactly the copy-and-paste kit.
  const google = gbpStatus(officer);
  const msg = google.enabled ? (await searchParams).msg?.slice(0, 300) : undefined;
  const zip = defaultFeedZip({ userId: session.sub, email: session.email ?? "" });
  const place = zip ? zipPlace(zip) : null;

  return (
    <DashboardShell
      eyebrow="Get found locally"
      title="Google Business Profile kit"
      description={`Your weekly post, review replies and profile description, written for you to copy into Google. You stay in control: nothing is posted until you ${google.connected ? "press the button for it" : "paste it"}.`}
    >
      {msg ? (
        <p className="rounded-2xl border border-slate-300 bg-white p-4 text-sm text-slate-800" role="status">
          {msg}
        </p>
      ) : null}
      <GbpKitPanel
        defaultBusinessName={officer?.company || officer?.name || ""}
        defaultMarket={place ? `${place.city}, ${place.state}` : ""}
        google={google.enabled && officer ? { connected: google.connected, locationTitle: google.locationTitle, target: google.target } : undefined}
      />

      <Card title="4. Add a photo this week">
        <p className="text-sm text-slate-600">Real photos show people the business is real. Add one a week from your own phone. Never use stock photos.</p>
        <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-slate-700">
          {PHOTO_IDEAS.map((idea) => (
            <li key={idea}>{idea}</li>
          ))}
        </ul>
      </Card>

      <Card title="A simple weekly routine">
        <ol className="list-decimal space-y-1 pl-5 text-sm text-slate-700">
          <li>Post once a week ({GBP_POSTS_PER_MONTH} posts a month is enough).</li>
          <li>Reply to every new review within a day or two.</li>
          <li>Add one new photo.</li>
          <li>Ask each client who closes for a review, until you pass {GBP_REVIEW_GOAL}, then keep going.</li>
        </ol>
        <p className="mt-4 text-xs leading-5 text-slate-600">
          {google.connected
            ? "You connected your Google Business Profile. YPN USA publishes a post or a reply only when you press the button for it, and never by itself. It does not save your reviews. These drafts are suggestions, not a promise of ranking or leads. For a full check"
            : "YPN USA is not connected to your Google Business Profile. It cannot read, change or post to it, and these drafts are suggestions, not a promise of ranking or leads. For a full check"} of your profile, use the{" "}
          <Link href="/tools/gbp-optimizer" className="font-semibold text-violet-700 underline underline-offset-4">
            Google Business Profile Optimizer
          </Link>
          .
        </p>
      </Card>
    </DashboardShell>
  );
}
