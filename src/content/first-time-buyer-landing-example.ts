/**
 * The copyable first-time homebuyer landing page example shown inside the
 * "mortgage landing page examples" post, and the simulated Cerebro conversation under it.
 *
 * Everything here is sample text. The borrower is fictional, nothing is connected to the
 * intake API, and the template deliberately states no rate, payment, down payment amount
 * or approval promise, so pasting it does not trigger Regulation Z disclosures or
 * contradict Regulation N (see the post's "Rules to check first" section). Square brackets
 * mark what the loan officer and their compliance team must fill in.
 */

export interface TemplateBlock {
  id: string;
  /** Shown as the block's heading and used in the copy button's label. */
  label: string;
  /** One line under the heading saying where this text goes. */
  note: string;
  text: string;
}

export const FIRST_TIME_BUYER_TEMPLATE: readonly TemplateBlock[] = [
  {
    id: "headline",
    label: "Headline and subheadline",
    note: "The top of the page. One promise, in the visitor's words.",
    text: `Buying your first home in [City]? Start with a 15-minute conversation.

Tell me where you are today. I'll explain your options in plain English and what to do next. No cost and no obligation.`,
  },
  {
    id: "page-copy",
    label: "Page copy",
    note: "Under the form on a phone, beside it on a wide screen.",
    text: `What you'll get from the call
- A clear picture of what lenders look at: income, credit, savings and debts.
- The loan programs I offer that first-time buyers ask about most, and who each one is for.
- Whether down payment help may be available in [County], and where to check.
- A short list of documents to gather, so you are ready when you find a home.

Who you'll talk to
[Your name], loan officer at [Company]. NMLS #[your NMLS ID]. Licensed in [states].
[Company NMLS ID and the state license line your compliance team requires.]

What this is not
This is not a loan approval or a commitment to lend. Anything we discuss is general information until you apply and your details are verified.

[Equal Housing statement or logo your company uses.]`,
  },
  {
    id: "form-labels",
    label: "Form labels",
    note: "Six fields and one button. Add more only if the extra detail is worth losing some submissions.",
    text: `First name
Email
Phone (optional)
ZIP code where you want to buy
When do you hope to buy? (Within 3 months / 3 to 6 months / 6 to 12 months / Just exploring)
Have you talked to a lender yet? (Yes / No)

[Consent checkbox: the exact wording your compliance team approved for email, calls and texts.]

Button: Request my first-time buyer call
Under the button: [Link to your privacy policy.]`,
  },
  {
    id: "confirmation",
    label: "Confirmation message",
    note: "Shown right after the form is sent, and emailed.",
    text: `Thanks, [First name]. Your request is in.

What happens next: I'll email you within [a response time you will keep] during [your hours] to set up a 15-minute call.

Before we talk, it helps to gather your two most recent pay stubs, your last two years of W-2s or tax returns and two months of bank statements. Please don't email them. I'll give you a secure way to share them.

Questions before then? Call [phone] or reply to my email.

[Your name], NMLS #[your NMLS ID]`,
  },
  {
    id: "follow-up",
    label: "Follow-up emails",
    note: "Three short emails, then stop unless they reply. Send only to people who agreed to hear from you.",
    text: `Email 1, the same day
Subject: Your first-time buyer call, [First name]
Hi [First name], thanks for reaching out about buying in [City]. Here are two times for a 15-minute call: [time 1] or [time 2]. Reply with the one that works, or pick your own: [booking link]. There is nothing to prepare.

Email 2, two days later
Subject: A short checklist for first-time buyers in [City]
Hi [First name], while you think it over, here is what most first-time buyers gather first: recent pay stubs, two years of W-2s or tax returns, two months of bank statements and a photo ID. If any of that is complicated (self-employed, a new job, a gift from family), tell me and I'll explain what it changes. [booking link]

Email 3, five days later
Subject: Still thinking about buying? One easy next step
Hi [First name], no rush from me. If buying is more than six months away, the most useful thing now is knowing what to work on. A 15-minute call will tell you. If the timing is wrong, reply "later" and I'll check back when you say. [booking link]

Footer on every email
[Your name], [Company], NMLS #[your NMLS ID]. [Postal address.] [Unsubscribe link.] [Equal Housing statement.]`,
  },
];

/** The whole template as one block of text, for the "copy all" button. */
export const FIRST_TIME_BUYER_TEMPLATE_TEXT: string = FIRST_TIME_BUYER_TEMPLATE.map(
  (block) => `${block.label.toUpperCase()}\n\n${block.text}`,
).join("\n\n----------\n\n");

export const SIMULATED_CEREBRO_CONVERSATION: readonly { from: "borrower" | "cerebro"; text: string }[] = [
  { from: "borrower", text: "Hi, I'm thinking about buying my first home in Visalia. Where do I start?" },
  {
    from: "cerebro",
    text: "Congratulations on getting started. I'm Cerebro, the AI assistant for Jordan Ellis, your local loan officer. I can share general information and set up a call. I can't approve a loan or quote a rate. Are you hoping to buy in the next few months, or still exploring?",
  },
  { from: "borrower", text: "Probably in the next 3 to 6 months. I rent right now." },
  {
    from: "cerebro",
    text: "That gives you time to prepare. Have you talked to a lender yet?",
  },
  { from: "borrower", text: "Not yet. I'm not sure how much I need to save." },
  {
    from: "cerebro",
    text: "That depends on the loan program and your situation, so it's a question for Jordan, who can go through the options with you. Would you like a 15-minute call? Tuesday at 10:00 AM or Wednesday at 2:00 PM are open.",
  },
  { from: "borrower", text: "Tuesday at 10 works." },
  { from: "cerebro", text: "You're booked for Tuesday at 10:00 AM. What's the best email for your confirmation?" },
  { from: "borrower", text: "maya@example.com" },
  {
    from: "cerebro",
    text: "Thanks, Maya. Your confirmation is on its way by email. For the call it helps to have recent pay stubs and bank statements nearby, but there is nothing you need to send first.",
  },
];

/** What the loan officer would see after the conversation above. Fictional. */
export const SIMULATED_HANDOFF: readonly { label: string; value: string }[] = [
  { label: "Borrower", value: "Maya R. (fictional), maya@example.com" },
  { label: "Goal", value: "First home, Visalia, CA" },
  { label: "Timeline", value: "3 to 6 months" },
  { label: "Today", value: "Renting, has not talked to a lender" },
  { label: "Her question", value: "How much does she need to save?" },
  { label: "Next step", value: "Call booked Tuesday, 10:00 AM" },
  { label: "Consent", value: "Email, recorded with the time and the wording shown" },
  { label: "Not discussed", value: "Rates, payments, approval. Those are yours to cover on the call." },
];
