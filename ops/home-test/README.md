# Private test copy for a home computer

A test copy of ypnus.com that runs on one computer with Docker. **The live site stays on AWS EC2 and uses nothing in this folder.** Written for a non-coder: the step-by-step guide is a separate document; this page is the short version.

What it is: the newest published build, a PostgreSQL 17 database, made-up sample data, and a daily backup.

What keeps it safe:

- No email, text, payment, AI or Google keys. `start-app.mjs` refuses to start if one is set.
- The app sits on a Docker network with no internet, so it cannot reach Stripe, Twilio or anyone else.
- `make-safe.mjs` replaces every live checkout and billing link with a "Payments are off here" page, and stops the build if one is left.
- `gateway.mjs` is the only way in. It listens on this computer only, tells search engines to stay out, blocks Google Analytics and other outside scripts, and labels every page "TEST COPY".

Never put real borrower data or live keys in it.

| To do this | Run |
| --- | --- |
| Start, or update to the newest build | `docker compose -f compose.yml up -d --build` |
| Open it | <http://localhost:3000> |
| Sign in as the made-up loan officer | <http://localhost:3000/test-copy/sign-in> |
| Back up now | `docker compose -f compose.yml run --rm backup now` |
| Restore the newest backup (add a file name after `restore` to pick another) | `docker compose -f compose.yml stop app`, then `docker compose -f compose.yml run --rm --no-deps backup restore`, then `docker compose -f compose.yml up -d` |
| Stop | `docker compose -f compose.yml stop` |
| Remove everything except the backups folder | `docker compose -f compose.yml down -v --rmi all` |

`compose.yml` is the only file to download. It builds from the pinned commit of this folder; set `YPNUS_TEST_SOURCE=.` to build from a local checkout instead.
