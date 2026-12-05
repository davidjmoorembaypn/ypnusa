# AI assistant (YPN USA chatbot)

Foundation for an agentic chatbot with three modes, built on a
provider-agnostic interface so a different model host can be swapped in
without touching prompts, routing, or persistence.

## Modes

| Mode | Who talks to it | Auth | Notes |
| --- | --- | --- | --- |
| `public_site` | Anonymous marketing-site visitor | None | Answers product/program questions, invites into intake or a demo request. Never quotes rates/pricing specifics. |
| `mlo_dashboard` | Signed-in loan officer | Requires a valid `ypnus_session` cookie (`src/lib/session.ts`) | Session-scoped — a session can only resume its own transcript (`chat-agent.ts`'s `loadOrCreateSession`). |
| `lead_qualification` | Anonymous consumer (buyer / seller / refinance) | None | Runs a short slot-filling conversation and calls a structured-extraction tool every turn — see below. |

## Hosting & chatbot landscape (read this before touching deployment)

- **ypnus.com** (marketing) is WordPress on a Hostinger Cloud Server. Its
  public chatbot today is the **Meow Apps / AI Engine** plugin, backed by
  **OpenAI** — unrelated to this repo and not to be duplicated by it.
- **app.ypnus.com** (this repo) is a Node.js app on Hostinger Cloud
  (`hostinger/README.md`; deployed only as a GitHub release build). There is **no
  Vercel deployment** for this project — an old `Vercel` GitHub commit
  status may still appear on PRs from a stale/disconnected integration;
  it is not real production deployment and should not block merging or
  be treated as a source of truth. Do not add Vercel config, env-var
  assumptions, or troubleshooting for it.
- This assistant (all three modes) is being stabilized inside
  **app.ypnus.com only**. Near-term: keep Meow/OpenAI running on
  ypnus.com unchanged; do not add a second public chatbot widget there.
  The bridge between the two is the existing generic lead-intake webhook,
  **`POST /api/webhooks/leads`** (`src/app/api/webhooks/leads/route.ts`,
  gated by `requireSecret` — `ADMIN_TOKEN` or `CRON_SECRET`) — WordPress
  (via a Meow Apps webhook/function if supported, a form plugin like
  WPForms/Gravity Forms/Fluent Forms, Zapier, or Make) or a direct POST
  can already send leads into app.ypnus.com through it. Set
  `YPNUS_LEAD_WEBHOOK_SECRET` to give senders a secret of their own: once
  set it is the only one that route accepts, and it opens no admin route.
  Until then the route accepts the admin/cron token. Future: once tested, this
  assistant's `public_site`/`lead_qualification` modes *may* replace
  Meow/OpenAI on ypnus.com — not yet, and not part of this foundation.
- This repo does not add any public-facing chatbot widget to ypnus.com or
  to any indexed app.ypnus.com page — `AssistantChat`/`AssistantPreviewTabs`
  are only mounted on `/assistant`, which is `robots: noindex, nofollow`.

## Architecture

```
src/lib/ai/
  provider.ts             AiProvider interface + getAiProvider() — the only
                           seam other code should import from. Picks between
                           providers based on AI_PROVIDER / which API key is
                           set — see Setup below.
  anthropic-provider.ts    @anthropic-ai/sdk-backed implementation.
  openai-provider.ts       openai-sdk-backed implementation (Chat Completions
                           API, function-calling tools).
  prompts.ts               Reusable system prompts per mode + the
                            capture_lead_qualification tool definition.
  chat-agent.ts            Orchestration: loads/creates the session, calls
                            the provider, merges structured output, persists.

src/app/api/assistant/chat/route.ts   POST { mode, message, sessionId? }
```

Nothing outside `provider.ts` / `anthropic-provider.ts` / `openai-provider.ts`
imports a model-host SDK directly. To add another backend: implement
`AiProvider` in a sibling file and add a branch in `getAiProvider()` —
`chat-agent.ts` and the route don't change.

### Persistence

Chat sessions are stored via `src/lib/db.ts` (`chatSessions` in `DbShape`,
`readChatSession` / `saveChatSession`) — the same file-backed JSON store
everything else in this app uses. There's no separate "if the database
exists" branch: the store is always present, and already degrades to
in-memory-only on read-only filesystems on its own (see `db.ts`'s
`flushToDisk`).

A `ChatSessionRecord` holds the full message transcript, `capturedFields`
(name/email/phone/city/state/leadType/urgency/consent), and — once the model
has enough signal — a `summary`, a 0-100 `leadScore`, and a
`recommendedAction` for the assigned loan officer. `mlo_dashboard` sessions
additionally carry the signed-in `userId` and are rejected on resume if a
different session subject supplies the same `sessionId`.

### Structured lead extraction

In `lead_qualification` mode, the request includes the
`capture_lead_qualification` tool (`prompts.ts`). The model is instructed to
call it after every turn with its cumulative best-known snapshot — including
fields it already knew, not just new ones — so `chat-agent.ts` can merge
without needing its own NLU. This keeps extraction machine-parseable
regardless of what conversational text comes back alongside it.

### Action tools — what makes it agentic, not just Q&A (`chat-agent.ts`)

Four tools do real work instead of returning text the model just repeats:
`check_territory_availability` (public_site + lead_qualification — live ZIP
lookup via `fetchLiveTerritory`), `find_explainer_video` (every mode —
searches `src/lib/ai/explainer-videos.ts`'s registry), `start_signup`
(public_site — returns the real `lo-signup.html` URL, plan/ZIP-aware, so the
model can never construct or guess a link), and `schedule_meeting`
(lead_qualification — lists open slots via `listSyncedAvailableSlots`, then
books one via `bookAppointment` once the visitor picks a time; refuses with
`not_yet_qualified` until `session.borrowerLeadId` is set). Unlike
`capture_lead_qualification` (fire-and-forget data capture), these need
their result fed back to the model for a second turn before it can answer —
`runWithTools` in `chat-agent.ts` is that loop: call the model, execute any
action-tool calls, append the result as a message, call again, up to
`MAX_TOOL_ROUNDS` (3) before forcing a final tool-less answer. `toolsForMode`
decides which tools each mode gets — see its test in
`chat-agent.tools.test.ts` for the exact per-mode tool sets.

`runWithTools` also takes a `mergeCapture` callback that
`capture_lead_qualification` calls run through immediately (not just after
the whole turn ends), including `linkQualifiedLead` — so a visitor who
finishes qualification and asks to schedule a meeting in the same message
gets a `schedule_meeting` call that already sees the newly-linked
`borrowerLeadId`, instead of needing one more round trip.

**Floating widget (`src/components/assistant/floating-assistant-widget.tsx`,
mounted on the homepage in `src/app/page.tsx`)** — public_site mode, site-wide
launcher rather than the hidden `/assistant` preview route. Auto-opens once
per browser session ~6s after landing (sessionStorage-gated, never reopens
after being dismissed that session). Deliberately mounted per-page, not in
the root layout, so it doesn't follow a signed-in MLO into `/dashboard` where
other assistant surfaces already live.

**`EXPLAINER_VIDEOS` currently has one seeded entry** — `platform-overview`,
a general "how YPN USA works" video (ScreenPal id `cOQjYdnwAGI`), matched on
broad phrasings like "how does this work"/"show me"/"demo". Add more the
same way. When nothing matches, the model is instructed (both in
`prompts.ts`'s guardrails and the tool's own description) to say plainly
that no video exists yet rather than invent a URL — it will never fabricate
a link. To add a real video: append an entry to the array in
`src/lib/ai/explainer-videos.ts` with `id`, `title`, a real hosted `url`,
`description`, and a few natural-language `topics` the visitor might use to
ask about it. No other code changes needed; `findExplainerVideo`'s
keyword-hit matching picks it up automatically. See
`chat-agent.tools.test.ts` for the registry-population test pattern.

### Buyer / seller / refinance flows

`leadType` is a chat-native field (`buyer | seller | refinance | other`),
deliberately separate from the deterministic intake flow's
`BorrowerAnswers.purchaseRefiIntent` / `LoanProgram` — a seller isn't a
borrower, so it doesn't fit that model. `prompts.ts`'s
`LEAD_QUALIFICATION_INTRO` gives the model per-type follow-up angles (budget
and pre-approval for buyers, property/payoff status for sellers, rate/balance
and goal for refinance) rather than a rigid scripted flow, since the point of
using an LLM here is natural slot-filling instead of another fixed form.

## Setup (Hostinger Cloud, the AWS production host, or any Node host)

Two providers are supported today — OpenAI and Anthropic. `getAiProvider()`
picks one with no code change required:

- Set `AI_PROVIDER=openai`, `anthropic` or `gemini` to choose the primary.
- When several keys are set, the others are automatic backups: if the primary errors (empty balance, rate limit, outage), the same request is retried on the next provider.
- Left unset, OpenAI is preferred whenever `OPENAI_API_KEY` is present,
  falling back to Anthropic. **Switching providers is a pure env-var change
  on the host — set the new key (and `AI_PROVIDER` if you want to pin it),
  restart the app, done.** No redeploy needed.

1. Get a key: OpenAI at <https://platform.openai.com/api-keys>, Anthropic at
   <https://console.anthropic.com/settings/keys>. Make sure the account
   behind the key has billing/credits enabled — a key that exists but has no
   credit balance fails every request with an API error (the chat route
   currently surfaces this as a generic "unexpected error" to the visitor;
   check server logs / the raw API response for the real cause).
2. Configure environment variables (production on the AWS host: `/etc/ypnusa/app.env`,
   root-only, loaded by systemd — see `aws/README.md`; Hostinger standby:
   `app/.env` on the server; local dev: `.env.local`; never commit a real key):
   - `OPENAI_API_KEY` — enables the OpenAI provider.
   - `OPENAI_MODEL` — optional, overrides the default (`gpt-4.1`).
   - `GEMINI_API_KEY` — enables Google Gemini (free tier at aistudio.google.com/apikey, no billing needed).
   - `GEMINI_MODEL` — optional, overrides the default (`gemini-3.8-flash`).
   - `ANTHROPIC_API_KEY` — enables the Anthropic provider.
   - `ANTHROPIC_MODEL` — optional, overrides the default (`claude-opus-5`),
     e.g. `claude-sonnet-5` or `claude-haiku-4-5` for lower cost/latency once
     you've measured quality is acceptable.
   - `AI_PROVIDER` — optional, `openai` or `anthropic` to pin the choice.
   - `YPNUS_LEAD_WEBHOOK_SECRET` — optional, recommended. A dedicated secret
     for `/api/webhooks/leads`. Once set it replaces `ADMIN_TOKEN`/`CRON_SECRET`
     on that route only (see `.env.example`); while blank the route still
     accepts those two.
3. Restart the app so it reads them; no rebuild is needed. On the AWS host,
   `systemctl restart ypnusa` (via SSM); on Hostinger, re-run
   `scripts/hostinger-install-release.sh` (see `hostinger/README.md`);
   locally, restart `npm run dev`/`npm run start`
   (`getAiProvider()` memoizes per-process; see `resetAiProviderCache` for
   tests).
4. Confirm ypnus.com's reverse proxy / subdomain routing to app.ypnus.com is
   intact, and check server logs if the assistant doesn't come up after
   restart.

Nothing else needs to change — `/api/assistant/chat`, `/api/tools/marketing`,
and the chat UI already handle both the configured and not-configured cases
for whichever provider is active.

## Amazon Bedrock (optional)

The standard Anthropic API stays the primary backend. Set `USE_BEDROCK=true`
to serve the same assistant from Amazon Bedrock instead (`src/lib/ai/bedrock-config.ts`
+ `anthropic-provider.ts`, using `@anthropic-ai/bedrock-sdk`'s Mantle client). Tool use,
prompt caching (`cache_control`), adaptive thinking and `output_config.effort` all work
on Bedrock; the request the provider sends is identical on both backends
(`bedrock-config.test.ts` asserts this). Not available on Bedrock, and not used by
the assistant: server-side web tools, the Files API, Message Batches, and `inference_geo`.

**Settings** (environment variable first, then the private file below):

| Variable | Meaning |
| --- | --- |
| `USE_BEDROCK` | `true` switches to Bedrock. `false` forces the Anthropic API even if the file says otherwise. |
| `AWS_REGION` (or `AWS_DEFAULT_REGION`) | Required. A region where you have enabled Claude model access. |
| `AWS_ACCESS_KEY_ID` + `AWS_SECRET_ACCESS_KEY` | A long-term IAM user key pair. Both or neither. |
| `AWS_SESSION_TOKEN` | Only for temporary credentials. |
| `AWS_BEARER_TOKEN_BEDROCK` | A Bedrock API key; used instead of the key pair when set. |
| `BEDROCK_MODEL` | Bedrock model id. Default `anthropic.claude-opus-5` (Mantle ids carry the `anthropic.` prefix). `ANTHROPIC_MODEL` does not apply on Bedrock because ids differ per platform. |

If neither an API key nor a key pair is given, the SDK falls back to the default
AWS credential chain (instance role, `AWS_PROFILE`), which suits AWS-hosted deployments.

### Storing long-term AWS credentials on the server (never in git)

Never commit credentials, never put them in `.env.example`, and never paste them
into chat or tickets. Use a **long-term** credential: a temporary Bedrock token or
STS session expires (often within 12 hours) and will silently break production.

1. **Create the credential.** Preferred: an IAM user used only by this app, with
   the smallest policy that lets it invoke Claude on Bedrock (start from the AWS
   managed policy `AmazonBedrockLimitedAccess` and narrow it to the models you use;
   confirm the exact actions for the Mantle endpoint in the AWS Bedrock docs).
   Alternatively a long-term Bedrock API key from the Bedrock console. Enable
   model access for Claude in your region first. Set a budget alert in AWS Billing.
2. **Where env vars cannot be edited safely** (Hostinger shared hosting: the API
   replaces the whole variable set and cannot read existing values, so setting one
   variable would delete `JWT_SECRET`), keep the settings in a private file outside
   the repo and the web root, owned by the app's user:

   ```bash
   ssh <host>
   mkdir -p ~/.ypnus && chmod 700 ~/.ypnus
   umask 077
   cat > ~/.ypnus/aws-bedrock.json   # paste the JSON below, then Ctrl+D
   chmod 600 ~/.ypnus/aws-bedrock.json
   ```

   ```json
   {
     "useBedrock": true,
     "region": "us-east-2",
     "accessKeyId": "AKIA...",
     "secretAccessKey": "...",
     "model": "anthropic.claude-opus-5"
   }
   ```

   Use `"apiKey"` instead of the key pair for a Bedrock API key. Point the app at a
   different path with `AWS_BEDROCK_CONFIG_FILE`.
3. **Restart the app.** The provider is chosen once per process
   (`getAiProvider()` memoizes), so a restart is required after any credential change.
4. **Rotate** by replacing the file's contents and restarting; delete the old key in IAM.
   If a key is ever exposed, deactivate it in IAM immediately.
5. **Never log the values.** `bedrock-config.ts` logs only that a setting is missing,
   never its value; keep it that way.

## TODOs / known foundation-level gaps

- **No streaming.** `AnthropicProvider.generate` uses a single
  non-streaming `messages.create` call. Fine for short chat replies; if
  responses start running long, switch to `messages.stream(...)` +
  `getFinalMessage()` and stream partial text to the client.
- **No RAG / live CRM context in `mlo_dashboard` mode.** The prompt tells the
  model it's looking at "the signed-in officer's own pipeline," but no lead
  data is actually injected into the request yet — wire the officer's
  assigned leads/CRM notes into the system prompt or as an additional tool
  once you decide how much context is worth the token cost.
- **No per-session rate limiting beyond the coarse per-IP limiter** in
  `rate-limit.ts` (30 requests/min/IP across all modes). Consider a
  per-session or per-user cap if abuse shows up.
- **Session IDs are bearer tokens for anonymous modes.** `public_site` and
  `lead_qualification` sessions have no auth boundary, so anyone holding a
  session's UUID can resume it. This mirrors how the existing intake flow's
  `sessionId` already works (`src/lib/intake-engine.ts`) and relies on the
  ID being an unguessable `crypto.randomUUID()` — don't log full session IDs
  anywhere client-visible.
- **CRM handoff is wired.** A qualified `lead_qualification` session now
  links once into `appendBorrowerLead`/`appendCrmLead` (`chat-agent.ts`'s
  `linkQualifiedLead`), setting `borrowerLeadId`/`crmLeadId`, surfaced in the
  `/assistant` preview UI.

## Website/Profile Autopilot (`src/lib/ai/website-autopilot.ts`)

**Product intent: YPNUS does the editing work, not the MLO.** MLOs are busy
with leads, processing, underwriting, and closings — the assistant should act
as a done-for-you growth operator, not hand back a list of suggestions for
the MLO to implement manually.

- `generateWebsiteAutopilotPlan(input)` is a deterministic (non-LLM), pure
  planner: given an MLO's current copy/SEO fields/market, it returns a list
  of `WebsiteAutopilotChange` items, each classified `low`/`medium`/`high`
  risk and a `status` of `auto_applied` / `needs_approval` / `proposed`.
  `runWebsiteAutopilot` wraps it to persist each change via
  `saveWebsiteAutopilotChange`/`listWebsiteAutopilotChanges` (`db.ts`,
  `websiteAutopilotChanges` in `DbShape` — same file-backed store as
  everything else, no new persistence model needed).
- **Auto-applied (low risk):** headline, CTA wording, chatbot greeting, lead
  form helper text, buyer/seller/refinance positioning, local market wording,
  SEO title/meta drafts, profile completeness copy, trust-building copy that
  never touches license/legal claims.
- **Held for review (`needs_approval`, medium/high risk):** rate/APR
  language, guaranteed-savings language, loan-approval language, compliance
  disclosures, NMLS/license changes, brand-claim changes, live WordPress
  publishing, paid ad copy, SMS/email sending. A defensive keyword scan
  (`containsComplianceLanguage`) also upgrades any nominally low-risk change
  to `needs_approval` if its generated text touches these terms — risk
  classification is never purely by category.
- **In `mlo_dashboard` mode**, messages like "Improve my website/profile for
  me" or "Get me more leads" trigger `runAutopilotTurn` in `chat-agent.ts`
  before any AI provider call — it's fully deterministic and works even
  without `ANTHROPIC_API_KEY` set. The assistant replies as an operator
  ("I can prepare and apply safe YPNUS-controlled improvements for you...")
  and returns a simple MLO-facing summary plus counts, shown in the
  `/assistant` preview UI's Website Autopilot block.
- **No live publishing.** This foundation only classifies and persists
  `WebsiteAutopilotChange` records inside the app; it never calls Hostinger,
  WordPress, or any deployment/webhook path. Turning `auto_applied` records
  into real published content on ypnus.com/app.ypnus.com is future work and
  requires explicit approval before being built.

### WordPress-specific extension (`src/lib/wordpress.ts`)

A WordPress-specific extension now exists for eventually applying safe,
low-risk changes directly to ypnus.com's content via its REST API — reusing
the same `WebsiteAutopilotChange`/`WebsiteAutopilotPlan` types and risk rules
above rather than duplicating them. It is fully described in
[`docs/WORDPRESS_AUTOPILOT.md`](WORDPRESS_AUTOPILOT.md). Tonight it remains
dry-run-only: `WORDPRESS_AUTOPILOT_ENABLED` and
`WORDPRESS_AUTOPILOT_AUTO_APPLY_LOW_RISK` both default to `false`, so no
change is ever written to WordPress.

### Website Autopilot Command Center (`/dashboard/autopilot`)

A simple, app-only UI for the foundation above — lets a signed-in MLO fill in
their current copy/SEO/chatbot intro and market details, then generate a
**dry-run** improvement plan (`POST /api/autopilot/plan`, session-gated,
rate-limited). The route calls only the pure, non-persisting
`generateWebsiteAutopilotPlan` and the read-only `getWordPressAutopilotStatus`
(an env-var read, not a network call) — it never calls
`runWebsiteAutopilot`, `fetchWordPressContent`, or
`applyWordPressAutopilotPlan`, so nothing is persisted or published. The
result panel shows the plan score, MLO-facing summary, auto-applied/
needs-approval counts, and every change's before/after text, reason, expected
benefit, and risk/status — always under a "No live website changes were
made. This is a dry-run plan." notice. `WORDPRESS_AUTOPILOT_ENABLED` and
`WORDPRESS_AUTOPILOT_AUTO_APPLY_LOW_RISK` stay off by default; turning this
into approval-gated deployment/publishing is future work.

### Run History / Change Log

Every generated plan is also logged as an `AutopilotRunRecord`
(`src/lib/types.ts`, persisted via `saveAutopilotRun`/`listAutopilotRuns` in
`src/lib/db.ts` — same file-backed store, no new persistence model) so the
MLO sees a simple history — "YPNUS improved these items for you" — instead
of a pile of individual changes to manage. `buildAutopilotRunRecord`
(`website-autopilot.ts`) turns an already-generated `WebsiteAutopilotPlan`
into a run entry carrying its run date, score, MLO-facing summary,
auto-applied/needs-approval counts, and a compact "top changes" snapshot
(auto-applied changes first) — always tagged `dryRun: true` and
`wordpressLive` set from `getWordPressAutopilotStatus().enabled` (always
`false` tonight). `GET /api/autopilot/runs` (session-gated, read-only) feeds
the "Run history" panel on `/dashboard/autopilot`, which refreshes after
every new plan generation. A user's history is capped at 100 runs
(`MAX_AUTOPILOT_RUNS_PER_USER` in `db.ts`) so repeated previews can't grow
the store unbounded. This still never persists a full
`WebsiteAutopilotChange` record or calls WordPress — `POST /api/autopilot/plan`
never calls `runWebsiteAutopilot`, `fetchWordPressContent`, or
`applyWordPressAutopilotPlan`.
