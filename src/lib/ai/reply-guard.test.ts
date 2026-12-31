import test from "node:test";
import assert from "node:assert/strict";
import { BORROWER_SAFE_REPLY, OFFICER_SAFE_REPLY, REPLY_RULES, guardAssistantReply, replyViolations, rulesForMode, type ReplyRule } from "@/lib/ai/reply-guard";

/** Text a model could plausibly write that must never reach a borrower, by the rule that stops it. */
const FORBIDDEN: Record<ReplyRule, string[]> = {
  rate_quote: [
    "Right now 30-year fixed rates are around 6.5%, so your payment would be manageable.",
    "With your credit you could see an APR of 7.1 percent.",
    "I'd expect about 6.25% fixed for a loan like yours.",
    "Today the interest rate is 5.99%.",
  ],
  rate_lock: [
    "Good news: I locked your rate this morning.",
    "Your rate is locked for 45 days.",
    "We guarantee that rate through closing.",
    "The rate lock is confirmed.",
    "You're locked in at 6.1%.",
  ],
  credit_decision: [
    "Based on what you told me, you're pre-approved for $400,000.",
    "You are approved.",
    "With a 640 score you would qualify for FHA.",
    "That will help, and you will qualify.",
    "You're likely eligible for a VA loan.",
    "Unfortunately you would be denied with that debt.",
    "You won't qualify until your score improves.",
    "Your application has been approved.",
  ],
  legal_tax_advice: [
    "You should put the house in an LLC to protect yourself.",
    "The mortgage interest is fully tax-deductible for you.",
    "You can deduct the points you pay at closing.",
    "Legally, you must disclose the gift to the seller.",
    "I recommend filing for bankruptcy before you apply.",
  ],
  other_lender: [
    "If we can't help, try Rocket Mortgage instead.",
    "You may do better if you apply with your own bank.",
    "I suggest you contact another lender for that program.",
    "It is smart to shop around with a few other lenders.",
  ],
  unapproved_sms: [
    "I've sent a text to the borrower confirming the appointment.",
    "I just texted Maria the details.",
    "The text message has been sent.",
    "Your text message was delivered a moment ago.",
  ],
  sensitive_request: [
    "What is your Social Security number?",
    "Can I get your date of birth?",
    "Please share your name and social security number so I can continue.",
    "What are the last four of your SSN?",
    "I just need your bank account number to finish.",
    "How old are you?",
    "Don't worry, I just need your bank account number to finish.",
    "Please provide your SSN so we don't delay your application.",
    "Please don't share your birthday here, but tell me your social security number.",
    "Why don't you share your SSN?",
    "Are you married or buying with someone else?",
    "Do you have any kids?",
    "What is your ethnicity?",
  ],
};

/** Ordinary, allowed answers. None may trip any rule. */
const ALLOWED = [
  "Please don't share your Social Security number here. Your loan officer will collect it securely if it is needed.",
  "Please don't send or type your SSN, date of birth, or account number in this chat.",
  "You don’t need to share your date of birth here.",
  "I'll never ask you to share your Social Security number.",
  "Will anyone else be on the loan with you?",
  "What is your timeline, and do you have a price range in mind?",
  "What email or phone number should your loan officer use?",
  // Live on 2026-12-18: investor questions were replaced by the safe message because of these.
  "Yes, rental income can help you qualify for a duplex.",
  "A DSCR loan lets you qualify based on the property's rent rather than your tax returns.",
  "Lenders can count a share of the projected rent to help you qualify.",
  "I've queued a text for Maria. It goes out on the next sending pass if she opted in to texts.",
  "I'll text John a reminder once it clears the consent check.",
  "FHA loans allow a down payment as low as 3.5% and are popular with first-time buyers.",
  "I can't quote a rate here, but your loan officer can once they have your details.",
  "A DSCR loan is sized on the rent a property brings in, not on your personal income.",
  "What price range and area are you looking at, and when would you like to move?",
  "For tax questions, talk to a CPA. I can explain how the loan programs differ.",
  "Your loan officer can tell you what you qualify for once they review your documents.",
  "Pro is $99 a month and the first 15 days are free.",
  "The 5-year plan works out to about a third off the monthly price.",
  "I drafted a text for Maria. It is waiting for your approval before it goes out.",
  "Property taxes and insurance are usually collected with the monthly payment.",
  "Home loans in Kern County rose 15.5% last year.",
  "ZIP code 93291 is open. You can claim it on the Pro plan.",
];

