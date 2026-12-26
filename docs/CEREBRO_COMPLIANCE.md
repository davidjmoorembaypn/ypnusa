# Cerebro's send gate, STOP list and audit log

The last check before Cerebro sends a text, and the records that show what it did. It adds to the checks the app
already has ([COMPLIANCE_MESSAGING.md](COMPLIANCE_MESSAGING.md)); it never replaces one, so it can only stop more.

This is the code side of the rules, not legal advice. Section 7 lists what a lawyer or the owner still has to confirm.

---

## 1. On or off

Everything is **off** until `CEREBRO_GATE_MODE` is set on the server.

| Mode | What happens |
| --- | --- |
| off (default) | Texts are checked as before. The only new rule: a number that replied STOP gets no text until it replies START, whoever's lead it is on. |
| `shadow` | Consents and STOPs are copied to the database. Every text is also judged by the gate, but the answer is only written down. |
| `enforce` | The gate's answer counts. If the database or a setting is missing, texts wait: nothing goes out unchecked. |

Order for turning it on: set the pepper (section 5), `shadow` for a week, read the `gate_shadow` lines, then `enforce`.
To go back, set `off` and restart: the data file still decides, so nothing is lost.

`/api/health` shows `cerebroGate`: the mode, `ready`, the last copy time and a failure count.

## 2. What the gate checks

In this order, stopping at the first "no" (`src/lib/cerebro-gate/gate.ts`; rules in `policy.ts`):

1. The number replied STOP, on either list → blocked.
2. No text consent on file, or opted out → blocked.
3. The carriers have not approved the text campaign (`CEREBRO_A2P_CAMPAIGN_STATUS`) → waits.
4. Outside texting hours where the borrower is, or their time zone is not known → waits.
5. The NMLS ID in use is not the one in the officer's profile, or the text names another NMLS number → a person looks (P1).
6. Channel limits (business profile, page data, CRM fields).
7. Wording, read through hidden characters, look-alike letters, number swaps and spacing.
8. An AI checker, if one is connected. **None is today.** If one is added and fails or takes over 3 seconds, a person looks (P1).

| Level | Meaning | How it gets out |
| --- | --- | --- |
| P1 | Must be seen by a person | Only when the officer changes the words and approves again. Never by itself. |
| P2 | Likely an advertising rule | The same, or when newer rules (a new `POLICY_VERSION`) let it through. |
| P3 | Worth a glance | The same, and not held at all if the officer approved the text first. |

Only texts to borrowers go through the gate today. The rules for the Google Business Profile, page data and CRM
channels are written and tested, but those features keep their own checks and are not connected to it yet.

## 3. One STOP list that decides

The data file decides. The database is a second copy, and a text is stopped if **either** says stopped.

1. A STOP arrives at `/api/webhooks/sms`, signed by Twilio.
2. It is saved to the data file, on disk, before anything else.
3. The database gets it in one transaction: the number goes on the list, its consents are marked withdrawn, waiting
   texts are cancelled, and one audit line is added.
4. If step 3 fails, Twilio is still answered, and a pass every five minutes copies it from the data file.

