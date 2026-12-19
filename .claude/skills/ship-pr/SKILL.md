---
name: ship-pr
description: Merge approved, green pull requests to main one at a time (merging deploys ypnus.com). Runs only when typed (/ship-pr).
disable-model-invocation: true
argument-hint: "[pr-numbers | all]"
---

# Ship pull requests

Merging to `main` **deploys the live site** (auto-install in about 10 minutes). This skill only runs when the owner types `/ship-pr`. It never merges on its own judgment, and `$ARGUMENTS` is the only list of pull requests it may touch.

`$ARGUMENTS` is either PR numbers (`/ship-pr 431 432`) or `all`. With no argument, stop and ask which.

## Rules that never bend
- **Halt on the first problem.** Any failing or missing check, red build, merge conflict, or surprise: stop, show the exact output, merge nothing further. Never retry a failing merge, never use `--admin`, never skip a check, never `--no-verify`.
- **`all` means every open PR whose checks are green, in ascending number order, EXCEPT** any PR that (a) has a body or title saying "owner review" / "do not merge", or (b) changes a file on the "must never touch" list in `docs/AUTONOMOUS_IMPROVEMENTS.md` (Stripe and webhooks, `src/lib/repositories/**`, `src/lib/persistence/**`, `src/lib/territory-ledger.ts`, `src/app/api/territory/**`, auth, entitlements, secrets, compliance or pricing text, migrations, workflows, deploy scripts). List those as "held" and leave them alone. They merge only when their number is typed explicitly **and** the owner has said yes to that PR in this conversation.
- **Never delete or rewrite anything but the merged PR's own branch.**
- Work only in the current worktree. Do not touch other worktrees or the shared stash.

## Steps
1. Build the list. For `all`: `gh pr list --state open --json number,title,body,isDraft` (skip drafts), then `gh pr diff <n> --name-only` for each to apply the held rules. Show the list and the held ones before doing anything.
2. For each PR, in order:
   1. **CI:** `gh pr checks <n>`. Every check must be `pass`. A `pending` check: wait (poll about once a minute, up to 15 minutes), then halt if still pending. Review bots (`CodeRabbit`, `Devin Review`) are advisory: they may be `skipping` or `pending`, but a `fail` from them is shown to the owner and halts.
   2. **Mergeable:** `gh pr view <n> --json mergeable,mergeStateStatus` must be `MERGEABLE`. Otherwise halt (never resolve conflicts here).
   3. **Test the result of merging, locally:**
      ```
      git fetch origin main pull/<n>/head
      git checkout --detach origin/main
      git merge --no-commit --no-ff FETCH_HEAD
      npx tsc --noEmit
      npm run build
      ```
      (`package.json` has no typecheck script; `npx tsc --noEmit` is the typecheck.) Then undo it: `git merge --abort`, `git checkout -- AGENTS.md data/store.json.bak` (the build and dev server rewrite these two; they must never be committed). If `tsc` or the build fails, halt and show the errors.
   4. **Merge:** `gh pr merge <n> --squash --delete-branch`. Then confirm with `gh pr view <n> --json state,mergeCommit`. A "cannot delete branch used by worktree" message after a successful merge is cosmetic; the state must say `MERGED`.
   5. **Pull `main` before the next PR:** `git fetch origin main` and `git checkout --detach origin/main`. The next PR's checks and mergeability are read again from scratch (its state may have changed because `main` moved).
3. After the last merge, confirm the deploy: wait about 10 minutes, then `curl -sk https://ypnus.com/api/health` and check `build.commit` equals the first seven characters of the new `origin/main`. Do not call it deployed before that. Also check the `database` part of the answer is still `ready: true` with `parityClean: true`.
4. Finish with a table: PR, title, merged or held or halted (and why), and the commit now live. Say plainly which PRs were not merged.

## After a webhook, Stripe or database PR
Remind the owner of any server-side step the PR's body lists (a setting to add, a Stripe event to subscribe to). Those are never done by this skill.
