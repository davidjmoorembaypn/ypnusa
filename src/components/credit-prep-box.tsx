import { ANNUAL_CREDIT_REPORT, CREDIT_PARTNER_DISCLOSURE, CREDIT_PREP_NO_PROMISE, creditPartners } from "@/lib/credit-prep";

const KIND_TEXT = { monitoring: "Credit monitoring", repair: "Help fixing report errors" } as const;

/**
 * A quiet "get credit-ready" note for national educational guides (loan program pages).
 * Never place it on an exclusive ZIP code, loan officer or territory page (see
 * .claude/rules/cerebro-compliance.md). The free federal site always comes first. A paid partner
 * link appears only when its settings are filled in (src/lib/credit-prep.ts) and always carries
 * the commission disclosure right beside it, not only in a footer.
 */
export function CreditPrepBox({ className = "" }: { className?: string }) {
  const partners = creditPartners();
  return (
    <aside aria-labelledby="credit-prep-heading" className={`rounded-2xl border border-white/15 bg-white/5 p-5 text-sm leading-6 text-white/75 ${className}`}>
      <h2 id="credit-prep-heading" className="text-base font-semibold text-white">
        Getting credit-ready
      </h2>
      <p className="mt-2">
        Check your own credit reports for free at{" "}
        <a href={ANNUAL_CREDIT_REPORT.url} target="_blank" rel="noopener noreferrer" className="text-violet-300 underline hover:text-violet-200">
          {ANNUAL_CREDIT_REPORT.name}
        </a>
        , the federally authorized site. If something on a report looks wrong, you can dispute it with the bureau that shows it.
      </p>
      {partners.length > 0 ? (
        <ul className="mt-3 space-y-2">
          {partners.map((partner) => (
            <li key={partner.kind}>
              {KIND_TEXT[partner.kind]}:{" "}
              <a href={partner.url} target="_blank" rel="sponsored noopener noreferrer" className="text-violet-300 underline hover:text-violet-200">
                {partner.name}
              </a>
              . <span className="text-white/70">{CREDIT_PARTNER_DISCLOSURE}</span>
            </li>
          ))}
        </ul>
      ) : null}
      <p className="mt-3 text-xs text-white/60">
        {CREDIT_PREP_NO_PROMISE} Marketing technology only — not a commitment to lend. Cerebro is an AI assistant: it never reviews credit files or makes credit decisions.
      </p>
    </aside>
  );
}
