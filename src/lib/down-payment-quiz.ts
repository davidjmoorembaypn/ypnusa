import type { HelpArea, HelpProgram } from "@/content/down-payment-help";

/**
 * Sorts down payment programs by three answers: household size, yearly income and whether the buyer
 * owned a home in the last three years. It compares published limits and nothing else. It is not an
 * eligibility decision, so nothing here (or on the page) may say a buyer qualifies or doesn't.
 *
 * It runs in the visitor's browser. The answers are never saved, sent, scored or used to route a lead.
 */
export interface QuizAnswers {
  householdSize: number;
  yearlyIncomeUsd: number;
  ownedHomeRecently: boolean;
}

export type HelpFit = "within_limit" | "check_limit" | "over_limit" | "first_time_only";

export interface HelpResult {
  program: HelpProgram;
  fit: HelpFit;
  /** The published limit the income was compared with, when there is one. */
  limitUsd: number | null;
}

export function householdLimit(area: Pick<HelpArea, "homeLowIncome">, householdSize: number): number {
  const people = Math.min(8, Math.max(1, Math.round(householdSize) || 1));
  return area.homeLowIncome[people - 1];
}

export function sortPrograms(area: HelpArea, answers: QuizAnswers): { ask: HelpResult[]; unlikely: HelpResult[] } {
  const results = area.programs.map((program): HelpResult => {
    const limitUsd = program.incomeTest === "calhfa" ? area.calhfaLimit : program.incomeTest === "home_low_income" ? householdLimit(area, answers.householdSize) : null;
    const fit: HelpFit =
      program.firstTimeOnly && answers.ownedHomeRecently ? "first_time_only" : limitUsd === null ? "check_limit" : answers.yearlyIncomeUsd <= limitUsd ? "within_limit" : "over_limit";
    return { program, fit, limitUsd };
  });
  const ask = results.filter((r) => r.fit === "within_limit" || r.fit === "check_limit");
  return { ask, unlikely: results.filter((r) => !ask.includes(r)) };
}
