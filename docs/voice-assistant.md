# Voice assistant (Twilio)

Lets the same AI assistant that powers the web chat widget answer real
phone calls — checking ZIP territory, explaining how the platform works,
and scheduling meetings with a loan officer, all by voice.

## Architecture

```
Caller dials the YPN USA number
  → Twilio POSTs to https://ypnus.com/api/voice/incoming
  → static greeting + <Gather input="speech"> (Twilio does the speech-to-text)
  → caller speaks
  → Twilio POSTs the transcript to https://ypnus.com/api/voice/respond?sid=<session>
  → runAssistantTurn() — the SAME chat-agent.ts brain the web widget uses,
    mode "lead_qualification" (territory check, lead capture, scheduling,
    explainer-video lookup all available)
  → reply is spoken back (Twilio's own TTS), then <Gather> again
  → loop continues until the caller hangs up, stops responding, or asks
    for a real person — see "Human handoff" below
```

No new AI logic was written for this — `/api/voice/respond` calls
`runAssistantTurn` exactly like `/api/assistant/chat` does. The only new
code is the Twilio-specific transport: TwiML generation, speech/text
conversion, and webhook signature verification
(`src/lib/voice/twilio.ts`).

**Session continuity**: a phone call has no cookies, so the session id
chat-agent mints on the first turn is round-tripped as a `?sid=` query
param on the `<Gather>` action URL for every subsequent turn, rather than
relying on a cookie like the web widget does.

**Security**: every request is verified against Twilio's `X-Twilio-Signature`
header (`validateTwilioSignature`, HMAC-SHA1 over the full URL + sorted POST
params, per [Twilio's docs](https://www.twilio.com/docs/usage/security#validating-requests)).
Both routes fail closed — return a bare `<Reject/>` — if `TWILIO_AUTH_TOKEN`
is unset or the signature doesn't match. This is the same secret Twilio
gives you for validating requests, not a bearer token you invent.

## Human handoff

A caller who explicitly asks for a real person (never triggered proactively,
and never just because a question is hard) gets transferred mid-call:

```text
caller: "can I just talk to a person"
  → model calls request_human_handoff
  → /api/voice/respond returns <Say>(the model's reply)</Say>
    <Dial action="/api/voice/dial-status">MLO_PUBLIC_PHONE</Dial>
  → picked up: normal two-party call, chat-agent is out of the loop
  → dial ends (any outcome) → Twilio POSTs DialCallStatus to the action URL
    → completed: silent <Hangup/> (the call already happened)
    → busy/no-answer/failed: <Say>apology</Say><Hangup/>
    (see dialTwiml/dialStatusTwiml in src/lib/voice/twilio.ts — an action
    callback is required here because without one, Twilio runs whatever
    follows <Dial> after EVERY outcome, completed calls included)
```

The web chat widget shares the same tool (`lead_qualification` mode is used
by both), so the same "talk to a person" request there gets a reply
surfacing `handoffPhone` as a tap-to-call number instead of an actual dial.

The number dialed is `MLO_PUBLIC_PHONE` (same env var and fallback,
`+1-559-512-0372`, as the business phone already in the homepage's
Organization schema) — set it once, reused everywhere a real human number
is needed.

## Setup (User Action Card)

This needs a Twilio account and a real phone number — that's the one part
that can't be done from code.

1. **Create a Twilio account** (or use an existing one) at
   [twilio.com](https://www.twilio.com/) — pay-as-you-go, no fixed minimum.
2. **Buy a phone number** with Voice capability: Console → Phone Numbers →
   Buy a Number.
3. **Copy the Auth Token**: Console → Account → API keys & tokens → Auth
   Token. Set it as `TWILIO_AUTH_TOKEN` in the app's environment (Hostinger
   hPanel → Node.js app → Environment variables) — **never commit it or
   paste it into chat**.
4. **Point the number at this app**: on the phone number's configuration
   page, under "Voice Configuration" → "A call comes in", set:
   - Webhook: `https://ypnus.com/api/voice/incoming`
   - HTTP method: `POST`
5. Call the number. First turn is a static greeting; every turn after that
   is the real AI assistant.

## Officer lines (built, switched off)

A separate line for each Exclusive loan officer. The shared line above does not change.

| Step | Address | What happens |
| --- | --- | --- |
| Someone calls the officer's number | `/api/voice/inbound` | Says it is an AI and that the call is written down, and asks for a yes. No yes means the officer's phone rings instead and nothing reaches the AI |
| The caller looks ready (80 or more of 100, `src/lib/voice/ready-caller.ts`) | `/api/voice/inbound?stage=ready` | Cerebro offers once to put them through. Only a plain yes rings the officer |
| They want the officer | `/api/voice/warm-transfer` | The officer hears a first name and a goal (under 10 seconds) and presses 1. Without the 1, the caller is told the officer can't take the call |
| The officer asks Cerebro to call a lead | `/api/voice/outbound-trigger` | Needs a recorded yes to an AI voice. No form collects one today, so every request is refused |

- **One rule for every state.** A phone number doesn't show where a caller is, so everyone gets the strictest treatment. There is no state list to keep up to date.
- **No audio is recorded.** The words are saved on the chat, with Social Security numbers, birth dates and account numbers removed. Each call's notice and answer show under Consent records.
- **Another phone service** (Vapi, Retell) means writing one more `VoiceProvider` in `src/lib/voice/provider.ts`. Only Twilio is built.

To switch on, after the owner's yes and a compliance review of `src/lib/voice/disclosures.ts`:

1. Set `CEREBRO_VOICE_NUMBERS` and `CEREBRO_VOICE_ENABLED=true` on the server.
2. In Twilio, set the number's "A call comes in" to `https://ypnus.com/api/voice/inbound` (POST).
3. Call it from your own phone: say yes once, no once, and let the transfer ring out once.

`CEREBRO_SMS_INTAKE_ENABLED=true` lets Cerebro answer texts (`src/lib/sms-intake.ts`). It needs carrier (A2P) approval first.

## Limitations / follow-ups not built here

- **English only** — Twilio's speech recognition defaults to `en-US`; a
  Spanish-speaking caller base would need `language` set on `<Gather>` and
  a matching `<Say>` voice.
- **No call-status webhook** (missed/failed/completed call analytics) —
  only the live Gather/Say loop is wired up. Would need a separate
  `statusCallback` endpoint on the Twilio number.
- **`start_signup` isn't available in this mode** — phone calls run in
  `lead_qualification` mode (consumer borrowers), and `start_signup` is
  scoped to `public_site` mode (loan officers). A caller who's actually an
  LO wanting to sign up will currently get scheduling/territory tools, not
  a signup link — worth revisiting if LOs turn out to call in too.
