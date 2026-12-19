/**
 * Real customer testimonials for the homepage and pricing page.
 *
 * This list is EMPTY on purpose and the sections stay hidden until it has real entries. Never
 * invent, paraphrase or "improve" a testimonial. An entry belongs here only when:
 *  - the person said it (quote is their words, lightly trimmed for length at most),
 *  - they gave written permission to publish it with their name (record the date in permissionOn),
 *  - it makes no promise or implied typical result: no earnings, loan counts, approvals or rates
 *    (advertising rules; the section also says individual results vary).
 * A new or reworded testimonial needs the owner's approval in the pull request.
 */
export interface Testimonial {
  /** Their words, exactly. */
  quote: string;
  name: string;
  /** For example "Loan officer". Never a credential the person does not hold. */
  role: string;
  /** Their market, for example "Fresno, CA". Optional. */
  market?: string;
  /** NMLS ID, shown only if they agreed to it. Optional. */
  nmlsId?: string;
  /** Date written permission was received (YYYY-MM-DD). An entry without it is never shown. */
  permissionOn: string;
}

export const TESTIMONIALS: readonly Testimonial[] = [];

/** The entries that may be shown: a quote, a name, a role and a recorded permission date. */
export function visibleTestimonials(list: readonly Testimonial[] = TESTIMONIALS): Testimonial[] {
  return list.filter(
    (item) =>
      item.quote.trim().length > 0 &&
      item.name.trim().length > 0 &&
      item.role.trim().length > 0 &&
      /^\d{4}-\d{2}-\d{2}$/.test(item.permissionOn),
  );
}
