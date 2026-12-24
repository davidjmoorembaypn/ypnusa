import { isoWeek } from "@/lib/iso-week";

/**
 * Cerebro's weekly marketing copy: one borrower topic a week, written three ways (a Google
 * Business Profile post, a social post, and an email to people who went quiet), so a loan officer
 * only has to paste it. Thirteen topics, a full quarter before one repeats.
 *
 * Fixed wording, no AI model, so every word can be read here. No rate, payment, dollar or
 * percentage figure, no promise and no urgency; src/lib/weekly-copy.test.ts runs every piece
 * through the advertising checks. The officer's own disclosure lines are added where it is used.
 */
export interface WeeklyCopy {
  id: string;
  /** Short name for the officer, e.g. "Getting pre-approved first". */
  topic: string;
  google: string;
  social: string;
  email: { subject: string; body: string };
}

export const WEEKLY_COPY: readonly WeeklyCopy[] = [
  {
    id: "pre-approval",
    topic: "Getting pre-approved first",
    google:
      "House hunting this season? Talk to a loan officer before you tour. A pre-approval shows you the price range that fits your budget, tells sellers you're serious, and catches paperwork problems while there's still time to fix them. Call or message me and we'll go over what you'd need to get started.",
    social:
      "The best time to talk to a loan officer is before you fall in love with a house.\n\nA pre-approval tells you what fits your budget, and it shows sellers you're ready. Not sure what you'd need? Send me a message and I'll walk you through the list.",
    email: {
      subject: "Still thinking about buying?",
      body: "Hi there,\n\nA while back you asked about buying a home, so I wanted to check in.\n\nIf it's still on your mind, the most useful first step is a pre-approval. It shows you a price range that fits your budget, and it turns up any paperwork questions early.\n\nWant to pick it back up? Just reply and we'll find a time to talk. And if your plans changed, that's fine too.",
    },
  },
  {
    id: "documents",
    topic: "Which papers to gather",
    google:
      "Getting ready to apply for a home loan? Start a folder now: recent pay stubs, your last two years of W-2s or tax returns, recent bank statements, and a photo ID. Having them together makes the application far less stressful. Questions about what your situation needs? Send me a message.",
    social:
      "Thinking about a home loan this year? Start a folder today:\n\n• Recent pay stubs\n• Two years of W-2s or tax returns\n• Recent bank statements\n• Photo ID\n\nThat's most of what you'll be asked for first. Message me if your income is anything but simple. That's normal, and there's usually a list for it.",
    email: {
      subject: "A short list to make this easier",
      body: "Hi there,\n\nWhen people put off a home loan, it's often the paperwork. So here's the short version of what to gather: recent pay stubs, two years of W-2s or tax returns, recent bank statements, and a photo ID.\n\nIf you're self-employed or have more than one income, your list will look a little different, and I'm glad to go over it with you.\n\nReply any time and we'll take it one step at a time.",
    },
  },
  {
    id: "questions-to-ask",
    topic: "Questions to ask any lender",
    google:
      "Comparing loan officers? Ask each one the same questions: Which loan types fit my situation, and why? What fees should I plan for? How will you keep me posted? How do I reach you after hours? Clear answers tell you a lot. Ask me those same questions any time.",
    social:
      "Four questions worth asking any loan officer, me included:\n\n1. Which loan types fit me, and why?\n2. What fees should I plan for?\n3. How will you keep me updated?\n4. Who do I call when something comes up?\n\nWhat else would you ask?",
    email: {
      subject: "Questions worth asking any loan officer",
      body: "Hi there,\n\nIf you're still comparing loan officers, here are four questions I'd ask each of them: Which loan types fit my situation, and why? What fees should I plan for? How will you keep me updated? Who do I call when something comes up?\n\nAsk me the same ones. Reply here and I'll answer them for your situation.",
    },
  },
  {
    id: "refinance-check",
    topic: "When a refinance is worth a look",
    google:
      "Wondering whether to refinance? Start with your reason: a different monthly budget, a shorter loan, or changing the type of loan you have. Then compare the closing costs with how long you plan to stay in the home. Sometimes the answer is to leave your loan alone. Message me and we'll look at it together.",
    social:
      "Should you refinance? It depends on two things: why you want to, and how long you'll stay.\n\nSometimes the right answer is \"leave it alone\", and I'll tell you when it is. Message me if you'd like a second look at your loan.",
    email: {
      subject: "Is your home loan still the right fit?",
      body: "Hi there,\n\nPlans change, and a home loan that suited you a few years ago may or may not suit you now.\n\nIf you'd like a second look, reply with what you'd want to be different: the monthly budget, the length of the loan, or the type of loan. I'll go over the options and the costs, and if leaving it alone makes the most sense, I'll say so.",
    },
  },
  {
    id: "first-steps",
    topic: "First-time buyer steps",
    google:
      "Buying your first home? The order matters: look at your budget, check your credit reports, talk with a loan officer, then start touring homes. Taking it in that order saves surprises later. If you're at step one, that's a great time to reach out. I'm happy to explain each step in plain English.",
    social:
      "First home? Here's the order that saves the most headaches:\n\n1. Look at your monthly budget\n2. Check your credit reports\n3. Talk to a loan officer\n4. Then start touring homes\n\nWhich step are you on?",
    email: {
      subject: "Where to start with a first home",
      body: "Hi there,\n\nIf buying a first home feels like a lot, it helps to take it in order: look at your budget, check your credit reports, talk with a loan officer, then start touring.\n\nTell me which step you're on and I'll tell you what comes next. No question is too basic.",
    },
  },
  {
    id: "credit-check",
    topic: "Checking your credit reports",
    google:
      "Before you apply for a home loan, read your credit reports. You can get them free at AnnualCreditReport.com. Look for accounts you don't recognize and balances that look wrong, and dispute mistakes early, because corrections take time. Have a question about what you find? Send me a message.",
    social:
      "A free five-minute job that can help your home loan later: read your credit reports at AnnualCreditReport.com.\n\nLook for accounts that aren't yours and balances that look wrong. If something's off, dispute it early. Fixes take time.",
    email: {
      subject: "One free thing to check before you apply",
      body: "Hi there,\n\nIf a home loan is still in your plans, here's one free thing to do now: read your credit reports at AnnualCreditReport.com. Look for accounts you don't recognize or balances that look wrong. Fixing a mistake takes time, so it's better to find it early.\n\nIf anything in there raises a question about a home loan, reply and we'll talk it through.",
    },
  },
  {
    id: "loan-types",
    topic: "FHA, VA, USDA and conventional loans",
    google:
      "FHA, VA, USDA, conventional: what's the difference? FHA loans are insured by the federal government. VA loans are for eligible veterans, service members and some surviving spouses. USDA loans are for eligible rural areas. Conventional loans aren't government-backed. Which could fit you depends on your situation. Let's talk it over.",
    social:
      "Home loan alphabet soup, in plain English:\n\nFHA: insured by the government\nVA: for eligible veterans, service members and some surviving spouses\nUSDA: for eligible rural areas\nConventional: not government-backed\n\nMore than one may be open to you. Message me and we'll sort out which.",
    email: {
      subject: "Which type of home loan fits you?",
      body: "Hi there,\n\nPeople often assume there's one kind of home loan. There are several: FHA, VA for eligible veterans and service members, USDA for eligible rural areas, and conventional.\n\nEach has its own rules, and you may have more than one choice. Reply with a little about your plans and I'll explain the ones worth comparing.",
    },
  },
  {
    id: "self-employed",
    topic: "Home loans when you're self-employed",
    google:
      "Self-employed and thinking about a home? Lenders usually look at your tax returns and how steady your income has been, so keep business and personal accounts separate and your books up to date. There are different ways to document income. Send me a message and we'll go over what yours would look like.",
    social:
      "Work for yourself? You can still look into a home loan. The paperwork is just different.\n\nTwo habits that help: keep business and personal accounts separate, and keep your books current. Questions about your situation? Message me.",
    email: {
      subject: "Buying a home when you work for yourself",
      body: "Hi there,\n\nIf you work for yourself, a home loan mostly comes down to showing your income clearly. Tax returns are the usual starting point, and there can be other ways to document it.\n\nIf you'd like to know what your file would need, reply with a sentence about your business and I'll put together a list for you.",
    },
  },
  {
    id: "contract-dont",
    topic: "What to avoid before closing",
    google:
      "Under contract on a home? Until you close, try not to open new credit cards, finance a car or furniture, change jobs without telling your loan officer, or move large sums between accounts. Any of these can mean extra questions on your loan. When in doubt, ask first. A quick message saves a lot of stress.",
    social:
      "In contract on a home? Hold off on these until after closing:\n\n• New credit cards\n• Financing a car or furniture\n• Big transfers between accounts\n• Changing jobs without a heads-up\n\nThe new couch can wait a few weeks.",
    email: {
      subject: "Before you close: a few things to hold off on",
      body: "Hi there,\n\nIf you're buying soon, one tip that saves a lot of stress: between contract and closing, hold off on new credit cards, financing a car or furniture, and moving large sums between accounts.\n\nIf something can't wait, ask your loan officer first. And if you haven't picked one yet, reply and let's talk.",
    },
  },
  {
    id: "closing-costs",
    topic: "Closing costs, explained",
    google:
      "Closing costs catch many buyers off guard. They can include lender fees, the appraisal, title services, prepaid taxes and insurance. After you apply, your lender must send you a Loan Estimate that lists them, so you can compare offers side by side. Not sure how to read one? Bring it to me and I'll walk you through it.",
    social:
      "Closing costs in one breath: lender fees, appraisal, title services, prepaid taxes and insurance.\n\nYour Loan Estimate lists them all, and it's the same form from every lender. That makes it easy to compare. Got one you can't make sense of? I'll go through it with you.",
    email: {
      subject: "The form that makes comparing loans easier",
      body: "Hi there,\n\nIf you're comparing home loans, ask each lender for a Loan Estimate. It's a standard form, so you can lay two side by side and see the fees line by line.\n\nIf you have one you'd like explained, reply and we'll go through it together.",
    },
  },
  {
    id: "assistance",
    topic: "Down payment help programs",
    google:
      "Saving for a down payment? Look into assistance before you rule out buying. Many states, counties and cities run programs for people who meet their rules, and your state housing finance agency is a good place to start. I can explain how these programs can work alongside a home loan. Send me a message.",
    social:
      "Think the down payment rules you out? Check for help first.\n\nMany states and cities have programs for buyers who meet their rules. Your state housing finance agency keeps a list. Message me if you'd like to know how they work with a home loan.",
    email: {
      subject: "Did you check for down payment help?",
      body: "Hi there,\n\nIf saving for a down payment is what's holding you back, it's worth checking for assistance programs. Many states, counties and cities have them for buyers who meet their rules, and your state housing finance agency is a good first stop.\n\nReply if you'd like to talk about how those programs can work with a home loan.",
    },
  },
  {
    id: "appraisal-inspection",
    topic: "Appraisal or inspection?",
    google:
      "Appraisal or inspection: do you need both? They do different jobs. An appraisal gives your lender an opinion of the home's value. An inspection tells you about the home's condition, and it's for you. Even when an inspection is optional, it's worth serious thought. Questions about the steps to closing? Ask me.",
    social:
      "They sound alike, but they aren't:\n\nAppraisal: an opinion of what the home is worth, for the lender\nInspection: a look at the home's condition, for you\n\nOne protects the loan. The other protects your peace of mind.",
    email: {
      subject: "Appraisal or inspection: what's the difference?",
      body: "Hi there,\n\nHere's a question I hear a lot: isn't the appraisal the same as an inspection? It isn't. The appraisal is an opinion of the home's value, for the lender. The inspection looks at the home's condition, for you.\n\nIf you're planning to buy and want to know what happens between offer and closing, reply and I'll lay out the steps.",
    },
  },
  {
    id: "budget",
    topic: "Setting a comfortable budget",
    google:
      "What a lender may allow and what feels comfortable aren't always the same. Before you shop for a home, write down your monthly costs, then add property taxes, homeowners insurance and upkeep. Pick the number you can live with. I'm happy to help you think it through before you start touring homes.",
    social:
      "Your home budget is more than the loan. Add property taxes, insurance, maybe HOA dues, and something for repairs.\n\nThen pick the number that still leaves room for your life. That's the one to shop with.",
    email: {
      subject: "Picking a home budget you can live with",
      body: "Hi there,\n\nBefore looking at homes, it helps to settle on a budget that's comfortable, not just possible. Count property taxes, insurance and upkeep along with the loan, and leave room for everything else in your life.\n\nIf you'd like to work through it together, reply and we'll set up a quick call.",
    },
  },
];

function hash(text: string): number {
  let value = 0;
  for (const char of text) value = (value * 31 + char.charCodeAt(0)) >>> 0;
  return value;
}

/** Whole weeks since Monday, 1970-01-05, so the topic moves on by exactly one every week, new year included. */
function weekNumber(date: Date): number {
  return Math.floor((Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) - Date.UTC(1970, 0, 5)) / (7 * 24 * 60 * 60 * 1000));
}

/** This week's copy for one officer. Officers start at different topics, so neighbours don't post the same words. */
export function weeklyCopyFor(officerId: string, date: Date = new Date()): WeeklyCopy & { week: string } {
  const index = (weekNumber(date) + hash(officerId)) % WEEKLY_COPY.length;
  return { ...WEEKLY_COPY[index], week: isoWeek(date) };
}
