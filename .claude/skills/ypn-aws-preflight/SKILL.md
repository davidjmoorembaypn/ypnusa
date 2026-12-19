---
name: ypn-aws-preflight
description: Check that a ypnus.com change is safe to merge and deploy to AWS, and confirm the deploy afterwards. Use before merging to main, when asked "is this ready to ship", or when a deploy looks stuck or rolled back.
---

# AWS preflight

**Merging to `main` is the deploy.** GitHub builds the release and the server installs it within about 10 minutes. Ask the owner before merging. Read `aws/README.md` if anything here is unclear; it is the source of truth.

Production is one small server: Apache in front of a Next.js standalone build, region us-east-2. There is no CloudFront, load balancer or second server. `infra/aws/` (Terraform, ECS) was never applied.

## 1. Before merging

```bash
git fetch origin && git status --short
git diff origin/main...HEAD --stat
npx tsc --noEmit && npm run lint && npm run build
npx tsx --test <test files near the change>
gh pr checks <number>
curl -s https://ypnus.com/api/health
```

| Check | Go only if |
| --- | --- |
| GitHub checks | `verify` and `validate` pass. On Windows the full `npm test` has known failures (bash scripts, file modes), so Linux CI decides |
| Off-limits files | Nothing on the "must never touch" list in `docs/AUTONOMOUS_IMPROVEMENTS.md`, or the owner approved that exact change |
| Secrets | No key, password, `.env` file or server address in the diff. This repo is public |
| New settings | Any new environment variable is listed in the pull request, and the site works without it |
| Switches | New automatic behaviour, above all sending email or texts, ships switched off |
| Cache | Nothing personal gets a public `Cache-Control`. Only fingerprinted or versioned files are `immutable` |
| Memory | No large in-memory data or heavy new dependency: the server has about 1 GB |
| Live site | Health shows `ok: true`, and `build.commit` matches `main`. If not, another deploy is in progress: wait |

On the owner's Windows PC use `curl -k`; antivirus intercepts HTTPS.

## 2. After merging

Poll `https://ypnus.com/api/health` until `build.commit` is the merge commit, allowing up to 20 minutes. Use `ypnus.com`, not `app.ypnus.com`, which only redirects. Then check `ok`, `database.ready` and `database.parityClean` are `true`, and open the page that changed.

## 3. If the new build does not arrive

1. `gh run list --branch main --limit 3`: did "Release build" succeed?
2. On the server, over AWS Session Manager (the owner may need to sign in with `aws login`): `sudo ypnusa-auto-update status` and `journalctl -u ypnusa-auto-update.service -n 50`.
3. `ROLLED_BACK`: the old build is live and healthy. Fix the cause in a new pull request; a failed build is never retried.
4. `ROLLBACK_FAILED`: stop all merges and tell the owner at once.

## Never

- Print `/etc/ypnusa/app.env`, or any value from it. Key names only.
- Edit server files, restart services, or create, resize or delete AWS resources as part of a preflight. Each needs the owner's go-ahead.
- Deploy through Hostinger. It is only a standby copy.

## Report

**Go** or **no-go** first, then what failed or could not be checked, then any question for the owner.
