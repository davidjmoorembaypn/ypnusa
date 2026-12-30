const STEPS: ReadonlyArray<{ title: string; body: string }> = [
  {
    title: "Check your ZIP code",
    body: "Each ZIP code goes to one YPN USA loan officer, and it becomes yours when your first payment on a paid plan confirms. Checking is free.",
  },
  {
    title: "Capture purchase & refinance leads",
    body: "Cerebro answers and qualifies borrowers on your pages 24/7, next to payment and buying-power calculators that carry your name and NMLS #.",
  },
  {
    title: "Convert borrowers faster",
    body: "Cerebro follows up by email with borrowers who agreed to be contacted, after its compliance checks, and drafts texts for you, so no inquiry goes cold while you're at a signing.",
  },
];

/** Three-step summary on the homepage, set as large numbered steps with no boxes. Written for licensed mortgage loan officers only. */
export function HowItWorks() {
  return (
    <section id="how-it-works" aria-labelledby="how-it-works-heading" className="bg-slate-50 py-20 text-slate-900 md:py-28">
      <div className="mx-auto w-full max-w-6xl px-5 sm:px-6">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-violet-800">How it works</p>
          <h2 id="how-it-works-heading" className="mt-3 text-balance text-4xl font-semibold tracking-tight text-slate-900 sm:text-5xl lg:text-6xl lg:leading-[1.05]">
            Lock a ZIP code. Capture leads. Convert faster.
          </h2>
        </div>
        <ol className="mt-14 grid gap-10 md:mt-20 md:grid-cols-3 md:gap-12">
          {STEPS.map((step, i) => (
            <li key={step.title} className="text-center md:text-left">
              <span className="block text-5xl font-semibold tracking-tight text-violet-700" aria-hidden>
                {i + 1}
              </span>
              <h3 className="mt-3 text-xl font-semibold text-slate-900">
                <span className="sr-only">Step {i + 1}: </span>
                {step.title}
              </h3>
              <p className="mx-auto mt-2 max-w-sm text-base leading-7 text-slate-600 md:mx-0">{step.body}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
