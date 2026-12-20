/** Arithmetic behind the heir buyout vs. sell estimator. Equal shares; no rates, payments or approvals. */
export interface HeirBuyoutInput {
  value: number;
  mortgage: number;
  heirs: number;
  /** Selling costs as a percent of the sale price, the visitor's own estimate. */
  sellingCostPercent: number;
}

export interface HeirBuyoutResult {
  equity: number;
  /** One heir's equal share of the equity. */
  share: number;
  /** What the heir who keeps the home pays all the others together. */
  owedToOthers: number;
  /** Old mortgage plus the buyout, before loan costs. */
  newLoan: number;
  /** New loan as a whole percent of the home's value. */
  loanToValue: number;
  /** Each heir's share if the home is sold instead. */
  saleShare: number;
}

/** Null when the numbers can't describe a buyout: no value, fewer than two heirs, or no equity to share. */
export function heirBuyout({ value, mortgage, heirs, sellingCostPercent }: HeirBuyoutInput): HeirBuyoutResult | null {
  if (![value, mortgage, heirs, sellingCostPercent].every(Number.isFinite)) return null;
  if (value <= 0 || mortgage < 0 || !Number.isInteger(heirs) || heirs < 2 || heirs > 20 || sellingCostPercent < 0 || sellingCostPercent > 20) return null;
  const equity = value - mortgage;
  if (equity <= 0) return null;
  const share = equity / heirs;
  const owedToOthers = equity - share;
  const newLoan = mortgage + owedToOthers;
  return {
    equity,
    share,
    owedToOthers,
    newLoan,
    loanToValue: Math.round((newLoan / value) * 100),
    saleShare: Math.max(0, equity - (value * sellingCostPercent) / 100) / heirs,
  };
}
