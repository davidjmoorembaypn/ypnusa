# sites/

This folder is reserved for website sources that would live next to the `app.ypnus.com`
Next.js app without being part of its build or deploy (the root `npm run lint`, `tsc`,
`npm test` and `npm run build` ignore it). It currently holds only this README — the
`ypnus-com/` folder this document used to describe as a local WordPress-export preview app
was never committed to this repo, so references to it below are historical, not a folder you
can `cd` into today.

## How ypnus.com is served (current, see `AGENTS.md`)

WordPress was retired in November 2026. ypnus.com is served entirely by **this Next.js app**,
as planned in `docs/AWS_MIGRATION.md` ("Decision: WordPress is retired"):

- Marketing pages, posts and the 301 redirect map live in `src/content/wp-import/`
  (wired into `next.config.ts` and the `src/app/*/[slug]` routes).
- ypnus.com reaches the app through the Apache front door on the AWS host described in
  `aws/README.md`. Deploys follow that doc (`scripts/aws-install-release.sh`). There is no
  separate hosting stack for ypnus.com, and no DNS dependency on WordPress remains.

A separate static site on S3 + CloudFront (with its own Lambdas, in us-east-1) was considered
on 2026-11-05 and set aside: it needed a second system to run, and the AWS account's
quarantine SCP blocks the CloudFormation and Lambda actions it depends on. Its template and
scripts are not in this repo.

## Historical: the planned `ypnus-com/` preview app

Early planning (2026-11-05) called for a small Express app at `sites/ypnus-com/` that would
rebuild the ypnus.com marketing site from WordPress exports for local preview, with a script
(`node scripts/export-to-app.js`) to carry hand-edited pages into `src/content/wp-import/`.
That folder was never added to this repo, and the migration above completed without it, so
there is no `npm ci`/`export-to-app.js` workflow to run here. The historical plan is kept in
[`docs/LAUNCH-YPNUS-COM.md`](../docs/LAUNCH-YPNUS-COM.md) and
[`docs/prompts/ypnus-aws-build-prompt.md`](../docs/prompts/ypnus-aws-build-prompt.md) for
context; treat both as superseded by the "How ypnus.com is served" section above.
