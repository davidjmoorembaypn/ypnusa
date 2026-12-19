/**
 * The owner's required wording for every page with a calculator, rates or lead projections
 * (CLAUDE.md, "Brand and compliance"). One copy, so it reads the same beside every calculator.
 * Compliance text: do not reword without the owner's approval.
 */
export const CALCULATOR_DISCLAIMER =
  "Marketing technology only — not a commitment to lend. Cerebro, YPN USA's AI assistant, never quotes or locks rates and never makes credit decisions.";

/** `className` sets color and spacing, since calculators sit on both light and dark panels. */
export function CalculatorDisclaimer({ className = "mt-2 text-slate-600" }: { className?: string }) {
  return <p className={`text-xs leading-relaxed ${className}`}>{CALCULATOR_DISCLAIMER}</p>;
}
