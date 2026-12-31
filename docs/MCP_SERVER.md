# YPN USA remote MCP server

`https://ypnus.com/api/mcp` is a remote [Model Context Protocol](https://modelcontextprotocol.io) server (Streamable HTTP, spec 2025-11-25) for loan officers. Code: `src/app/api/mcp/route.ts` (route), `src/lib/mcp/http.ts` (CORS, origin, transport), `src/lib/mcp/server.ts` (tool registration), `src/lib/mcp/tools.ts` (what each tool does), `src/lib/mcp/zip-card/` (the ZIP code card).

## Connect Claude

In Claude, add a custom connector and enter the URL `https://ypnus.com/api/mcp`. No sign-in is needed unless `MCP_BEARER_TOKEN` is set (below). For the MCP Inspector:

```bash
npx @modelcontextprotocol/inspector
```

Choose transport "Streamable HTTP" and the URL above.

## Tools

| Tool | What it does | Writes anything? |
| --- | --- | --- |
| `show_zip_code_checker` | Opens the ZIP code card (below). In a chat that shows no cards, answers in one sentence | No |
| `check_zip_availability` | Is a ZIP code open or locked, with city, state and the market estimate | No |
| `check_zip_availability_batch` | Up to 10 ZIP codes at once, grouped open, locked and invalid | No |
| `find_nearby_open_zips` | The nearest open ZIP codes (1 to 5) when one is locked | No |
| `get_zip_lock_info` | How locking works and what each public plan includes | No |
| `get_cerebro_overview` | What Cerebro does today and what it does not do yet | No |
| `ask_cerebro` | One message to the public-site Cerebro, the same chat the website offers visitors | Saves the chat transcript, as the website does |

A ZIP code locks only at the first payment on a paid plan. A free account or a trial does not hold it, and exclusivity applies within YPN USA.

Not available here: a loan officer's own dashboard Cerebro (their leads, drafts and settings). That needs a signed-in account, and this endpoint has no per-officer sign-in. Adding it means building OAuth for MCP clients; see "Not built yet".

## The ZIP code card (MCP App)

`show_zip_code_checker` opens a small card inside the conversation, in chat apps that support [MCP Apps](https://modelcontextprotocol.io/extensions/apps/overview). A loan officer types a ZIP code and sees whether it is open or taken, with the nearest open ones when it is taken and buttons to `/pricing` and the free sign-up.

- **Same answer as everywhere else.** Every check, the first and the ones made on the card, runs `checkZip()` against the paid ledger. The card keeps no list and locks nothing. A failed or odd answer reads "We couldn't check that just now", never "open". An answer more than 10 minutes old (a conversation reopened later) is checked again by itself.
- **No cards, no problem.** A chat app that does not support cards ignores the card and gets the answer as a sentence. The other tools are unchanged.
- **Locked down.** The card is one self-contained file that loads nothing from the internet. It reaches this server only through the chat app, and opens links only by asking the chat app.
- **Files:** `card.html`, `card.css`, `card.ts` (the card), `data.ts` (what card and server share), `server.ts` (the tool and the page). After changing the card or `data.ts` run `npm run build:zip-card`, which rebuilds `html.generated.ts`; a test fails if you forget. If the change must not mix with a copy a chat app has stored, raise the number in `ZIP_CARD_URI`.
- **Packages:** `@modelcontextprotocol/ext-apps` and `@modelcontextprotocol/client` (version 2) only build the card, so they are development packages and are not on the server. The server itself still runs `@modelcontextprotocol/sdk` version 1; the two never meet, because the card talks to the chat app and the chat app talks to the server. Next.js already serves the endpoint, so the `node` and `express` packages from the MCP Apps instructions are not needed.
- **Turn it off:** revert its pull request (#553). Removing only the `registerZipCard(server)` line is not enough: the server's instructions in `src/lib/mcp/server.ts` and the tool lists in `mcp.test.ts` name the tool too.

## The same tools inside the page (WebMCP)

On public pages written for loan officers the site also offers four of these tools to an AI agent built into the visitor's browser, through [WebMCP](https://webmachinelearning.github.io/webmcp/) (`document.modelContext`): `check_zip_availability`, `find_nearby_open_zips`, `get_zip_lock_info` and `get_cerebro_overview`. Code: `src/lib/webmcp/site-tools.ts` and `src/components/agents/webmcp-tools.tsx` (mounted in `src/app/layout.tsx`).

- **Nothing is defined twice.** The page reads the tool list from `/api/mcp` (`tools/list`) and passes each call to it (`tools/call`), so the names, descriptions, answers and limits are this server's. Changing a tool here changes it in the page.
- **Read-only and public.** No cookies are sent, only the arguments a tool declares are passed on, and there is no checkout, sign-up or account tool. `ask_cerebro` is left out: each call runs the assistant, and the page already has the Cerebro chat.
- **Where:** public pages written for loan officers (home, pricing, the ZIP code checker and the like). Never the dashboard, admin or billing, and never a page written for home buyers (`/zip/...`, `/mortgage-loans`, `/mortgage-broker`, `/tools`, loan officers' own `/lo/` pages).
- **Does nothing elsewhere.** A browser without `document.modelContext` is untouched. If `MCP_BEARER_TOKEN` is set, the page cannot read the tool list and registers nothing.
- **Switched on by a Chrome origin trial.** On those pages the site's script adds a `<meta http-equiv="origin-trial">` tag with the WebMCP trial token (`WEBMCP_ORIGIN_TRIAL_TOKEN` in `src/lib/webmcp/site-tools.ts`), which turns `document.modelContext` on in Chrome for ypnus.com. The token was registered with third-party matching, and Chrome reads that kind only from a tag added by an external script file, not from a response header or the page's HTML. The token is public by design. **It expires on 29 March 2027**: renew it on the Chrome Origin Trials page before then and replace the value.
- **It is a draft.** WebMCP is a Community Group draft (10 December 2026), not a web standard, and may change. The code is tested against the draft's rules with a stand-in for the browser API (`src/lib/webmcp/site-tools.test.ts`). It was also checked once in a real browser: on 12 December 2026, in Chrome on the live site (`/pricing`), `document.modelContext` was present and `getTools()` listed all four tools. That check did not establish whether the origin trial token or a browser flag had switched WebMCP on in that copy of Chrome.

## How it behaves

- **POST** carries every JSON-RPC message and is answered as JSON. One server and transport per request; nothing is kept between requests, so a restart or a release never breaks a connection.
- **GET** and **DELETE** answer `405 Method Not Allowed` with `Allow: POST, OPTIONS`. The spec allows this for a server with no server-to-client stream (GET) and no sessions (DELETE). No `Mcp-Session-Id` is ever issued.
- **OPTIONS** answers the CORS preflight with `204`.
- **Origin check:** a request with an `Origin` header must come from an allowed origin, otherwise `403`. Allowed by default: `claude.ai`, `claude.com`, `ypnus.com` and their `www` hosts; `localhost` and `127.0.0.1` outside production. Requests with no `Origin` (Claude's backend, the CLI, curl) are let through. CORS headers are sent only to an allowed origin and never allow credentials.
- **Limits:** 120 POSTs a minute per caller; request bodies over 64 KB are refused; `ask_cerebro` has 10 messages a minute per caller and 120 an hour in total.
- `src/proxy.ts` leaves `/api/mcp` to this handler. Every other `/api` route keeps the credentialed marketing-site CORS.

## Settings (all optional)

| Variable | Effect |
| --- | --- |
| `MCP_BEARER_TOKEN` | When set, every request except the CORS preflight must send `Authorization: Bearer <token>`. Use it to take the endpoint private. |
| `MCP_ALLOWED_ORIGINS` | Extra browser origins, comma separated, for example `https://partner.example` |
| `MCP_CEREBRO_CHAT` | Set to `off` to remove `ask_cerebro` (it spends a paid model call) |
| `MCP_CEREBRO_HOURLY_LIMIT` | Total `ask_cerebro` messages an hour across all callers (default 120) |

## Try it

```bash
curl -s https://ypnus.com/api/mcp -H 'content-type: application/json' -H 'accept: application/json, text/event-stream' -H 'mcp-protocol-version: 2025-06-18' -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"check_zip_availability","arguments":{"zip":"93618"}}}'
```

## Not built yet

- Per-officer sign-in (OAuth) so an officer can use their own Cerebro from Claude.
- Stateful sessions with a server-to-client stream. Not needed by any tool today; the transport supports it if one is added.
- A shared rate-limit store. Limits are in memory, per Node process, like the rest of the app.

## Operating it on the production host

Three scripts in `scripts/mcp/`. Setup and cleanup edit `/etc/ypnusa/app.env` (root-only), keep a timestamped backup, restart `ypnusa.service`, wait for a healthy build and put the old file back if the site does not come up. They only touch their own `# BEGIN ypnusa-mcp` block.

| Script | Run as | What it does |
| --- | --- | --- |
| `setup.sh [--private] [--rotate] [--no-cerebro] [--hourly N] [--origins LIST] [--dry-run]` | root, on the host | Writes the MCP settings, restarts, checks health and the endpoint, prints how to connect Claude. `--private` makes a bearer token. |
| `cleanup.sh [--lockdown] [--prune-backups] [--dry-run]` | root, on the host | Removes the settings (back to the defaults). `--lockdown` closes the endpoint to everyone with a token nobody holds, without a redeploy. |
| `action.sh [--url U] [--token T] [--ask "msg"] [zip ...]` | anyone | Exercises the live endpoint: handshake, tool list, ZIP checks, nearby ZIP codes, GET and DELETE 405, CORS preflight. `--ask` also calls `ask_cerebro` (one paid model call). |

Needs `curl` and `python3` (and `openssl` for tokens). To remove the endpoint entirely, revert its pull request and let the release pipeline deploy that.
