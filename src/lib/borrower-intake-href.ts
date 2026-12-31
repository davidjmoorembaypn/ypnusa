/** The intake URL for a ZIP code: tagged with the page as lead source, so the lead routes to the ZIP code's loan officer. */
export function borrowerIntakeHref(zip: string, program?: string): string {
  const params = new URLSearchParams({ funnelSource: `zip-${zip}`, zip });
  if (program) params.set("program", program);
  return `/embed/intake?${params.toString()}`;
}
