---
description: Permanent compliance rules for Cerebro, its prompts and answer books, calculators and credit-prep or affiliate call-to-actions.
paths:
  - "src/lib/ai/prompts.ts"
  - "src/lib/ai/knowledge.ts"
  - "src/lib/ai/reply-guard.ts"
  - "src/lib/ai/chat-agent.ts"
  - "src/lib/cerebro/**"
  - "src/lib/cerebro-*.ts"
  - "src/lib/credit-prep*"
  - "src/components/credit-prep-box.tsx"
  - "src/components/program-page.tsx"
  - "src/components/homepage/*calculator*"
  - "src/app/embed/calculator/**"
  - "src/app/mortgage-loans/**"
  - "src/content/mortgage-programs.ts"
  - "**/*cerebro*"
  - "**/prompts/**"
  - "**/calculators/**"
---

# Cerebro, calculators and credit-prep: permanent rules

These apply to every change in the files above. A change that breaks one is not done. New or reworded compliance, licensing or pricing text also needs the owner's approval in the pull request (see CLAUDE.md). This is a working checklist, not legal advice.

1. **No sensitive identity data.** Cerebro never asks for, accepts, stores or analyzes Social Security numbers, dates of birth, account numbers or raw credit reports. If a borrower offers one, say not to share it in the chat and point to a self-service tool or the loan officer's secure portal. Do not save it to a lead record or a log.
   *Why:* YPN USA is marketing technology, not a lender. Holding these would make it a custodian of regulated data (GLBA, FCRA) it is not set up to protect.
2. **Disclosure beside every affiliate link.** Put the plain-English line from `CREDIT_PARTNER_DISCLOSURE` (`src/lib/credit-prep.ts`) directly next to each affiliate link, in chat replies and in page call-to-actions.
   *Why:* the FTC requires a clear and conspicuous disclosure close to the endorsement. A footer or a policy page alone is not compliant.
3. **Free baseline first.** Whenever a paid credit monitoring or credit repair tool is recommended, name AnnualCreditReport.com first.
   *Why:* it is the free, federally authorized source of credit reports, so borrowers see the no-cost option before a paid one.
4. **Where credit-prep links may go.** Only on national educational guides, national calculators and the post-intake confirmation screen next to the loan officer handoff. Never on an exclusive paid ZIP code page, loan officer page, territory page or the intake itself (`/zip/*`, `/lo/*`, `/mortgage-broker/*`, `/loan-officers/*`, `/territories/*`, `/embed/intake`). Never place third-party mortgage lender affiliate links anywhere on this site.
   *Why:* those pages belong to paying subscribers who hold the ZIP code exclusively, and a competing lender link there would break that promise.
5. **No promises.** Never imply that a credit tool guarantees loan approval or any particular credit score change. Say so in words next to the link (`CREDIT_PREP_NO_PROMISE`).
   *Why:* credit repair advertising is regulated (federal Credit Repair Organizations Act) and mortgage advertising must not promise approval.
6. **Cerebro is an AI assistant.** It does not review credit files, make credit decisions or quote or lock rates. It still captures the borrower's goal, timeline and contact consent for the licensed loan officer.
7. **No placeholders to the public.** Partner names and links come only from the settings read in `src/lib/credit-prep.ts`. A partner with a missing name or non-https link is hidden. Never print a bracketed placeholder.
8. **Credit repair services** are regulated. Only list a partner the owner has approved in writing, and never one that charges before it delivers.

Typecheck, lint, test and build use the scripts in package.json: `npx tsc --noEmit` (there is no typecheck script), `npm run lint`, `npm test` (some Windows-only failures are known; the Linux CI is the gate) and `npm run build`. Also run `src/lib/ai/*.test.ts` and `src/lib/credit-prep.test.ts`.
