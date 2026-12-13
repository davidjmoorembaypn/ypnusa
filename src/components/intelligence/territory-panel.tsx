"use client";

import Link from "next/link";
import { useState } from "react";
import { useAgent } from "@/lib/hooks/useAgent";
import { Card, ErrorNote, GenerateButton } from "./dashboard-shell";

/** What the "zip-suggest-territory" agent task returns (src/lib/agents/zipLogicAgent.ts). */
interface ZipAnswer {
  zip: string;
  status: "yours" | "open" | "taken" | "invalid";
  message: string;
  recommendation: string;
}

const STATUS_LABEL: Record<ZipAnswer["status"], string> = {
  yours: "Yours",
  open: "Open",
  taken: "Taken",
  invalid: "Not a valid ZIP code",
};

const STATUS_STYLE: Record<ZipAnswer["status"], string> = {
  yours: "bg-violet-100 text-violet-900",
  open: "bg-emerald-100 text-emerald-900",
  taken: "bg-amber-100 text-amber-900",
  invalid: "bg-slate-100 text-slate-800",
};

export function TerritoryPanel() {
  const [zip, setZip] = useState("");
  const agent = useAgent<ZipAnswer>();
  const ready = /^\d{5}$/.test(zip);

  async function check() {
    if (!ready) return;
    await agent.run({ type: "zip-suggest-territory", zip });
  }

  const answer = agent.data;

  return (
    <Card title="Check a ZIP code">
      <p className="text-sm text-slate-600">
        Enter a ZIP code to see if it is open, already yours, or taken, and what to do next. It uses the same
        check as the ZIP code checker on the site.
      </p>

      <form
        className="mt-4 flex flex-wrap items-center gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          void check();
        }}
      >
        <label htmlFor="territory-zip" className="sr-only">
          ZIP code
        </label>
        <input
          id="territory-zip"
          value={zip}
          onChange={(e) => setZip(e.target.value.replace(/\D/g, "").slice(0, 5))}
          placeholder="e.g. 93720"
          inputMode="numeric"
          autoComplete="postal-code"
          className="h-11 w-40 rounded-full border border-slate-300 px-4 text-base focus:border-violet-500 focus:outline-none"
        />
        <GenerateButton onClick={() => void check()} loading={agent.loading}>
          Check this ZIP code
        </GenerateButton>
      </form>
      {zip.length > 0 && !ready ? <p className="mt-2 text-sm text-slate-600">A ZIP code has 5 digits.</p> : null}

      <div className="mt-4">
        <ErrorNote error={agent.error} />
      </div>

      {answer ? (
        <div className="mt-4 rounded-2xl border border-slate-200 bg-slate-50 p-4" role="status">
          <p className="flex flex-wrap items-center gap-2">
            <span className="text-lg font-semibold text-slate-900">{answer.zip || zip}</span>
            <span className={`rounded-full px-3 py-1 text-sm font-semibold ${STATUS_STYLE[answer.status]}`}>
              {STATUS_LABEL[answer.status]}
            </span>
          </p>
          <p className="mt-2 text-sm text-slate-800">{answer.message}</p>
          <p className="mt-2 text-sm text-slate-700">{answer.recommendation}</p>
          {answer.status === "open" ? (
            <Link href="/pricing" className="mt-3 inline-block text-sm font-semibold text-violet-700 underline">
              See plans that lock a ZIP code
            </Link>
          ) : null}
        </div>
      ) : null}
    </Card>
  );
}