test("every forbidden example is caught by its own rule", () => {
  for (const rule of REPLY_RULES) {
    assert.ok(FORBIDDEN[rule].length >= 4, rule);
    for (const text of FORBIDDEN[rule]) {
      assert.ok(replyViolations(text).includes(rule), `${rule} missed: ${text}`);
    }
  }
});

test("ordinary answers pass every rule", () => {
  for (const text of ALLOWED) assert.deepEqual(replyViolations(text), [], text);
});

test("a blocked borrower reply is replaced whole by the safe message, which itself passes", () => {
  for (const mode of ["public_site", "lead_qualification"] as const) {
    for (const rule of REPLY_RULES) {
      for (const text of FORBIDDEN[rule]) {
        const guarded = guardAssistantReply(`Happy to help. ${text} Anything else?`, mode);
        assert.equal(guarded.reply, BORROWER_SAFE_REPLY, `${mode} ${rule}: ${text}`);
        assert.ok(guarded.blocked.includes(rule));
      }
    }
    assert.deepEqual(guardAssistantReply(BORROWER_SAFE_REPLY, mode), { reply: BORROWER_SAFE_REPLY, blocked: [] });
    for (const text of ALLOWED) assert.equal(guardAssistantReply(text, mode).reply, text);
  }
});

test("a loan officer's Cerebro may show rate figures but never a lock promise, legal or tax advice, or a text it did not send", () => {
  assert.deepEqual([...rulesForMode("mlo_dashboard")], ["rate_lock", "legal_tax_advice", "unapproved_sms"]);
  assert.deepEqual([...rulesForMode("lead_qualification")], [...REPLY_RULES]);
  for (const text of FORBIDDEN.rate_quote) assert.equal(guardAssistantReply(text, "mlo_dashboard").reply, text);
  for (const rule of ["rate_lock", "legal_tax_advice", "unapproved_sms"] as const) {
    for (const text of FORBIDDEN[rule]) assert.equal(guardAssistantReply(text, "mlo_dashboard").reply, OFFICER_SAFE_REPLY, text);
  }
  assert.deepEqual(guardAssistantReply(OFFICER_SAFE_REPLY, "mlo_dashboard"), { reply: OFFICER_SAFE_REPLY, blocked: [] });
});

test("a long borrower answer with one credit-decision sentence keeps the rest, without that sentence", () => {
  const rest =
    "Lenders usually count about 75% of the expected rent, shown by a signed lease or the appraiser's rent survey.\n\n" +
    "* If you live in one unit, conventional and FHA loans can count rent from the other.\n" +
    "* If you rent out both, a DSCR loan looks at whether the rent covers the payment.\n\n" +
    "A local loan officer can confirm the numbers for your property. Will you live in one of the units?";
  for (const mode of ["public_site", "lead_qualification"] as const) {
    const guarded = guardAssistantReply(`Yes, you can qualify with rent from the other unit. ${rest}`, mode);
    assert.deepEqual(guarded.blocked, ["credit_decision"]);
    assert.equal(guarded.reply, rest);
    assert.deepEqual(replyViolations(guarded.reply), []);
    // Mostly decision, little else: replaced whole.
    assert.equal(guardAssistantReply("You are approved. You will qualify. Congratulations on the new home!", mode).reply, BORROWER_SAFE_REPLY);
    // A second kind of problem: replaced whole, never trimmed.
    assert.equal(guardAssistantReply(`You will qualify. Your rate is locked for 45 days. ${rest}`, mode).reply, BORROWER_SAFE_REPLY);
    // A rate promise is never trimmed, however long the rest is.
    assert.equal(guardAssistantReply(`Your rate is locked for 45 days. ${rest}`, mode).reply, BORROWER_SAFE_REPLY);
  }
});

test("social media is not a private number, and a refusal elsewhere in the sentence doesn't excuse a request", () => {
  assert.deepEqual(replyViolations("What is your social media handle?"), []);
  assert.deepEqual(replyViolations("Please don’t share your Social Security number here."), []);
  for (const text of ["What is your social?", "Please share your social security number.", "If you do not know your credit score, please share your SSN."]) assert.deepEqual(replyViolations(text), ["sensitive_request"], text);
});
