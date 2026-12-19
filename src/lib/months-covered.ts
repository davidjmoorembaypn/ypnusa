/** Whole months a commission pays for at a monthly price, rounded down so it never overstates. */
export function monthsCovered(commission: number, monthlyPrice: number): string {
  if (!(monthlyPrice > 0) || !(commission >= 0)) return "Enter an amount";
  const months = Math.floor(commission / monthlyPrice);
  if (months < 1) return "Less than 1 month";
  return `${months.toLocaleString("en-US")} month${months === 1 ? "" : "s"}`;
}
