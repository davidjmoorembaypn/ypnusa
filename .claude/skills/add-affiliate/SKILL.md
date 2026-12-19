---
name: add-affiliate
description: Add a credit-prep or other borrower-help affiliate partner to Cerebro and, optionally, to the national guides, with the commission disclosure next to every link. Runs only when typed (/add-affiliate).
disable-model-invocation: true
argument-hint: "<partner name> <tracking URL> <category: monitoring|repair> <audience>"
---

# Add an affiliate partner

Read `.claude/rules/cerebro-compliance.md` first. Every rule there applies.

## Inputs
Ask for any of these that are missing, and do not guess: **partner name**, **tracking URL** (must be https), **category** (`monitoring` or `repair`; anything else needs the owner to agree on a new kind first), **target audience** (for example borrowers checking credit before buying). Also ask whether the owner has approved the partner in writing. If not, stop: do not add it.

## Steps
1. **Work from a new branch** cut from `origin/main` (`git fetch origin main`; `git checkout -b feat/affiliate-<partner-slug> origin/main`).
2. **Never put the partner name or link into source files.** Partners are read from server settings in `src/lib/credit-prep.ts`. Tell the owner which two settings to fill in on the server (`CREDIT_MONITORING_PARTNER` and `CREDIT_MONITORING_URL`, or the `CREDIT_REPAIR_*` pair). If the category needs a new pair, add it to `SETTINGS` and `KIND_LABEL` there and to `KIND_TEXT` in `src/components/credit-prep-box.tsx`.
3. **Cerebro's knowledge base:** the borrower `credit` topic in `src/lib/ai/knowledge.ts` already attaches partner lines and the disclosure when a partner is set. Check the new category appears in `executeKnowledgeTool`'s result by adding a case to `src/lib/ai/knowledge.test.ts` that sets the two settings and checks the disclosure sits in the same line as the link.
4. **Optional call-to-action:** only if the owner asks. Add `<CreditPrepBox />` to national guides or national calculators only. Refuse and explain if the page is a ZIP code, loan officer, territory, local market or intake page, or an embed that loan officers paste onto their own sites. Never add third-party lender links.
5. **Verify** with the repo's own scripts (package.json has no typecheck script):
   - `npx tsc --noEmit`
   - `npm run lint`
   - `npx tsx --test src/lib/credit-prep.test.ts src/lib/ai/knowledge.test.ts src/lib/ai/reply-guard.test.ts src/lib/ai/chat-agent.test.ts` (and `npm test` for everything; some Windows-only failures are known, so the Linux CI is the gate)
   - `npm run build`
   - With the two settings filled in, load one guide page and confirm the disclosure is in the same paragraph or list item as the link and the free AnnualCreditReport.com link comes first.
6. **Open a pull request** and say that it adds public compliance text and an affiliate link, so the owner must approve it. Do not merge.
