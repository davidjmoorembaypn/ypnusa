"use client";

import { useState } from "react";
import Link from "next/link";
import { GOAL_COPY } from "@/lib/agent-onboarding";
import { trackFunnel } from "@/lib/funnel-events";
import type { AgentOnboardingRecord, OfficerReplyMode } from "@/lib/types";
import { getPricingTier, type PricingTierId } from "@/lib/pricing";

const STEPS = ["Your details", "Borrower emails", "Done"] as const;

/** Only choices Cerebro follows are offered here. This one decides what waits under Messages. */
const REPLY_CHOICES: ReadonlyArray<{ mode: OfficerReplyMode; title: string; text: string }> = [
  {
    mode: "live",
    title: "Send routine emails for me",
    text: "First replies, check-ins and rate alerts go out when the borrower agreed to be contacted. Anything unusual waits for you.",
  },
  {
    mode: "approve",
    title: "Ask me first",
    text: "What Cerebro drafts waits for your OK under Messages. New borrowers still get the automatic welcome emails.",
  },
];

/** Saved progress runs 1 to 5 (the older, longer setup): 1 is nothing yet, 5 is finished. */
const FINISHED = 5;

function stepFor(completed: number): 1 | 2 | 3 {
  return completed >= FINISHED ? 3 : completed >= 2 ? 2 : 1;
}

type FormState = Pick<AgentOnboardingRecord, "goal" | "goalDescription" | "territoryZip" | "connections" | "autonomy" | "confidenceThreshold">;

type ProfileForm = { fullName: string; nmlsId: string; phone: string; company: string };
type ProfileField = keyof ProfileForm | "photo";

const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_PHOTO_BYTES = 2 * 1024 * 1024;

function formatPhoneInput(digits: string): string {
  if (digits.length !== 10) return digits;
  return `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`;
}

