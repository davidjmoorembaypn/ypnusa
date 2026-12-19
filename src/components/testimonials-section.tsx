import { TESTIMONIALS, visibleTestimonials, type Testimonial } from "@/content/testimonials";

/**
 * What loan officers say about YPN USA, in their own words. Renders NOTHING while there are no
 * real, permitted testimonials (src/content/testimonials.ts), so the page never shows an empty
 * box or an invented quote. `testimonials` is for tests; pages use the default list.
 */
export function TestimonialsSection({
  testimonials = TESTIMONIALS,
  tone = "light",
}: {
  testimonials?: readonly Testimonial[];
  tone?: "light" | "dark";
}) {
  const items = visibleTestimonials(testimonials);
  if (items.length === 0) return null;
  const dark = tone === "dark";
  return (
    <section
      aria-labelledby="testimonials-heading"
      className={dark ? "border-y border-white/10 bg-[#0b0a20] py-14 text-white" : "border-y border-slate-200 bg-slate-50 py-14 text-slate-900"}
    >
      <div className="mx-auto w-full max-w-5xl px-4 sm:px-6">
        <h2 id="testimonials-heading" className="text-center text-2xl font-semibold tracking-tight">
          What loan officers say
        </h2>
        <ul className="mt-8 grid gap-5 md:grid-cols-2">
          {items.map((item) => (
            <li key={`${item.name}-${item.permissionOn}`} className={dark ? "rounded-2xl border border-white/10 bg-white/5 p-5" : "rounded-2xl border border-slate-200 bg-white p-5"}>
              <figure>
                <blockquote className={dark ? "text-base leading-7 text-white/90" : "text-base leading-7 text-slate-800"}>&ldquo;{item.quote}&rdquo;</blockquote>
                <figcaption className={dark ? "mt-3 text-sm text-white/70" : "mt-3 text-sm text-slate-600"}>
                  <span className="font-semibold">{item.name}</span>, {item.role}
                  {item.market ? `, ${item.market}` : ""}
                  {item.nmlsId ? ` · NMLS #${item.nmlsId}` : ""}
                </figcaption>
              </figure>
            </li>
          ))}
        </ul>
        <p className={dark ? "mt-6 text-center text-xs text-white/60" : "mt-6 text-center text-xs text-slate-600"}>
          Shared with permission. Individual experiences vary; none of these is a promise of leads, loans or results.
        </p>
      </div>
    </section>
  );
}