Twilio does not send a text to us again because of a server error, unless a fallback address is set on the number
([Twilio: connection overrides](https://www.twilio.com/docs/usage/webhooks/webhooks-connection-overrides), read Dec 25 2026).
Setting "Primary handler fails" to the same address adds a second try.

A text is sent once: whoever sends it first takes a lease on it (`cerebro_dispatch_leases`), looks at the STOP list
again, and checks a signature made a moment before over the exact text. **Known limit:** if the server dies between
Twilio accepting a text and the app noting it, that one text could be sent twice. Twilio has no way to prevent it.

## 4. What is stored, and for how long

| Table | Holds | Kept |
| --- | --- | --- |
| `cerebro_audit_log` | What was sent, stopped, kept, released and by whom | Always. The database refuses changes and deletes. |
| `cerebro_dispatch_leases` | One line per text | 90 days after it is finished |
| `tcpa_consent_records` | Copy of each text and call consent | Moved to `tcpa_consent_records_archive` 24 months after it was withdrawn; kept there |
| `sms_global_suppression` | Numbers that replied STOP | Always. A START marks the line lifted. |

No table holds a phone number, a name or a message, only a keyed hash of the number. The readable number stays in the
data file, encrypted, because a hash cannot be texted or called. Erasing a borrower keeps the STOP and the hashed consent.

The clean-up runs once a day and only with `CEREBRO_RETENTION=on`. The person who owns the database could still turn
its protections off; to rule that out, copy the audit log to storage that nobody can change.

Weekly numbers per loan officer: `db/queries/cerebro_weekly_lo_digest.sql`. Nothing emails them yet.

## 5. Settings

Set on the server only (docs/OPERATIONS.md, section 6). Never in GitHub, a chat, an email or a log.

| Setting | Secret | What it is |
| --- | --- | --- |
| `CEREBRO_PHONE_PEPPER_V1` | **Yes** | Key for the phone hashes: 32 random bytes as base64 (`openssl rand -base64 32`). Needed for shadow and enforce. Keep a copy in the password manager. |
| `CEREBRO_PHONE_PEPPER_V2` | **Yes** | Only when replacing V1. |
| `CEREBRO_DISPATCH_SIGNING_KEY` | **Yes** | Optional: signs each send. Left out, one is derived from the site's own key. |
| `CEREBRO_GATE_MODE` | No | `off`, `shadow` or `enforce` |
| `CEREBRO_A2P_CAMPAIGN_STATUS` | No | `approved` once the carriers approve the campaign |
| `CEREBRO_RETENTION` | No | `on` runs the daily clean-up |

**Replacing a pepper:** add V2, keep V1, restart. New hashes use V2, every lookup tries both, and the next pass stores
everything still in the data file under V2. Do not remove V1: a STOP stored only under it could no longer be found.

## 6. Tests

| Command | What it does |
| --- | --- |
| `./scripts/run-cerebro-gate.sh` | The whole gate. Finds npm, pnpm, yarn or bun, or takes `PKG_MANAGER`. |
| `npm run cerebro:schema-check` | The tables, rules and locks are all there |
| `npm run cerebro:smoke` | An edit and a delete of the audit log are both refused, and nothing is left behind |

They need `DATABASE_URL` pointing at a throwaway PostgreSQL 16 on the same machine and refuse any other address. On
GitHub, `.github/workflows/cerebro-pr-gate.yml` runs them on every pull request that touches this area.

The seven stress scenarios are in `src/lib/cerebro-gate/`: 1 to 4 and 7 in `chaos.test.ts`, 5 (slow AI checker) in
`gate.test.ts` and `chaos.test.ts`, 6 (clock changes, bad time zones) in `texting-hours.test.ts`.

## 7. Sources, and what still needs a decision

Texting hours in `policy.ts`, read December 25 2026:

| Where | Hours | Source | Read in |
| --- | --- | --- | --- |
| Everywhere else | 8 to 9 | 47 CFR 64.1200(c)(1) | the rule (Cornell) |
| Florida | 8 to 8 | Fla. Stat. 501.616(6) | the statute |
| Washington | 8 to 8 | RCW 80.36.390(8) | the statute; whether it covers texts is unclear |
| Maryland | 8 to 8 | Com. Law 14-4502(c) | the statute |
| Texas | 9 to 9, Sunday noon to 9 | Bus. & Com. Code 301.051(b)(2) | the statute (Justia) |
| Pennsylvania | 9 to 7, no Sundays or holidays | Act 47 of 2026 | a law firm's page only |
| Oklahoma, Connecticut, Louisiana, Alabama | 8 to 8 (Connecticut 9 to 8; Louisiana and Alabama no Sundays or holidays) | 15 O.S. 775C.4; 42-288a; 45:811; 770-X-5-.17 | an industry page only |
| State not known | 9 to 7, no Sundays or holidays | the narrowest of the above | |

The code uses federal holidays; a state's own list can differ. Florida and Maryland also limit how many texts go out in
24 hours (3), which the code does **not** count: Cerebro sends far fewer, but nothing enforces it.

| # | To confirm | Who |
| --- | --- | --- |
| 1 | The hours above, above all the six states not read in the statute itself | Counsel |
| 2 | A STOP to one loan officer stops texts from every loan officer, and also calls and email, until START. A new form does not undo it. | Owner and counsel |
| 3 | In enforce mode even the first "we got your request" text waits for texting hours | Owner |
| 4 | Keeping hashed consent and the audit log for good, and the 24-month and 90-day limits | Counsel |
| 5 | The wording rules and their levels in `policy.ts` | Compliance |
| 6 | The California disclosure line, still marked unreviewed in `src/lib/compliance/rules.ts` | Counsel |
| 7 | The carrier campaign (A2P 10DLC) approval | Twilio, then owner |
