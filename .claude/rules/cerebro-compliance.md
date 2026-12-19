---
description: Permanent compliance rules for Cerebro, its prompts and answer books, calculators and credit-prep or affiliate call-to-actions.
paths:
  - "**/*cerebro*"
  - "**/prompts/**"
  - "**/prompts.ts"
  - "**/knowledge.ts"
  - "**/reply-guard.ts"
  - "**/credit-prep*"
  - "**/calculators/**"
  - "**/*calculator*"
  - "**/program-page.tsx"
---

# Cerebro, calculators and credit-prep: permanent rules

These apply to every change in the files above. A change that breaks one is not done. New or reworded compliance, licensing or pricing text also needs the owner's approval in the pull request (see CLAUDE.md). This is a working checklist, not legal advice.

1. **No sensitive identity data.** Cerebro never asks for, accepts, stores or analyzes Social Security numbers, dates of birth, account numbers or raw credit reports. If a borrower offers one, say not to share it in the chat and point to a self-service tool or the loan officer's secure portal. Do not save it to a lead record or a log.
2. **Disclosure beside every affiliate link.** Put the plain-English line from `CREDIT_PARTNER_DISCLOSURE` (`src/lib/credit-prep.ts`) directly next to each affiliate link, in chat replies and in page call-to-actions. A footer or a policy page alone is not enough.
3. **Free baseline first.** Whenever a paid credit monitoring or credit prep tool is recommended, name AnnualCreditReport.com first. It is the free, federally authorized source of credit reports.
4. **Where credit-prep links may go.** Only on national educational guides, national calculators and the post-intake confirmation screen next to the loan officer handoff. Never on an exclusive paid ZIP code page, loan officer page, territory page or the intake itself (`/zip/*`, `/lo/*`, `/mortgage-broker/*`, `/loan-officers/*`, `/territories/*`, `/embed/intake`). Never place third-party mortgage lender affiliate links anywhere on this site.
5. **No promises.** Never imply that a credit tool guarantees loan approval or any particular credit score change. Say so in words next to the link (`CREDIT_PREP_NO_PROMISE`).
6. **Cerebro is an AI assistant.** It does not review credit files, make credit decisions or quote or lock rates. It still captures the borrower's goal, timeline and contact consent for the licensed loan officer.
7. **No placeholders to the public.** Partner names and links come only from the settings read in `src/lib/credit-prep.ts`. A partner with a missing name or non-https link is hidden. Never print a bracketed placeholder.
8. **Credit repair services** are regulated (federal Credit Repair Organizations Act). Only list a partner the owner has approved in writing, and never one that charges before it delivers.

Run `npx tsc --noEmit`, `npx eslint` on the touched files and the Cerebro tests (`src/lib/ai/*.test.ts`, `src/lib/credit-prep.test.ts`) before finishing.
