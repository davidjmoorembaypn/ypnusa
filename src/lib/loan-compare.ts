/**
 * Side-by-side math for the calculator's "Compare 3 options" tab, and the link that carries a
 * comparison to a borrower.
 *
 * Every figure is an estimate from numbers the loan officer or visitor typed in. Nothing here is
 * a rate quote, an APR or a credit decision, and no rate comes from a lender or a rate feed: the
 * starting values are examples and every one of them can be edited on the page.
 */
import { DEFAULT_INSURANCE_RATE_PCT, DEFAULT_PMI_RATE_PCT, DEFAULT_TAX_RATE_PCT, PMI_DOWN_PAYMENT_THRESHOLD_PCT, monthlyPrincipalAndInterest } from "@/lib/home-calc";

export type CompareProgram = "fha" | "conv";

export const PROGRAM_LABEL: Record<CompareProgram, string> = { fha: "FHA", conv: "Conventional" };

/** FHA's upfront mortgage insurance premium as a share of the base loan. */
export const FHA_UPFRONT_MIP_PCT = 1.75;
/** Example annual FHA mortgage insurance as a share of the base loan. Editable on the page. */
export const DEFAULT_FHA_ANNUAL_MIP_PCT = 0.55;
/** Example closing costs as a share of the home price. Editable on the page. */
export const DEFAULT_CLOSING_COST_PCT = 2.5;

export interface CompareShared {
  homePrice: number;
  /** Annual property tax as a percentage of the home price. */
  taxRatePct: number;
  /** Annual homeowners insurance as a percentage of the home price. */
  insuranceRatePct: number;
  hoaMonthly: number;
  termYears: number;
  /** Closing costs as a percentage of the home price. */
  closingCostPct: number;
}

export interface CompareOption {
  program: CompareProgram;
  downPct: number;
  /** Example interest rate, typed by the user. */
  ratePct: number;
  /** Annual mortgage insurance as a percentage of the base loan. */
  miRatePct: number;
  /** FHA only: add the upfront premium to the loan (true) or pay it at closing (false). */
  financeUpfront: boolean;
}

export interface CompareState {
  shared: CompareShared;
  options: [CompareOption, CompareOption, CompareOption];
}

export interface CompareResult {
  downPayment: number;
  baseLoan: number;
  /** FHA upfront premium in dollars; 0 for a conventional loan. */
  upfrontMip: number;
  /** The loan the payment is figured on: the base loan, plus the upfront premium when financed. */
  financedLoan: number;
  principalAndInterest: number;
  propertyTax: number;
  insurance: number;
  hoa: number;
  mortgageInsurance: number;
  total: number;
  closingCosts: number;
  cashToClose: number;
}

export const DEFAULT_COMPARE: CompareState = {
  shared: {
    homePrice: 450_000,
    taxRatePct: DEFAULT_TAX_RATE_PCT,
    insuranceRatePct: DEFAULT_INSURANCE_RATE_PCT,
    hoaMonthly: 0,
    termYears: 30,
    closingCostPct: DEFAULT_CLOSING_COST_PCT,
  },
  options: [
    { program: "fha", downPct: 3.5, ratePct: 6.5, miRatePct: DEFAULT_FHA_ANNUAL_MIP_PCT, financeUpfront: true },
    { program: "conv", downPct: 5, ratePct: 6.5, miRatePct: DEFAULT_PMI_RATE_PCT, financeUpfront: false },
    { program: "conv", downPct: 20, ratePct: 6.5, miRatePct: DEFAULT_PMI_RATE_PCT, financeUpfront: false },
  ],
};

const clamp = (n: number, min: number, max: number) => (Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : min);

/**
 * One column. FHA charges mortgage insurance at any down payment, plus the upfront premium;
 * a conventional loan is charged mortgage insurance only below 20% down.
 */
export function compareOption(shared: CompareShared, option: CompareOption): CompareResult {
  const homePrice = clamp(shared.homePrice, 0, 100_000_000);
  const downPct = clamp(option.downPct, 0, 100);
  const downPayment = (homePrice * downPct) / 100;
  const baseLoan = homePrice - downPayment;
  const fha = option.program === "fha";
  const upfrontMip = fha ? (baseLoan * FHA_UPFRONT_MIP_PCT) / 100 : 0;
  const financedLoan = baseLoan + (fha && option.financeUpfront ? upfrontMip : 0);
  const principalAndInterest = monthlyPrincipalAndInterest(financedLoan, option.ratePct, shared.termYears);
  const propertyTax = (homePrice * clamp(shared.taxRatePct, 0, 100)) / 100 / 12;
  const insurance = (homePrice * clamp(shared.insuranceRatePct, 0, 100)) / 100 / 12;
  const hoa = clamp(shared.hoaMonthly, 0, 1_000_000);
  const chargesMi = fha || downPct < PMI_DOWN_PAYMENT_THRESHOLD_PCT;
  const mortgageInsurance = chargesMi ? (baseLoan * clamp(option.miRatePct, 0, 100)) / 100 / 12 : 0;
  const closingCosts = (homePrice * clamp(shared.closingCostPct, 0, 100)) / 100;
  return {
    downPayment,
    baseLoan,
    upfrontMip,
    financedLoan,
    principalAndInterest,
    propertyTax,
    insurance,
    hoa,
    mortgageInsurance,
    total: principalAndInterest + propertyTax + insurance + hoa + mortgageInsurance,
    closingCosts,
    cashToClose: downPayment + closingCosts + (fha && !option.financeUpfront ? upfrontMip : 0),
  };
}

