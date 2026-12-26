# Backlink system for ypnus.com

The goal is links and mentions that send licensed loan officers to the site. Link counts by themselves don't matter. No one can promise rankings, traffic or sign-ups from this work.

This folder adds to what was already here. It does not replace it.

| Where | What it holds |
| --- | --- |
| [`asset-audit.md`](asset-audit.md) | Every page worth linking to, what was missing, what was fixed, and the internal link check |
| [`outreach-templates.md`](outreach-templates.md) | Three email templates |
| `../BACKLINK_STRATEGY.md`, `../BACKLINK_OUTREACH_DRAFTS.md` | The strategy, rules, business details and longer templates from before |
| `../LINK_ENGINE.md` | The daily finder: what it looks for and where it writes |
| `../../ops/backlinks/` and `npm run backlinks` | Link snapshots, prospects, county pitches, the disavow builder, live link checks |

## Files kept out of this repository

This repository is public. Four files hold other people's contact details, or plans that only David should see, so they are kept in his private project folder under the same names: `outreach-targets.csv` (50 targets), `tracker.csv`, `disavow-candidates.txt` and `grey-hat-plan.md`. If the repository becomes private they can move here unchanged.

## How a link gets pursued

1. Pick a row in `outreach-targets.csv`. Open the page again.
2. Fill in one template. David reads it and says yes or no to that one email.
3. He sends it himself. Set `status` to `sent` and fill in `date_contacted` in `tracker.csv`.
4. When a link appears, fill in `link_acquired` with the page address and `anchor_text` with the words they chose. Add it to `ops/backlinks/placements.csv`, so `npm run backlinks -- check` watches it.

Tracker columns: `target, tactic_type, status, date_contacted, link_acquired, anchor_text, domain_authority, notes`. Status is one of `not started`, `waits on David`, `sent`, `followed up`, `live`, `declined`, `dropped`. Write the tool's name beside any `domain_authority` figure, because Ahrefs, Moz and Semrush use different scales.

## Embeds and link credit

Google's spam policies name links inside widgets spread across many sites as link spam. So every widget credit link here is `nofollow`.

- What we give up: a widget on someone's site does not lift ypnus.com in search.
- What we keep: its visitors can still click through, and the site stays inside Google's rules.

The links that can help search are the ones an editor chooses to add, such as a citation of a data page. Those are never requested with set wording.

## Never

Buying links, trading links, mass email, automated submissions, private blog networks, fake reviews or accounts, hidden links, or comment and forum spam.
