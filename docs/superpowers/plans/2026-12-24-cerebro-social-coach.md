# Cerebro Social Coach Implementation Plan

**Goal:** Give loan officers a guided, prepared social media posting plan.
**Architecture:** A fixed post library, a small plan record per account in the JSON store, one API route, one dashboard page, three chat tools, and a move on Today.
**Spec:** docs/superpowers/specs/2026-12-24-cerebro-social-coach-design.md

## Global constraints
- Copy: no `$`, `%`, "rate(s)", guarantee, urgency or dashes; "ZIP code"; title at most 60 characters.
- Tools never take a user id from the model. Nothing posts or sends.
- JSON store stays backward compatible: a store without the new list still loads.

## Review focus
- Free account asks for a post past week one (page, API, chat): refused, text never sent to the browser.
- Two taps on "I posted it": pays once, advances once.
- Answers changed mid-plan: finished posts and edits stay.
- Edit containing a rate or a made-up NMLS number: not saved, reason shown.
- Account with no profile: sent to add name and NMLS number first.

## Tasks
- [ ] 1. `src/content/social-posts.ts` + test: 36 posts (12 tip, 6 question, 6 local, 12 story), all pass the advertising check.
- [ ] 2. `src/lib/social-plan.ts` + test; `OfficerSocialPlanRecord` in types and db: `socialPlanView`, `saveSocialAnswers`, `saveSocialEdit`, `finishSocialPost`.
- [ ] 3. `src/lib/moves.ts`: setup and post moves, points. Weekly run skips its social draft for an officer with a plan.
- [ ] 4. `src/app/api/social-plan/route.ts`.
- [ ] 5. `src/lib/ai/social-tools.ts`, prompt section, tool registration.
- [ ] 6. `/dashboard/social` page and `src/components/social/social-coach.tsx`; link from More.
- [ ] 7. Lint, types, full tests, build, browser check on phone and desktop sizes, STATUS.md, pull request.
