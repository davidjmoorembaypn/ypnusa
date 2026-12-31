"use client";

import { useState, type ReactNode } from "react";
import { track } from "@/lib/track";
import { borrowerIntakeHref } from "@/lib/borrower-intake-href";
import type { Lang } from "@/lib/lang";

type Goal = "buy" | "refinance";
type LoanChoice = "FHA" | "VA" | "CONVENTIONAL" | "unsure";

const LOAN_CHOICES: Array<{ value: LoanChoice; label: string; labelEs?: string }> = [
  { value: "FHA", label: "FHA" },
  { value: "VA", label: "VA" },
  { value: "CONVENTIONAL", label: "Conventional", labelEs: "Convencional" },
  { value: "unsure", label: "Not sure", labelEs: "No sé" },
];

/**
 * The short first step above the fold. It collects no personal details: it opens the borrower
 * intake (which asks for contact details and consent, and routes to the loan officer holding the
 * ZIP code) already set to the borrower's goal and loan type.
 */
export function BorrowerQuickStart({ zip, city, lang = "en" }: { zip: string; city: string; lang?: Lang }) {
  const say = (en: string, es: string) => (lang === "es" ? es : en);
  const [goal, setGoal] = useState<Goal>("buy");
  const [loan, setLoan] = useState<LoanChoice>("unsure");

  const program = goal === "refinance" ? "REFI" : loan === "unsure" ? undefined : loan;
  const href = borrowerIntakeHref(zip, program, undefined, lang);

  return (
    <form
      action="/embed/intake"
      method="get"
      onSubmit={(event) => {
        event.preventDefault();
        track("lead_form_start", { zip, goal, loan_type: loan, page_type: "borrower_zip", ...(lang === "es" ? { language: "es" } : {}) });
        window.location.assign(href);
      }}
      className="rounded-3xl bg-white p-6 text-slate-900 shadow-2xl ring-1 ring-white/20"
      aria-labelledby="quick-start-heading"
    >
      <h2 id="quick-start-heading" className="text-xl font-semibold">
        {say(`Start your ${city} home loan`, `Empiece su préstamo para casa en ${city}`)}
      </h2>
      <p className="mt-1 text-sm text-slate-600">{say("Two quick choices, then a few questions. No credit check to start.", "Dos opciones rápidas y luego unas preguntas. Para empezar no se revisa su crédito.")}</p>

      <fieldset className="mt-5">
        <legend className="text-sm font-semibold">{say("I want to", "Quiero")}</legend>
        <div className="mt-2 grid grid-cols-2 gap-2">
          <Choice name="goal" checked={goal === "buy"} onChange={() => setGoal("buy")}>
            {say("Buy a home", "Comprar casa")}
          </Choice>
          <Choice name="goal" checked={goal === "refinance"} onChange={() => setGoal("refinance")}>
            {say("Refinance", "Refinanciar")}
          </Choice>
        </div>
      </fieldset>

      {goal === "buy" ? (
        <fieldset className="mt-4">
          <legend className="text-sm font-semibold">{say("Loan type", "Tipo de préstamo")}</legend>
          <div className="mt-2 grid grid-cols-2 gap-2">
            {LOAN_CHOICES.map((choice) => (
              <Choice key={choice.value} name="loan" checked={loan === choice.value} onChange={() => setLoan(choice.value)}>
                {say(choice.label, choice.labelEs ?? choice.label)}
              </Choice>
            ))}
          </div>
        </fieldset>
      ) : null}

      {/* Without JavaScript the form still opens the intake for this ZIP code. */}
      <input type="hidden" name="funnelSource" value={`zip-${zip}`} />
      <input type="hidden" name="zip" value={zip} />
      {program ? <input type="hidden" name="program" value={program} /> : null}
      {lang === "es" ? <input type="hidden" name="lang" value="es" /> : null}

      <button
        type="submit"
        className="mt-5 inline-flex min-h-[48px] w-full items-center justify-center rounded-full bg-amber-400 px-6 py-3 text-base font-bold text-[#09081b] shadow-lg shadow-amber-500/30 transition hover:brightness-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
      >
        {goal === "refinance" ? say("Check my refinance options", "Ver mis opciones para refinanciar") : say("Get pre-approved", "Empezar mi preaprobación")}
      </button>
      <p className="mt-3 text-xs leading-4 text-slate-500">
        {say(
          `Starting is not an application or a commitment to lend. A licensed loan officer for ZIP code ${zip} follows up.`,
          `Empezar no es una solicitud de préstamo ni un compromiso de prestar. Le contactará un oficial de préstamos con licencia para el código postal ${zip}.`,
        )}
      </p>
    </form>
  );
}

function Choice({ name, checked, onChange, children }: { name: string; checked: boolean; onChange: () => void; children: ReactNode }) {
  return (
    <label
      className={`flex min-h-[44px] cursor-pointer items-center justify-center rounded-xl border px-3 py-2 text-sm font-semibold transition ${
        checked ? "border-violet-600 bg-violet-50 text-violet-900" : "border-slate-200 bg-white text-slate-700 hover:border-violet-300"
      }`}
    >
      <input type="radio" name={name} checked={checked} onChange={onChange} className="sr-only" />
      {children}
    </label>
  );
}

/** tel: link that records a phone_click GA4 event. */
export function TrackedPhoneLink({ phone, display, zip, className }: { phone: string; display: string; zip: string; className?: string }) {
  return (
    <a href={`tel:${phone}`} onClick={() => track("phone_click", { zip, page_type: "borrower_zip" })} className={className}>
      {display}
    </a>
  );
}
