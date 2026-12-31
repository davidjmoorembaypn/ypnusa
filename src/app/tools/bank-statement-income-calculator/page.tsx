import type { Metadata } from "next";
import { BankStatementCalculator } from "@/components/niche-calculators/bank-statement-calculator";
import { CalculatorPage } from "@/components/niche-calculators/calculator-page";
import { BANK_STATEMENT_CALC as CONTENT } from "@/content/niche-calculators";
import { marketingMetadata } from "@/lib/seo";

export const metadata: Metadata = marketingMetadata({ title: CONTENT.title, description: CONTENT.description, path: CONTENT.path, absoluteTitle: true });

export default function BankStatementIncomePage() {
  return (
    <CalculatorPage content={CONTENT}>
      <BankStatementCalculator />
    </CalculatorPage>
  );
}
