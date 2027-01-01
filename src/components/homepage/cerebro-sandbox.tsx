"use client";

import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import type { SampleOpenHouse, SamplePastClient } from "@/lib/sandbox-samples";
import { track } from "@/lib/track";
import { CerebroLiveDemo } from "./cerebro-live-demo";

const TABS = [
  ["borrower", "New borrower"],
  ["past_clients", "Past clients"],
  ["open_house", "Open house"],
] as const;

type TabId = (typeof TABS)[number][0];

const CARD = "rounded-3xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5";

function SampleTag({ children = "Sample" }: { children?: ReactNode }) {
  return <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-950">{children}</span>;
}

function CardHead({ title, tag }: { title: string; tag?: string }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
      <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
      <SampleTag>{tag}</SampleTag>
    </div>
  );
}

function PastClients({ clients }: { clients: SamplePastClient[] }) {
  const [picked, setPicked] = useState(0);
  const client = clients[picked];
  return (
    <div>
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className={CARD}>
          <CardHead title="Money on the table: who to call first" />
          <p className="mt-4 text-sm leading-relaxed text-slate-700">
            Upload your closed loans and Cerebro points out the ones worth a check-in, and why. Tap a client.
          </p>
          <ul className="mt-4 grid gap-2">
            {clients.map((item, index) => (
              <li key={item.name}>
                <button
                  type="button"
                  aria-pressed={index === picked}
                  onClick={() => {
                    setPicked(index);
                    track("sandbox_past_client", { index });
                  }}
                  className={`min-h-11 w-full rounded-2xl border px-4 py-3 text-left text-sm ${
                    index === picked ? "border-violet-700 bg-violet-50" : "border-slate-300 bg-white hover:bg-slate-50"
                  }`}
                >
                  <span className="block font-semibold text-slate-900">{item.name}</span>
                  <span className="block text-slate-600">{item.loan}</span>
                  <span className={`mt-1 block font-semibold ${item.reasons.length > 0 ? "text-emerald-800" : "text-slate-600"}`}>
                    {item.reasons.join(" · ") || "Nothing to act on now"}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
        <div className={CARD} aria-live="polite">
          <CardHead title={`Check-in for ${client.name}`} tag="Sample draft" />
          {client.body ? (
            <>
              <p className="mt-4 text-sm font-semibold text-slate-900">Subject: {client.subject}</p>
              <p className="mt-2 whitespace-pre-line break-words text-sm leading-relaxed text-slate-800">{client.body}</p>
            </>
          ) : (
            <p className="mt-4 text-sm leading-relaxed text-slate-700">Neither number stands out for this loan, so Cerebro doesn&rsquo;t suggest a message.</p>
          )}
          <p className="mt-4 rounded-xl bg-slate-100 px-3 py-2 text-xs font-semibold leading-5 text-slate-800">
            You send it from your own email, or switch on automatic check-ins. The message never quotes a rate, a payment or a saving.
          </p>
        </div>
      </div>
      <p className="mt-4 text-center text-xs text-slate-600">
        Made-up clients and a made-up market average. In your dashboard the comparison uses a dated public average that only you see. It is a reason to call, not an offer or a credit
        decision. On Growth and Exclusive. Marketing technology only — not a commitment to lend.
      </p>
    </div>
  );
}

function OpenHouse({ home }: { home: SampleOpenHouse }) {
  const box = home.qr.size + 8;
  return (
    <div>
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className={`${CARD} text-center`}>
          <CardHead title="The flyer you print" />
          <p className="mt-5 text-xl font-semibold text-slate-900">{home.address}</p>
          <p className="mt-1 text-sm text-slate-700">
            {home.when} · {home.price}
          </p>
          <svg viewBox={`-4 -4 ${box} ${box}`} width={176} height={176} role="img" aria-label="Sample QR code that opens the Cerebro page" className="mx-auto mt-4 bg-white" shapeRendering="crispEdges">
            <path d={home.qr.path} stroke="#000000" strokeWidth={1} fill="none" />
          </svg>
          <p className="mt-3 text-sm font-semibold text-slate-900">Scan for the payment example and questions, day or night</p>
          <p className="mt-1 text-xs text-slate-600">[Your Name] · NMLS #[your NMLS ID]</p>
        </div>
        <div className={CARD}>
          <CardHead title="The page buyers open" />
          <p className="mt-4 text-sm font-semibold text-slate-900">A monthly payment example, from the figures you type in:</p>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-800">
            {home.lines.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
          <p className="mt-4 text-sm font-semibold text-slate-900">Cerebro, already knowing which home it is:</p>
          <ol className="mt-2 flex flex-col gap-2 text-sm leading-relaxed">
            <li className="max-w-[88%] self-end rounded-2xl rounded-br-md bg-slate-900 px-4 py-2.5 text-white">What is the mortgage insurance line?</li>
            <li className="max-w-[88%] self-start rounded-2xl rounded-bl-md border border-slate-200 bg-slate-50 px-4 py-2.5 text-slate-900">
              It is a cost many loans add when the down payment is under 20%. [Your Name] will go over real numbers with you. Are you hoping to buy in the next few months?
            </li>
          </ol>
          <p className="mt-4 rounded-xl bg-slate-100 px-3 py-2 text-xs font-semibold leading-5 text-slate-800">
            The payment example comes off the page 14 days after you last update it, so an old rate never lingers.
          </p>
        </div>
      </div>
      <p className="mt-4 text-center text-xs text-slate-600">
        Made-up home and conversation. Cerebro never quotes or locks rates and never makes credit decisions. On Growth and Exclusive. Marketing technology only — not a commitment to lend.
      </p>
    </div>
  );
}

/**
 * The homepage sandbox: a new borrower (live AI), past clients and an open house, one tab each.
 * Every panel is in the first HTML, so the text is there for search engines and without JavaScript
 * the first tab still shows.
 */
export function CerebroSandbox({ pastClients, openHouse }: { pastClients: SamplePastClient[]; openHouse: SampleOpenHouse }) {
  const [active, setActive] = useState<TabId>("borrower");
  const baseId = useId();
  const buttons = useRef<Partial<Record<TabId, HTMLButtonElement | null>>>({});

  function pick(tab: TabId) {
    if (tab !== active) track("sandbox_tab", { tab });
    setActive(tab);
  }

  function onKeyDown(event: KeyboardEvent) {
    const index = TABS.findIndex(([id]) => id === active);
    const target = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: TABS.length - 1 }[event.key];
    if (target === undefined) return;
    event.preventDefault();
    const [id] = TABS[(target + TABS.length) % TABS.length];
    pick(id);
    buttons.current[id]?.focus();
  }

  const panels: Record<TabId, ReactNode> = {
    borrower: <CerebroLiveDemo />,
    past_clients: <PastClients clients={pastClients} />,
    open_house: <OpenHouse home={openHouse} />,
  };

  return (
    <div>
      <div role="tablist" aria-label="Try Cerebro" onKeyDown={onKeyDown} className="mx-auto mb-6 grid max-w-xl grid-cols-3 gap-1 rounded-2xl border border-slate-300 bg-slate-100 p-1">
        {TABS.map(([id, label]) => (
          <button
            key={id}
            ref={(element) => {
              buttons.current[id] = element;
            }}
            type="button"
            role="tab"
            id={`${baseId}-${id}-tab`}
            aria-selected={active === id}
            aria-controls={`${baseId}-${id}`}
            tabIndex={active === id ? 0 : -1}
            onClick={() => pick(id)}
            className={`min-h-11 rounded-xl px-2 text-sm font-semibold ${active === id ? "bg-white text-slate-900 shadow-sm" : "text-slate-700 hover:text-slate-900"}`}
          >
            {label}
          </button>
        ))}
      </div>
      {TABS.map(([id]) => (
        <div key={id} role="tabpanel" id={`${baseId}-${id}`} aria-labelledby={`${baseId}-${id}-tab`} hidden={active !== id}>
          {panels[id]}
        </div>
      ))}
    </div>
  );
}
