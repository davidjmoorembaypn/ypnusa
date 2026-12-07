import type { WpImportedPage } from "@/content/wp-import";

export const LOAN_OFFICER_CRM_PATH = "/platform/loan-officer-crm";

const FAQ = [
  {
    q: "What can I track in YPN USA?",
    a: "The borrower tracker shows inquiries routed to you, available contact details, the current loan stage, your note, and the next follow-up date. You can filter by stage or see which follow-ups are due.",
  },
  {
    q: "Can I keep my existing mortgage CRM?",
    a: "Yes. Use YPN USA to bring in and follow up with new borrowers. Keep your existing CRM for your contact database, past-client campaigns, and any brokerage reporting you already rely on.",
  },
  {
    q: "Can I use YPN USA as my loan origination system?",
    a: "Keep your loan origination system as the system of record for applications, documents, underwriting, and disclosures. YPN USA tracks the borrower relationship and your next action.",
  },
  {
    q: "What can I try before paying?",
    a: "Start free to run the Cerebro growth diagnostic and preview borrower intake without a card. Live lead delivery begins on a paid subscription. Each paid plan includes one ZIP code that locks at the first payment.",
  },
];

export const LOAN_OFFICER_CRM_UPDATE = {
  title: "Mortgage CRM tools for loan officers",
  seoTitle: "Mortgage CRM Tools for Loan Officers | YPN USA",
  description: "Track borrower contacts, loan stages, and follow-up dates in YPN USA. See how Cerebro handles new inquiries and works alongside your existing mortgage CRM.",
  modified: "2026-12-04",
  html: `<p class="ypx-lead">When a borrower reaches you through YPN USA, see who contacted you, where the loan stands, and when you need to follow up. Cerebro handles the first conversation so you can start your next call with context.</p>

<h2>From a new inquiry to your next follow-up</h2>
<ol>
  <li><strong>Capture the inquiry.</strong> On your YPN USA borrower page, Cerebro asks what the borrower is trying to do, their timing, and how they prefer to be reached. Live inquiries routed to you appear in My Borrowers on paid plans.</li>
  <li><strong>Track the loan stage.</strong> Move the borrower through stages such as New lead, Contacted, Application, Processing, and Closed. Save a note so you can pick up the next conversation where you left off.</li>
  <li><strong>Set a follow-up date.</strong> See which borrowers are due or overdue. Cerebro’s welcome sequence stops automatically once a loan reaches Application.</li>
</ol>
<p>For example, a purchase inquiry arrives after hours. The next morning you can review the borrower’s timeline, call them, move them to Contacted, and set a reminder to check in after their weekend showings.</p>

<h2>How it fits your existing systems</h2>
<table>
  <thead><tr><th scope="col">Where to work</th><th scope="col">What to manage there</th></tr></thead>
  <tbody>
    <tr><th scope="row">YPN USA</th><td>New local inquiries, AI intake, notes, stages, and follow-up dates for borrowers routed to you.</td></tr>
    <tr><th scope="row">Your existing CRM</th><td>Your broader contact database, past-client campaigns, referral relationships, and brokerage reporting.</td></tr>
    <tr><th scope="row">Your loan origination system</th><td>The official loan file, disclosures, underwriting, and closing.</td></tr>
  </tbody>
</table>
<p>On paid plans, you can configure a webhook to send new leads to a CRM that accepts them directly or through a tool such as Zapier. Ask us about your setup before buying if synchronization is important to your workflow.</p>

<h2>Questions about the borrower tracker</h2>
${FAQ.map(({ q, a }) => `<details><summary>${q}</summary><p>${a}</p></details>`).join("\n")}`,
  faq: FAQ,
  related: [
    { href: "/cerebro", label: "Watch how Cerebro handles a borrower inquiry" },
    { href: "/best-crm-for-loan-officers", label: "Compare mortgage CRMs for loan officers" },
    { href: "/topics/ai-lead-automation", label: "Build an AI intake and follow-up workflow" },
  ],
} satisfies Partial<WpImportedPage>;
