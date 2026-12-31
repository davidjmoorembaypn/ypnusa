import type { Lang } from "@/lib/lang";

/**
 * The owner's required wording for every page with a calculator, rates or lead projections
 * (CLAUDE.md, "Brand and compliance"). One copy, so it reads the same beside every calculator.
 * Compliance text: do not reword without the owner's approval.
 */
export const CALCULATOR_DISCLAIMER =
  "Marketing technology only — not a commitment to lend. Cerebro, YPN USA's AI assistant, never quotes or locks rates and never makes credit decisions.";

/** The same words in Spanish, for the Spanish pages. Also compliance text. */
export const CALCULATOR_DISCLAIMER_ES =
  "Solo tecnología de mercadeo; no es un compromiso de prestar. Cerebro, el asistente de inteligencia artificial de YPN USA, nunca cotiza ni asegura tasas y nunca toma decisiones de crédito.";

/** `className` sets color and spacing, since calculators sit on both light and dark panels. */
export function CalculatorDisclaimer({ className = "mt-2 text-slate-600", lang = "en" }: { className?: string; lang?: Lang }) {
  return <p className={`text-xs leading-relaxed ${className}`}>{lang === "es" ? CALCULATOR_DISCLAIMER_ES : CALCULATOR_DISCLAIMER}</p>;
}
