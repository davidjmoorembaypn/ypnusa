/** What the borrower was looking at when they pressed the button, added to the lead's source for the loan officer. */
export type IntakeTopic = "dpa";

/** The intake URL for a ZIP code: tagged with the page as lead source, so the lead routes to the ZIP code's loan officer. */
export function borrowerIntakeHref(zip: string, program?: string, topic?: IntakeTopic): string {
  const params = new URLSearchParams({ funnelSource: `zip-${zip}${topic ? `-${topic}` : ""}`, zip });
  if (program) params.set("program", program);
  return `/embed/intake?${params.toString()}`;
}