export function compareAll(state: CompareState): [CompareResult, CompareResult, CompareResult] {
  return [compareOption(state.shared, state.options[0]), compareOption(state.shared, state.options[1]), compareOption(state.shared, state.options[2])];
}

/** "FHA, 3.5% down" */
export function optionTitle(option: CompareOption): string {
  return `${PROGRAM_LABEL[option.program]}, ${trimNumber(option.downPct)}% down`;
}

function trimNumber(n: number): string {
  return String(Math.round(n * 1000) / 1000);
}

const OPTION_KEYS = ["a", "b", "c"] as const;

/**
 * The comparison as link parameters, e.g.
 * mode=compare&price=450000&tax=1.1&ins=0.35&hoa=0&term=30&cc=2.5&a=fha:3.5:6.5:0.55:1&b=conv:5:6.5:0.55&c=conv:20:6.5:0.55
 * Each option is program:down%:rate%:insurance%, with a trailing :0 or :1 on FHA for "premium financed".
 */
export function compareToParams(state: CompareState): URLSearchParams {
  const params = new URLSearchParams();
  params.set("mode", "compare");
  params.set("price", trimNumber(state.shared.homePrice));
  params.set("tax", trimNumber(state.shared.taxRatePct));
  params.set("ins", trimNumber(state.shared.insuranceRatePct));
  params.set("hoa", trimNumber(state.shared.hoaMonthly));
  params.set("term", trimNumber(state.shared.termYears));
  params.set("cc", trimNumber(state.shared.closingCostPct));
  state.options.forEach((option, index) => {
    const parts = [option.program, trimNumber(option.downPct), trimNumber(option.ratePct), trimNumber(option.miRatePct)];
    if (option.program === "fha") parts.push(option.financeUpfront ? "1" : "0");
    params.set(OPTION_KEYS[index], parts.join(":"));
  });
  return params;
}

type RawParams = Record<string, string | string[] | undefined>;
const first = (value: string | string[] | undefined): string | undefined => (Array.isArray(value) ? value[0] : value);

/** A number from a link, kept only when it is a plain number inside the allowed range. */
function numberParam(raw: string | undefined, fallback: number, min: number, max: number): number {
  if (raw === undefined || !/^\d{1,9}(\.\d{1,4})?$/.test(raw)) return fallback;
  const n = Number(raw);
  return n >= min && n <= max ? n : fallback;
}

function optionParam(raw: string | undefined, fallback: CompareOption): CompareOption {
  if (!raw || raw.length > 40) return fallback;
  const [program, down, rate, mi, financed] = raw.split(":");
  if (program !== "fha" && program !== "conv") return fallback;
  return {
    program,
    downPct: numberParam(down, fallback.downPct, 0, 100),
    ratePct: numberParam(rate, fallback.ratePct, 0, 25),
    miRatePct: numberParam(mi, program === "fha" ? DEFAULT_FHA_ANNUAL_MIP_PCT : DEFAULT_PMI_RATE_PCT, 0, 5),
    financeUpfront: program === "fha" ? financed !== "0" : false,
  };
}

/**
 * Reads a comparison from link parameters. Returns null unless the link asks for compare mode.
 * The values are untrusted: anything that is not a plain number in range falls back to the
 * default, and nothing from the link is ever shown as text.
 */
export function compareFromParams(raw: RawParams): CompareState | null {
  if (first(raw.mode) !== "compare") return null;
  const d = DEFAULT_COMPARE;
  const term = numberParam(first(raw.term), d.shared.termYears, 1, 40);
  return {
    shared: {
      homePrice: numberParam(first(raw.price), d.shared.homePrice, 0, 100_000_000),
      taxRatePct: numberParam(first(raw.tax), d.shared.taxRatePct, 0, 10),
      insuranceRatePct: numberParam(first(raw.ins), d.shared.insuranceRatePct, 0, 10),
      hoaMonthly: numberParam(first(raw.hoa), d.shared.hoaMonthly, 0, 100_000),
      termYears: term === 15 ? 15 : 30,
      closingCostPct: numberParam(first(raw.cc), d.shared.closingCostPct, 0, 15),
    },
    options: [optionParam(first(raw.a), d.options[0]), optionParam(first(raw.b), d.options[1]), optionParam(first(raw.c), d.options[2])],
  };
}
