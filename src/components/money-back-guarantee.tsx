import Link from "next/link";
import { MONEY_BACK_HEADLINE, MONEY_BACK_TERMS } from "@/lib/pricing";

/** The paid plans' money-back guarantee, in the same words as the Terms of Service refund clause. */
export function MoneyBackGuarantee({ className = "" }: { className?: string }) {
  return (
    <div className={`flex items-start gap-3 rounded-2xl border border-emerald-300 bg-emerald-50 p-4 text-left text-emerald-950 ${className}`}>
      <span aria-hidden className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-700 text-base font-bold text-white">
        ✓
      </span>
      <p className="text-sm leading-relaxed">
        <span className="block font-bold">{MONEY_BACK_HEADLINE}</span>
        {MONEY_BACK_TERMS}{" "}
        <Link href="/terms-of-service" className="font-semibold underline underline-offset-2">
          Terms
        </Link>
      </p>
    </div>
  );
}
