import { CopyTemplateButton } from "@/components/blog/copy-template-button";
import { ZipQuickCheck } from "@/components/zip-quick-check";
import {
  FIRST_TIME_BUYER_TEMPLATE,
  FIRST_TIME_BUYER_TEMPLATE_TEXT,
  SIMULATED_CEREBRO_CONVERSATION,
  SIMULATED_HANDOFF,
} from "@/content/first-time-buyer-landing-example";

const FIELD = "rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-500";

/**
 * A worked first-time homebuyer landing page inside the landing-page-examples post: a phone
 * preview, the text in copyable blocks, a simulated Cerebro conversation with the handoff a
 * loan officer would see, and the ZIP code check.
 *
 * The preview is not a form. It has no inputs, no action and no tracking, so nothing a
 * reader does here can create a lead.
 */
export function FirstTimeBuyerLandingExample() {
  return (
    <section aria-labelledby="first-time-homebuyer-example" className="not-prose my-12 space-y-10 text-slate-800">
      <div>
        <h2
          id="first-time-homebuyer-example"
          className="scroll-mt-24 text-2xl font-semibold tracking-tight text-slate-900"
        >
          Example you can copy: a first-time homebuyer landing page
        </h2>
        <p className="mt-4 text-[15px] leading-7 text-slate-700">
          Here is page type 3 written out in full: the headline, the page copy, the form labels, the confirmation
          message and three follow-up emails. Copy it, replace everything in [square brackets], and have your
          compliance team approve it before it goes live. It states no rate, payment or approval promise on purpose.
        </p>
        <div className="mt-5">
          <CopyTemplateButton text={FIRST_TIME_BUYER_TEMPLATE_TEXT} label="Copy the whole template" block="all" variant="primary" />
        </div>
      </div>

      <figure className="mx-auto w-full max-w-sm">
        <div
          role="img"
          aria-label="Preview of the first-time homebuyer landing page on a phone: headline, a short form with six fields, one button and the loan officer's licensing line."
          className="rounded-[2rem] border border-slate-300 bg-slate-50 p-4 shadow-sm"
        >
          <p className="text-xl font-semibold leading-snug text-slate-900">
            Buying your first home in [City]? Start with a 15-minute conversation.
          </p>
          <p className="mt-2 text-sm leading-6 text-slate-700">
            Tell me where you are today. I&apos;ll explain your options in plain English and what to do next.
          </p>
          <div className="mt-4 space-y-2">
            <div className={FIELD}>First name</div>
            <div className={FIELD}>Email</div>
            <div className={FIELD}>Phone (optional)</div>
            <div className={FIELD}>ZIP code where you want to buy</div>
            <div className={FIELD}>When do you hope to buy?</div>
            <div className={FIELD}>Have you talked to a lender yet?</div>
            <div className="rounded-full bg-violet-700 px-4 py-3 text-center text-sm font-semibold text-white">
              Request my first-time buyer call
            </div>
          </div>
          <p className="mt-3 text-xs leading-5 text-slate-600">
            [Your name], [Company]. NMLS #[your NMLS ID]. Licensed in [states]. Not a commitment to lend.
          </p>
        </div>
        <figcaption className="mt-2 text-center text-xs text-slate-500">
          Preview only. This is a picture of the layout, not a working form, and it sends nothing.
        </figcaption>
      </figure>

      <div className="space-y-6">
        {FIRST_TIME_BUYER_TEMPLATE.map((block) => (
          <div key={block.id} className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-lg font-semibold text-slate-900">{block.label}</h3>
                <p className="mt-1 text-sm text-slate-600">{block.note}</p>
              </div>
              <CopyTemplateButton text={block.text} label={`Copy ${block.label.toLowerCase()}`} block={block.id} />
            </div>
            <pre className="mt-4 whitespace-pre-wrap break-words rounded-xl bg-slate-50 p-4 font-sans text-sm leading-6 text-slate-800">
              {block.text}
            </pre>
          </div>
        ))}
      </div>

      <div>
        <h2
          id="simulated-cerebro-conversation"
          className="scroll-mt-24 text-2xl font-semibold tracking-tight text-slate-900"
        >
          What happens after the form: a simulated Cerebro conversation
        </h2>
        <p className="mt-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-950">
          Simulated example. The borrower and the loan officer are made up, and this box is not connected to any live
          intake.
        </p>
        <p className="mt-4 text-[15px] leading-7 text-slate-700">
          A form is one way in. A chat is another. This is how Cerebro, the AI assistant inside YPN USA, could handle
          the same first-time buyer on a loan officer&apos;s page at 9 PM, and what it would hand to the loan officer.
        </p>
        <div className="mt-5 space-y-2 rounded-2xl bg-slate-50 p-4">
          {SIMULATED_CEREBRO_CONVERSATION.map((line, index) => (
            <p
              key={index}
              className={`max-w-[88%] rounded-2xl px-4 py-2 text-sm leading-6 ${
                line.from === "borrower" ? "ml-auto bg-violet-700 text-white" : "bg-white text-slate-800 shadow-sm"
              }`}
            >
              <span className="sr-only">{line.from === "borrower" ? "Borrower: " : "Cerebro: "}</span>
              {line.text}
            </p>
          ))}
        </div>
        <div className="mt-4 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-950 sm:p-5">
          <h3 className="text-base font-semibold">The handoff the loan officer sees (simulated)</h3>
          <dl className="mt-3 grid gap-x-6 gap-y-2 sm:grid-cols-[9rem_1fr]">
            {SIMULATED_HANDOFF.map((row) => (
              <div key={row.label} className="contents">
                <dt className="font-semibold">{row.label}</dt>
                <dd className="mb-2 sm:mb-0">{row.value}</dd>
              </div>
            ))}
          </dl>
        </div>
        <p className="mt-3 text-xs leading-5 text-slate-500">
          Cerebro gives general information only. It never promises approval or quotes a rate, and it sends no text
          messages.
        </p>
      </div>

      <div className="rounded-2xl border border-violet-200 bg-violet-50 p-5 sm:p-6">
        <h2 id="check-your-zip" className="scroll-mt-24 text-xl font-semibold tracking-tight text-slate-900">
          Check your ZIP code
        </h2>
        <p className="mt-2 text-[15px] leading-7 text-slate-700">
          YPN USA gives one loan officer each ZIP code within YPN USA, with a local page like this one and Cerebro
          answering on it. See if yours is still open. Checking is free and takes a few seconds.
        </p>
        <div className="mt-4">
          <ZipQuickCheck source="blog_landing_page_example" />
        </div>
      </div>
    </section>
  );
}