/** Mirrors the server's checks (src/lib/officer-profile.ts) so the button only enables for input the server accepts. */
function profileProblems(profile: ProfileForm): Partial<Record<keyof ProfileForm, string>> {
  const problems: Partial<Record<keyof ProfileForm, string>> = {};
  const name = profile.fullName.trim();
  if (name.length < 2 || name.length > 80 || !/^\p{L}[\p{L}\p{M} .'’-]*$/u.test(name)) {
    problems.fullName = "Enter your full name (letters, spaces, hyphens and apostrophes).";
  }
  const nmls = profile.nmlsId.trim().replace(/^nmls\s*/i, "").replace(/^#/, "").replace(/\s+/g, "");
  if (!/^\d{4,10}$/.test(nmls)) problems.nmlsId = "Enter your NMLS ID: 4 to 10 digits.";
  let digits = profile.phone.replace(/\D/g, "");
  if (digits.length === 11 && digits.startsWith("1")) digits = digits.slice(1);
  if (!/^[2-9]\d{2}[2-9]\d{6}$/.test(digits)) problems.phone = "Enter a US phone number with area code, like (559) 512-0372.";
  if (profile.company.trim().length > 100) problems.company = "Company name must be 100 characters or fewer.";
  return problems;
}

/** Optional licensing details: company NMLS ID, licensed states, California license type, lender wording. */
type LicensingForm = { companyNmlsId: string; states: string; caType: "" | "ca_dre" | "ca_dfpi_cfl"; caDreNumber: string; isLender: boolean };

const US_STATE_CODES = new Set(
  ("AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA PR " +
    "RI SC SD TN TX UT VT VA WA WV WI WY GU VI").split(" "),
);

function licensingStates(licensing: LicensingForm): string[] {
  return [...new Set(licensing.states.toUpperCase().split(/[^A-Z]+/).filter(Boolean))];
}

/** Mirrors normalizeLicenses / the company NMLS check in src/lib/officer-profile.ts. */
function licensingProblems(licensing: LicensingForm): Partial<Record<"companyNmlsId" | "states" | "caDreNumber", string>> {
  const problems: Partial<Record<"companyNmlsId" | "states" | "caDreNumber", string>> = {};
  const companyNmls = licensing.companyNmlsId.replace(/\D/g, "");
  if (licensing.companyNmlsId.trim() && !/^\d{4,10}$/.test(companyNmls)) problems.companyNmlsId = "Company NMLS ID: 4 to 10 digits.";
  const bad = licensingStates(licensing).filter((code) => !US_STATE_CODES.has(code));
  if (bad.length > 0) problems.states = `Use two-letter state codes, like CA, AZ. Not recognized: ${bad.join(", ")}.`;
  if (licensingStates(licensing).includes("CA") && licensing.caType === "ca_dre" && !licensing.caDreNumber.trim()) {
    problems.caDreNumber = "Enter your California DRE license number.";
  }
  return problems;
}

function licensingPayload(licensing: LicensingForm) {
  const licenses = licensingStates(licensing)
    .filter((state) => US_STATE_CODES.has(state))
    .map((state) =>
      state === "CA" && licensing.caType === "ca_dre"
        ? { state, type: "ca_dre", number: licensing.caDreNumber.trim() }
        : state === "CA" && licensing.caType === "ca_dfpi_cfl"
          ? { state, type: "ca_dfpi_cfl" }
          : { state, type: "mlo" },
    );
  return {
    companyNmlsId: licensing.companyNmlsId.replace(/\D/g, ""),
    licenses,
    equalHousing: licensing.isLender ? "lender" : "opportunity",
  };
}

const DEFAULT_STATE: FormState = {
  goal: "speed_to_lead",
  goalDescription: GOAL_COPY.speed_to_lead.description,
  territoryZip: "",
  connections: { email: true, sms: false, calendar: false, crm: true },
  autonomy: "approval_first",
  confidenceThreshold: 80,
};

export function OnboardingWizard({
  email,
  initialProfile,
  purchasedZip,
  selectedZip,
  tier,
  dailyLimit,
  initialReplyMode,
  startAtProfile = false,
  initialPhotoUrl = null,
  initialBorrowerPagePath = null,
}: {
  email: string;
  initialProfile: AgentOnboardingRecord | null;
  /** The ZIP their paid plan locked, used to prefill step 1. */
  purchasedZip?: string;
  selectedZip?: string;
  tier: PricingTierId;
  dailyLimit: number;
  /** What Cerebro does today for this officer, not a wish: see replyModeFor. */
  initialReplyMode: OfficerReplyMode;
  /** Open on step 1 regardless of progress (dashboard "Complete your profile"). */
  startAtProfile?: boolean;
  initialPhotoUrl?: string | null;
  /** /lo/[slug] when the officer's borrower page is live. */
  initialBorrowerPagePath?: string | null;
}) {
  const [step, setStep] = useState<1 | 2 | 3>(startAtProfile ? 1 : stepFor(initialProfile?.completedStep ?? 1));
  const [replyMode, setReplyMode] = useState<OfficerReplyMode>(initialReplyMode);
  const [profile, setProfile] = useState<ProfileForm>(() => {
    const saved = initialProfile?.officerProfile;
    return {
      fullName: saved?.fullName ?? "",
      nmlsId: saved?.nmlsId ?? "",
      phone: saved?.phone ? formatPhoneInput(saved.phone) : "",
      company: saved?.company ?? "",
    };
  });
  const [licensing, setLicensing] = useState<LicensingForm>(() => {
    const saved = initialProfile?.officerProfile;
    const ca = saved?.licenses?.find((item) => item.state === "CA");
    return {
      companyNmlsId: saved?.companyNmlsId ?? "",
      states: (saved?.licenses ?? []).map((item) => item.state).join(", "),
      caType: ca?.type === "ca_dre" || ca?.type === "ca_dfpi_cfl" ? ca.type : "",
      caDreNumber: ca?.type === "ca_dre" ? ca.number ?? "" : "",
      isLender: saved?.equalHousing === "lender",
    };
  });
  const licenseIssues = licensingProblems(licensing);
  const [touched, setTouched] = useState<Partial<Record<keyof ProfileForm, boolean>>>({});
  const [fieldError, setFieldError] = useState<{ field: ProfileField; message: string } | null>(null);
  const [photoUrl, setPhotoUrl] = useState<string | null>(initialPhotoUrl);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [borrowerPagePath, setBorrowerPagePath] = useState<string | null>(initialBorrowerPagePath);
  const problems = profileProblems(profile);
  const profileValid = Object.keys(problems).length === 0 && Object.keys(licenseIssues).length === 0;
  // After a profile save, officers who already finished later steps go back to where they were.
  const [completed, setCompleted] = useState(Math.min(FINISHED, Math.max(1, initialProfile?.completedStep ?? 1)));
  const [form, setForm] = useState<FormState>(() => {
    const base = initialProfile ?? DEFAULT_STATE;
    return base.territoryZip ? base : { ...base, territoryZip: purchasedZip ?? selectedZip ?? "" };
  });
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const isPaid = dailyLimit > 0;

  async function save(nextStep: number, action = "save") {
    const reached = Math.max(completed, nextStep);
    setBusy(true); setNotice(""); setFieldError(null);
    try {
      const response = await fetch("/api/onboarding", {
        method: "POST", headers: { "content-type": "application/json" },
        // The profile is resent on every save while it is valid; officers who onboarded
        // before profiles existed can still finish later steps without one.
        body: JSON.stringify({
          ...form,
          completedStep: reached,
          action,
          // A details-only save never touches this choice.
          ...(action === "profile" ? {} : { replyMode }),
          profile: action === "profile" || profileValid ? { ...profile, ...licensingPayload(licensing) } : undefined,
        }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) {
        const message = typeof body?.error === "string" ? body.error : "Unable to save.";
        if (body?.code === "INVALID_PROFILE" && typeof body?.field === "string") {
          setFieldError({ field: body.field as ProfileField, message });
          setStep(1);
        }
        setNotice(message);
        return false;
      }
      if (action === "profile") trackFunnel("growth_profile_saved", { source: "onboarding", step: nextStep });
      if (body && "borrowerPagePath" in body) {
        setBorrowerPagePath(typeof body.borrowerPagePath === "string" ? body.borrowerPagePath : null);
        if (typeof body.borrowerPagePath === "string" && !borrowerPagePath) trackFunnel("mlo_site_configured", { source: "onboarding", step: nextStep });
      }
      setCompleted(reached);
      setStep(stepFor(reached));
      return true;
    } catch {
      setNotice("Network error. Check your connection and try again.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function uploadPhoto(file: File | undefined) {
    if (!file) return;
    setFieldError(null);
    // Quick client checks; the server re-checks the size and reads the real type from the file's bytes.
    if (!PHOTO_TYPES.includes(file.type)) {
      setFieldError({ field: "photo", message: "Upload a JPEG, PNG or WebP image." });
      return;
    }
    if (file.size > MAX_PHOTO_BYTES) {
      setFieldError({ field: "photo", message: "Photos must be 2 MB or smaller." });
      return;
    }
    setPhotoBusy(true);
    try {
      const data = new FormData();
      data.append("photo", file);
      const response = await fetch("/api/onboarding/photo", { method: "POST", body: data });
      const body = await response.json().catch(() => ({}));
      if (!response.ok || typeof body?.photoUrl !== "string") {
        setFieldError({ field: "photo", message: typeof body?.error === "string" ? body.error : "Unable to upload your photo." });
        return;
      }
      setPhotoUrl(body.photoUrl);
    } catch {
      setFieldError({ field: "photo", message: "Network error. Check your connection and try again." });
    } finally {
      setPhotoBusy(false);
    }
  }

  async function removePhoto() {
    setPhotoBusy(true); setFieldError(null);
    try {
      const response = await fetch("/api/onboarding/photo", { method: "DELETE" });
      if (response.ok) setPhotoUrl(null);
      else setFieldError({ field: "photo", message: "Unable to remove your photo." });
    } catch {
      setFieldError({ field: "photo", message: "Network error. Check your connection and try again." });
    } finally {
      setPhotoBusy(false);
    }
  }

  /** The message to show under a profile field: a server error first, else a client check once touched. */
  function errorFor(field: keyof ProfileForm): string | undefined {
    if (fieldError?.field === field) return fieldError.message;
    return touched[field] ? problems[field] : undefined;
  }

  const inputClass = "mt-2 w-full rounded-2xl border border-[#cfc5b4] bg-white px-4 py-3.5 text-base outline-none focus:border-[#9a6b19] focus:ring-2 focus:ring-[#e9d7b3] aria-[invalid=true]:border-[#b4532a]";

  return (
    <main className="min-h-screen bg-[#f6f2e9] text-[#102239]">
      <header className="border-b border-[#d8d0c1] bg-[#fbf8f1]/95 px-5 py-4">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4">
          <Link href="/dashboard" className="text-lg font-black tracking-[-0.03em] text-[#0b2038]">YPN <span className="font-medium">USA</span></Link>
          <div className="text-right"><p className="text-xs font-semibold text-[#0b2038]">{email}</p><p className="text-xs uppercase tracking-[0.16em] text-[#8a6421]">{getPricingTier(tier).name} plan</p></div>
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-5 py-7 md:py-10">
        <nav aria-label="Setup progress" className="grid grid-cols-3 border-b border-[#d8d0c1] pb-6">
          {STEPS.map((label, index) => {
            const number = index + 1; const done = number < step; const active = number === step;
            return <button key={label} type="button" onClick={() => number <= stepFor(completed) && setStep(number as 1 | 2 | 3)} className="group flex flex-col items-center gap-2 text-center" aria-current={active ? "step" : undefined}>
              <span className={`grid h-8 w-8 place-items-center rounded-full border text-xs font-bold ${done ? "border-[#aa7a24] bg-[#aa7a24] text-white" : active ? "border-[#102239] bg-[#102239] text-white" : "border-[#cfc5b4] bg-[#fbf8f1] text-[#817968]"}`}>{done ? "✓" : number}</span>
              <span className={`text-xs font-bold ${active ? "text-[#102239]" : "text-[#817968]"}`}>{label}</span>
            </button>;
          })}
        </nav>

        <div className="mt-8 grid gap-8 lg:grid-cols-[1.08fr_.92fr]">
          <section className="rounded-[28px] border border-[#d8d0c1] bg-[#fffdf8] p-6 shadow-[0_18px_55px_rgba(30,38,48,.08)] md:p-10">
            {step === 1 && <>
              <p className="text-xs font-bold uppercase tracking-[0.22em] text-[#9a6b19]">Step 1 of 3</p>
              <h1 className="mt-4 text-4xl font-semibold leading-[1.05] tracking-[-0.045em] md:text-5xl">Tell borrowers who you are.</h1>
              <p className="mt-5 max-w-xl text-base leading-7 text-[#536070]">About 2 minutes. Your name, NMLS ID, phone and photo go on your borrower page and on what Cerebro writes for you.</p>
              <details className="mt-7 overflow-hidden rounded-2xl border border-[#d8d0c1] bg-white">
                <summary className="cursor-pointer list-none px-5 py-4 text-sm font-bold text-[#102239] marker:hidden">
                  See how YPN USA and Cerebro work <span className="ml-2 font-medium text-[#9a6b19]">Optional video</span>
                </summary>
                <div className="border-t border-[#e4ddcf] p-3">
                  <div className="aspect-video overflow-hidden rounded-xl bg-[#102239]">
                    <iframe
                      className="h-full w-full"
                      src="https://www.youtube-nocookie.com/embed/MdwrE3LjLMA?rel=0"
                      title="YPN USA overview"
                      loading="lazy"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                      referrerPolicy="strict-origin-when-cross-origin"
                      allowFullScreen
                    />
                  </div>
                  <p className="px-2 pb-1 pt-3 text-xs leading-5 text-[#647080]">You don&rsquo;t need to watch it to finish setup.</p>
                </div>
              </details>
              <div className="mt-8 grid gap-5 sm:grid-cols-2">
                {([
                  ["fullName", "Full name", "text", "name", "Jane Doe", undefined],
                  ["nmlsId", "NMLS ID", "text", "off", "e.g. 1234567", "numeric"],
                  ["phone", "Phone", "tel", "tel", "(555) 123-4567", "tel"],
                  ["company", "Company or brokerage (optional)", "text", "organization", "e.g. Valley Home Loans", undefined],
                ] as const).map(([field, label, type, autoComplete, placeholder, inputMode]) => {
                  const error = errorFor(field);
                  return (
                    <div key={field} className={field === "fullName" || field === "company" ? "sm:col-span-2" : undefined}>
                      <label className="block text-sm font-bold" htmlFor={`profile-${field}`}>{label}</label>
                      <input
                        id={`profile-${field}`}
                        type={type}
                        autoComplete={autoComplete}
                        inputMode={inputMode}
                        required={field !== "company"}
                        maxLength={field === "company" ? 100 : field === "fullName" ? 80 : 20}
                        value={profile[field]}
                        onChange={e => { setProfile({ ...profile, [field]: e.target.value }); if (fieldError?.field === field) setFieldError(null); }}
                        onBlur={() => setTouched({ ...touched, [field]: true })}
                        placeholder={placeholder}
                        aria-invalid={error ? true : undefined}
                        aria-describedby={error ? `profile-${field}-error` : undefined}
                        className={inputClass}
                      />
                      {error ? <p id={`profile-${field}-error`} className="mt-1.5 text-xs font-semibold text-[#9a3b16]">{error}</p> : null}
                    </div>
                  );
                })}
              </div>

              <fieldset className="mt-6 rounded-2xl border border-[#d8d0c1] bg-white p-4">
                <legend className="px-1 text-sm font-bold">Licensing <span className="font-medium text-[#647080]">(adds the right disclosures to every message)</span></legend>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-sm font-bold" htmlFor="profile-companyNmlsId">Company NMLS ID <span className="font-medium text-[#647080]">(optional)</span></label>
                    <input id="profile-companyNmlsId" inputMode="numeric" maxLength={20} value={licensing.companyNmlsId} onChange={e => setLicensing({ ...licensing, companyNmlsId: e.target.value })} placeholder="e.g. 7890" aria-invalid={licenseIssues.companyNmlsId ? true : undefined} className={inputClass} />
                    {licenseIssues.companyNmlsId ? <p className="mt-1.5 text-xs font-semibold text-[#9a3b16]">{licenseIssues.companyNmlsId}</p> : null}
                  </div>
                  <div>
                    <label className="block text-sm font-bold" htmlFor="profile-states">States you&apos;re licensed in</label>
                    <input id="profile-states" maxLength={200} value={licensing.states} onChange={e => setLicensing({ ...licensing, states: e.target.value })} placeholder="e.g. CA, AZ" aria-invalid={licenseIssues.states ? true : undefined} aria-describedby="profile-states-help" className={inputClass} />
                    <p id="profile-states-help" className="mt-1.5 text-xs text-[#647080]">Cerebro won&apos;t write to borrowers in other states.</p>
                    {licenseIssues.states ? <p className="mt-1 text-xs font-semibold text-[#9a3b16]">{licenseIssues.states}</p> : null}
                  </div>
                  {licensingStates(licensing).includes("CA") ? (
                    <>
                      <div>
                        <label className="block text-sm font-bold" htmlFor="profile-caType">California license</label>
                        <select id="profile-caType" value={licensing.caType} onChange={e => setLicensing({ ...licensing, caType: e.target.value as LicensingForm["caType"] })} className={inputClass}>
                          <option value="">Not sure / other</option>
                          <option value="ca_dre">DRE (real estate license with MLO endorsement)</option>
                          <option value="ca_dfpi_cfl">DFPI (California Financing Law)</option>
                        </select>
                      </div>
                      {licensing.caType === "ca_dre" ? (
                        <div>
                          <label className="block text-sm font-bold" htmlFor="profile-caDre">DRE license number</label>
                          <input id="profile-caDre" maxLength={20} value={licensing.caDreNumber} onChange={e => setLicensing({ ...licensing, caDreNumber: e.target.value })} placeholder="e.g. 01234567" aria-invalid={licenseIssues.caDreNumber ? true : undefined} className={inputClass} />
                          {licenseIssues.caDreNumber ? <p className="mt-1.5 text-xs font-semibold text-[#9a3b16]">{licenseIssues.caDreNumber}</p> : null}
                        </div>
                      ) : null}
                    </>
                  ) : null}
                  <label className="flex items-center gap-2 text-sm sm:col-span-2">
                    <input type="checkbox" checked={licensing.isLender} onChange={e => setLicensing({ ...licensing, isLender: e.target.checked })} />
                    My company is a direct lender (show &ldquo;Equal Housing Lender&rdquo; instead of &ldquo;Equal Housing Opportunity&rdquo;)
                  </label>
                </div>
              </fieldset>

              <fieldset className="mt-6">
                <legend className="text-sm font-bold">Headshot <span className="font-medium text-[#647080]">(recommended)</span></legend>
                <div className="mt-2 flex flex-wrap items-center gap-4 rounded-2xl border border-[#d8d0c1] bg-white p-4">
                  {photoUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element -- a private, per-officer API image; nothing to optimize.
                    <img src={photoUrl} alt="Your headshot" width={72} height={72} className="h-[72px] w-[72px] rounded-full object-cover" />
                  ) : (
                    <span aria-hidden className="grid h-[72px] w-[72px] place-items-center rounded-full bg-[#f4ead5] text-xs font-bold text-[#8a6421]">Photo</span>
                  )}
                  <div className="min-w-0 flex-1">
                    <label htmlFor="profile-photo" className="inline-flex cursor-pointer rounded-full border border-[#cfc5b4] px-4 py-2 text-sm font-bold focus-within:ring-2 focus-within:ring-[#e9d7b3]">
                      {photoBusy ? "Uploading…" : photoUrl ? "Replace photo" : "Upload photo"}
                      <input
                        id="profile-photo"
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        className="sr-only"
                        disabled={photoBusy}
                        aria-describedby="profile-photo-help"
                        onChange={e => { void uploadPhoto(e.target.files?.[0]); e.target.value = ""; }}
                      />
                    </label>
                    {photoUrl ? <button type="button" disabled={photoBusy} onClick={() => void removePhoto()} className="ml-3 text-sm font-semibold text-[#536070] underline underline-offset-4 disabled:opacity-40">Remove</button> : null}
                    <p id="profile-photo-help" className="mt-2 text-xs text-[#647080]">JPEG, PNG or WebP, up to 2 MB. A clear, front-facing photo works best.</p>
                    {fieldError?.field === "photo" ? <p role="alert" className="mt-1.5 text-xs font-semibold text-[#9a3b16]">{fieldError.message}</p> : null}
                  </div>
                </div>
              </fieldset>

              <label className="mt-6 block text-sm font-bold" htmlFor="zip">ZIP code where you work</label>
              <input id="zip" inputMode="numeric" autoComplete="postal-code" maxLength={5} value={form.territoryZip ?? ""} onChange={e => setForm({ ...form, territoryZip: e.target.value.replace(/\D/g, "").slice(0,5) })} placeholder="e.g. 78701" aria-describedby="zip-help" className={inputClass} />
              <p id="zip-help" className="mt-1.5 text-xs text-[#647080]">{purchasedZip ? `ZIP code ${purchasedZip} is locked to you.` : "Typing it here doesn\u2019t lock it. A ZIP code locks at your first payment on a paid plan."}</p>
              <button disabled={busy || photoBusy || !profileValid || !/^\d{5}$/.test(form.territoryZip ?? "")} onClick={() => { setTouched({ fullName: true, nmlsId: true, phone: true, company: true }); void save(2, "profile"); }} className="mt-7 rounded-full bg-[#102239] px-6 py-3 text-sm font-bold text-white disabled:cursor-not-allowed disabled:opacity-40">Save and continue</button>
              {!profileValid ? (
                <p className="mt-3 text-xs text-[#647080]">
                  {Object.keys(problems).length > 0 ? "Add your full name, NMLS ID and phone to continue." : "Fix the licensing details above to continue."}
                </p>
              ) : null}
            </>}

            {step === 2 && <>
              <p className="text-xs font-bold uppercase tracking-[0.22em] text-[#9a6b19]">Step 2 of 3</p>
              <h1 className="mt-4 text-4xl font-semibold leading-[1.05] tracking-[-0.045em] md:text-5xl">How should Cerebro email your borrowers?</h1>
              <p className="mt-5 text-base leading-7 text-[#536070]">You can change this any time. Cerebro never quotes a rate or makes a loan decision either way.</p>
              <fieldset className="mt-7 space-y-3">
                <legend className="sr-only">How Cerebro emails your borrowers</legend>
                {REPLY_CHOICES.map((choice) => (
                  <label key={choice.mode} className={`flex cursor-pointer items-start gap-3 rounded-2xl border p-4 ${replyMode === choice.mode ? "border-[#aa7a24] bg-[#f4ead5]" : "border-[#d8d0c1] bg-white"}`}>
                    <input type="radio" name="reply-mode" value={choice.mode} checked={replyMode === choice.mode} onChange={() => setReplyMode(choice.mode)} className="mt-1 h-5 w-5 shrink-0 accent-[#aa7a24]" />
                    <span>
                      <span className="block font-bold">{choice.title}</span>
                      <span className="mt-1 block text-sm leading-6 text-[#536070]">{choice.text}</span>
                    </span>
                  </label>
                ))}
              </fieldset>
              <div className="mt-7 flex gap-3">
                <button type="button" onClick={() => setStep(1)} className="rounded-full border border-[#cfc5b4] px-5 py-3 text-sm font-bold">Back</button>
                <button type="button" disabled={busy} onClick={() => void save(FINISHED, isPaid ? "activate" : "save")} className="rounded-full bg-[#102239] px-6 py-3 text-sm font-bold text-white disabled:opacity-40">{busy ? "Saving…" : "Finish setup"}</button>
              </div>
            </>}

            {step === 3 && <>
              <p className="text-xs font-bold uppercase tracking-[0.22em] text-[#9a6b19]">Step 3 of 3</p>
              <h1 className="mt-4 text-4xl font-semibold leading-[1.05] tracking-[-0.045em] md:text-5xl">{isPaid ? "You\u2019re set up." : "Your details are saved."}</h1>
              <p className="mt-5 text-base leading-7 text-[#536070]">
                {!isPaid
                  ? "Cerebro answers and follows up with your own borrowers on a paid plan, with one ZIP code locked to you."
                  : replyMode === "live"
                    ? "Cerebro sends routine emails for you. Anything that needs you shows under Messages."
                    : "Cerebro\u2019s drafts wait for your OK under Messages."}
              </p>
              <div className="mt-7 rounded-2xl border border-[#d8d0c1] bg-white p-5">
                <p className="text-sm font-bold">Your borrower page</p>
                {borrowerPagePath ? (
                  <p className="mt-2 break-words text-sm leading-6 text-[#536070]">
                    Live at{" "}
                    <a href={borrowerPagePath} target="_blank" rel="noopener noreferrer" data-funnel-event="site_preview_open" data-funnel-source="onboarding" className="font-semibold text-[#7a571b] underline underline-offset-4">
                      {borrowerPagePath}<span className="sr-only"> (opens in a new tab)</span>
                    </a>
                    . Share it anywhere; requests started there go to you.
                  </p>
                ) : (
                  <p className="mt-2 text-sm leading-6 text-[#536070]">
                    It goes live once your details are saved and a paid plan has locked your ZIP code.{" "}
                    {profileValid
                      ? <Link href={isPaid ? "/dashboard" : "/pricing"} className="font-semibold text-[#7a571b] underline underline-offset-4">{isPaid ? "See my ZIP code" : "Lock my ZIP code"}</Link>
                      : <button type="button" onClick={() => setStep(1)} className="font-semibold text-[#7a571b] underline underline-offset-4">Add my details</button>}
                  </p>
                )}
              </div>
              <div className="mt-7 flex flex-wrap gap-3">
                <Link href="/dashboard" className="rounded-full bg-[#102239] px-6 py-3 text-sm font-bold text-white">Go to Today</Link>
                {isPaid ? null : <Link href="/pricing" className="rounded-full bg-[#aa7a24] px-6 py-3 text-sm font-bold text-white">See plans</Link>}
                <button type="button" onClick={() => setStep(2)} className="rounded-full border border-[#cfc5b4] px-5 py-3 text-sm font-bold">Change borrower emails</button>
              </div>
            </>}
            {notice && <p role="status" className="mt-5 text-sm font-semibold text-[#7a571b]">{notice}</p>}
          </section>

          <aside className="self-start rounded-[28px] border border-[#d8d0c1] bg-[#fbf8f1] p-6 md:p-8 lg:sticky lg:top-6">
            <h2 className="text-xl font-semibold tracking-[-0.02em]">What Cerebro does for you</h2>
            <ol className="mt-5 space-y-4 text-sm leading-6 text-[#536070]">
              <li><span className="block font-bold text-[#102239]">Answers borrowers day and night</span>On your page, with a few questions about their loan.</li>
              <li><span className="block font-bold text-[#102239]">Writes the follow-up</span>Only to borrowers who agreed to be contacted, and only in states you&rsquo;re licensed in.</li>
              <li><span className="block font-bold text-[#102239]">Hands you what matters</span>Rates, approvals and anything unusual always come to you.</li>
            </ol>
          </aside>
        </div>
      </div>
    </main>
  );
}
