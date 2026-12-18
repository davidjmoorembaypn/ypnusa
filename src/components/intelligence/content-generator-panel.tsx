"use client";

import { useState } from "react";
import { useMarketing } from "@/lib/hooks/useMarketing";
import { useGMB } from "@/lib/hooks/useGMB";
import { useWebsiteBuilder } from "@/lib/hooks/useWebsiteBuilder";
import type { PlatformChannel } from "@/lib/agents/marketingAgent";
import type { GmbGoal } from "@/lib/agents/gmbAgent";
import { Card, ErrorNote, GenerateButton } from "./dashboard-shell";

const CHANNELS: PlatformChannel[] = ["facebook", "instagram", "linkedin", "email", "sms", "ad"];
const CHANNEL_LABEL: Record<PlatformChannel, string> = {
  facebook: "Facebook",
  instagram: "Instagram",
  linkedin: "LinkedIn",
  email: "Email",
  sms: "Text message",
  ad: "Ad",
};
const GMB_GOALS: GmbGoal[] = ["update", "promotion", "announcement"];

/** "callToAction" -> "Call to action" */
function labelFor(key: string): string {
  const words = key.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/[_-]+/g, " ").toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** The draft as plain lines, for reading on screen and for the Copy button. Ids are left out. */
function draftLines(value: unknown, label?: string): string[] {
  if (value === null || value === undefined || value === "") return [];
  if (Array.isArray(value)) {
    if (value.every((item) => typeof item === "string" || typeof item === "number")) {
      return value.length ? [`${label ? `${label}: ` : ""}${value.join(", ")}`] : [];
    }
    return value.flatMap((item, index) => [`${label ?? "Item"} ${index + 1}`, ...draftLines(item), ""]);
  }
  if (typeof value === "object") {
    return Object.entries(value as Record<string, unknown>)
      .filter(([key]) => key !== "id")
      .flatMap(([key, inner]) => draftLines(inner, labelFor(key)));
  }
  return [`${label ? `${label}: ` : ""}${String(value)}`];
}

function ResultBlock({ data }: { data: unknown }) {
  const [copied, setCopied] = useState(false);
  if (!data) return null;
  const text = draftLines(data).join("\n").trim();
  return (
    <div className="mt-4 rounded-2xl border border-slate-200 bg-slate-50 p-4">
      <p className="whitespace-pre-wrap break-words text-sm leading-6 text-slate-900">{text}</p>
      <button
        type="button"
        onClick={() => {
          void navigator.clipboard?.writeText(text).then(() => setCopied(true));
        }}
        className="mt-3 rounded-full border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:border-violet-400"
      >
        {copied ? "Copied" : "Copy draft"}
      </button>
      <p className="mt-3 text-xs text-slate-600">
        This is a starting draft. Add your name, NMLS ID and required disclosures before you post or send it.
      </p>
    </div>
  );
}

function MarketingGenerator() {
  const marketing = useMarketing();
  const [brandVoice, setBrandVoice] = useState("confident and friendly");
  const [goal, setGoal] = useState("book a call to talk through your home loan options");
  const [audience, setAudience] = useState("home buyers in my area");
  const [channel, setChannel] = useState<PlatformChannel>("facebook");
  const [topic, setTopic] = useState("");

  const request = { brandVoice, goal, audience, channel, topic: topic || undefined };

  return (
    <div>
      <h3 className="text-lg font-semibold">Marketing copy</h3>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <input value={brandVoice} onChange={(e) => setBrandVoice(e.target.value)} placeholder="Brand voice"
          className="rounded-full border border-slate-300 px-4 py-2 text-sm focus:border-violet-500 focus:outline-none" />
        <input value={audience} onChange={(e) => setAudience(e.target.value)} placeholder="Audience"
          className="rounded-full border border-slate-300 px-4 py-2 text-sm focus:border-violet-500 focus:outline-none" />
        <input value={goal} onChange={(e) => setGoal(e.target.value)} placeholder="Goal"
          className="rounded-full border border-slate-300 px-4 py-2 text-sm focus:border-violet-500 focus:outline-none sm:col-span-2" />
        <input value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="Topic (optional)"
          className="rounded-full border border-slate-300 px-4 py-2 text-sm focus:border-violet-500 focus:outline-none" />
        <select value={channel} onChange={(e) => setChannel(e.target.value as PlatformChannel)}
          className="rounded-full border border-slate-300 px-4 py-2 text-sm focus:border-violet-500 focus:outline-none">
          {CHANNELS.map((c) => (
            <option key={c} value={c}>{CHANNEL_LABEL[c]}</option>
          ))}
        </select>
      </div>

      <div className="mt-4 flex flex-wrap gap-3">
        <GenerateButton onClick={() => marketing.socialPost.generate(request)} loading={marketing.socialPost.loading}>
          Social post
        </GenerateButton>
        <GenerateButton onClick={() => marketing.email.generate(request)} loading={marketing.email.loading}>
          Email
        </GenerateButton>
        <GenerateButton onClick={() => marketing.adCopy.generate(request)} loading={marketing.adCopy.loading}>
          Ad copy
        </GenerateButton>
      </div>

      <ErrorNote error={marketing.socialPost.error ?? marketing.email.error ?? marketing.adCopy.error} />
      <ResultBlock data={marketing.socialPost.data ?? marketing.email.data ?? marketing.adCopy.data} />
    </div>
  );
}

