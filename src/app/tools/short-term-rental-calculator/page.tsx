import type { Metadata } from "next";
import { ShortTermRentalCalculator } from "@/components/niche-calculators/short-term-rental-calculator";
import { CalculatorPage } from "@/components/niche-calculators/calculator-page";
import { SHORT_TERM_RENTAL_CALC as CONTENT } from "@/content/niche-calculators";
import { marketingMetadata } from "@/lib/seo";

export const metadata: Metadata = marketingMetadata({ title: CONTENT.title, description: CONTENT.description, path: CONTENT.path, absoluteTitle: true });

export default function ShortTermRentalPage() {
  return (
    <CalculatorPage content={CONTENT}>
      <ShortTermRentalCalculator />
    </CalculatorPage>
  );
}