function GmbGenerator() {
  const gmb = useGMB();
  const [name, setName] = useState("YPN Mortgage");
  const [city, setCity] = useState("Fresno");
  const [services, setServices] = useState("FHA loans, VA loans");
  const [keywords, setKeywords] = useState("fresno mortgage broker");
  const [goal, setGoal] = useState<GmbGoal>("update");

  const profile = {
    name,
    city,
    services: services.split(",").map((s) => s.trim()).filter(Boolean),
    keywords: keywords.split(",").map((k) => k.trim()).filter(Boolean),
  };

  return (
    <div className="mt-8 border-t border-slate-100 pt-8">
      <h3 className="text-lg font-semibold">Google Business Profile</h3>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Business name"
          className="rounded-full border border-slate-300 px-4 py-2 text-sm focus:border-violet-500 focus:outline-none" />
        <input value={city} onChange={(e) => setCity(e.target.value)} placeholder="City"
          className="rounded-full border border-slate-300 px-4 py-2 text-sm focus:border-violet-500 focus:outline-none" />
        <input value={services} onChange={(e) => setServices(e.target.value)} placeholder="Services (comma-separated)"
          className="rounded-full border border-slate-300 px-4 py-2 text-sm focus:border-violet-500 focus:outline-none" />
        <input value={keywords} onChange={(e) => setKeywords(e.target.value)} placeholder="Keywords (comma-separated)"
          className="rounded-full border border-slate-300 px-4 py-2 text-sm focus:border-violet-500 focus:outline-none" />
        <select value={goal} onChange={(e) => setGoal(e.target.value as GmbGoal)}
          className="rounded-full border border-slate-300 px-4 py-2 text-sm focus:border-violet-500 focus:outline-none">
          {GMB_GOALS.map((g) => (
            <option key={g} value={g}>{labelFor(g)}</option>
          ))}
        </select>
      </div>

      <div className="mt-4 flex flex-wrap gap-3">
        <GenerateButton onClick={() => gmb.post.generate(profile, goal)} loading={gmb.post.loading}>
          Write a post
        </GenerateButton>
        <GenerateButton onClick={() => gmb.description.generate(profile)} loading={gmb.description.loading}>
          Write my description
        </GenerateButton>
      </div>

      <ErrorNote error={gmb.post.error ?? gmb.description.error} />
      <ResultBlock data={gmb.post.data ?? gmb.description.data} />
    </div>
  );
}

function WebsiteBuilderGenerator() {
  const builder = useWebsiteBuilder();
  const [goal, setGoal] = useState("book a call to talk through your home loan options");
  const [audience, setAudience] = useState("home buyers in my area");
  const [sections, setSections] = useState("hero, loan options, how it works, faq");
  const [offer, setOffer] = useState("a free 15-minute call");

  return (
    <div className="mt-8 border-t border-slate-100 pt-8">
      <h3 className="text-lg font-semibold">Website page outline</h3>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <input value={goal} onChange={(e) => setGoal(e.target.value)} placeholder="Goal"
          className="rounded-full border border-slate-300 px-4 py-2 text-sm focus:border-violet-500 focus:outline-none" />
        <input value={audience} onChange={(e) => setAudience(e.target.value)} placeholder="Audience"
          className="rounded-full border border-slate-300 px-4 py-2 text-sm focus:border-violet-500 focus:outline-none" />
        <input value={sections} onChange={(e) => setSections(e.target.value)} placeholder="Sections (comma-separated)"
          className="rounded-full border border-slate-300 px-4 py-2 text-sm focus:border-violet-500 focus:outline-none" />
        <input value={offer} onChange={(e) => setOffer(e.target.value)} placeholder="Offer (for landing page)"
          className="rounded-full border border-slate-300 px-4 py-2 text-sm focus:border-violet-500 focus:outline-none" />
      </div>

      <div className="mt-4 flex flex-wrap gap-3">
        <GenerateButton
          onClick={() =>
            builder.pageSpec.generate(goal, audience, sections.split(",").map((s) => s.trim()).filter(Boolean))
          }
          loading={builder.pageSpec.loading}
        >
          Page outline
        </GenerateButton>
        <GenerateButton onClick={() => builder.landingPage.generate(goal, offer)} loading={builder.landingPage.loading}>
          Landing page draft
        </GenerateButton>
      </div>

      <ErrorNote error={builder.pageSpec.error ?? builder.landingPage.error} />
      <ResultBlock data={builder.pageSpec.data ?? builder.landingPage.data} />
    </div>
  );
}

export function ContentGeneratorPanel() {
  return (
    <Card>
      <MarketingGenerator />
      <GmbGenerator />
      <WebsiteBuilderGenerator />
    </Card>
  );
}
