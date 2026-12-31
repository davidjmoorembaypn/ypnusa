/**
 * The ZIP code card's own script. It runs inside the chat app, in a locked-down frame with no network
 * access: every check goes through the chat app back to this site's MCP server (`callServerTool`).
 *
 * After any change here, in card.html, card.css or data.ts, run `npm run build:zip-card`. That bundles
 * everything into html.generated.ts, which is what the server sends. A test fails if you forget.
 */
import { App } from "@modelcontextprotocol/ext-apps";
import { ZIP_EXCLUSIVITY_NOTE } from "@/lib/claim-copy";
import { ZIP_CARD_TOOL, zipCardSentence, zipCardView, zipPlaceLabel, type ZipCardAnswer } from "./data";

const CHECK_TIMEOUT_MS = 20_000;

const byId = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const form = byId<HTMLFormElement>("form");
const input = byId<HTMLInputElement>("zip");
const checkButton = byId<HTMLButtonElement>("check");
const problem = byId("problem");
const resultBox = byId("result");

const app = new App({ name: "YPN USA ZIP code checker", version: "1.0.0" });

/** Only the newest check may draw: an earlier, slower answer is dropped. */
let latest = 0;

/** Builds an element. Text always goes in as text, never as HTML. */
function el(tag: string, props: { className?: string; text?: string } = {}, ...children: Node[]): HTMLElement {
  const node = document.createElement(tag);
  if (props.className) node.className = props.className;
  if (props.text !== undefined) node.textContent = props.text;
  node.append(...children);
  return node;
}

function setBusy(busy: boolean): void {
  // aria-disabled, not disabled: a disabled button would drop the keyboard focus.
  checkButton.setAttribute("aria-disabled", String(busy));
  checkButton.textContent = busy ? "Checking…" : "Check ZIP code";
}

function showProblem(message: string | null): void {
  problem.textContent = message ?? "";
  problem.hidden = !message;
  if (message) input.setAttribute("aria-invalid", "true");
  else input.removeAttribute("aria-invalid");
}

function showResult(kind: "open" | "taken" | "failed" | null, ...children: Node[]): void {
  resultBox.className = kind ?? "";
  resultBox.replaceChildren(...children);
  resultBox.hidden = !kind;
}

/** A link the chat app opens for us. If it will not, the address is shown so it can be copied. */
function linkButton(label: string, url: string, primary = false): HTMLElement {
  const link = el("a", { className: primary ? "button primary" : "button", text: label }) as HTMLAnchorElement;
  link.href = url;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  link.addEventListener("click", async (event) => {
    event.preventDefault();
    const opened = await app.openLink({ url }).then((r) => !r.isError, () => false);
    if (opened) return;
    resultBox.querySelector(".address")?.remove();
    resultBox.append(el("p", { className: "address", text: url }));
  });
  return link;
}

function drawAnswer(answer: ZipCardAnswer & { zip: string }): void {
  const place = zipPlaceLabel(answer);
  const placeLine = place ? [el("p", { className: "place", text: place })] : [];

  if (answer.status === "open") {
    const actions = [
      ...(answer.links.plans ? [linkButton("Compare plans", answer.links.plans, true)] : []),
      ...(answer.links.startFree ? [linkButton("Explore Free ($0)", answer.links.startFree)] : []),
    ];
    showResult(
      "open",
      el("h2", { text: `${answer.zip} is open` }),
      ...placeLine,
      el("p", { className: "say", text: "No YPN USA loan officer holds this ZIP code right now." }),
      el("div", { className: "actions" }, ...actions),
      el("p", { className: "note", text: ZIP_EXCLUSIVITY_NOTE }),
    );
    return;
  }

  const rows = answer.nearby.map((n) => {
    const button = el("button", {}, el("span", { text: [n.zip, zipPlaceLabel(n)].filter(Boolean).join(" · ") }), el("span", { className: "far", text: `${n.miles} mi` })) as HTMLButtonElement;
    button.type = "button";
    button.setAttribute("aria-label", `Check ZIP code ${n.zip}${zipPlaceLabel(n) ? `, ${zipPlaceLabel(n)}` : ""}, ${n.miles} miles away`);
    button.addEventListener("click", () => {
      input.value = n.zip;
      input.focus();
      void check(n.zip);
    });
    return el("li", {}, button);
  });
  showResult(
    "taken",
    el("h2", { text: `${answer.zip} is taken` }),
    ...placeLine,
    el("p", { className: "say", text: "Another YPN USA loan officer holds this ZIP code." }),
    ...(rows.length ? [el("h3", { text: "Open ZIP codes nearby" }), el("ul", {}, ...rows)] : [el("p", { className: "say", text: "We found no open ZIP code close by. Try another one above." })]),
  );
}

function drawFailed(zip: string): void {
  const retry = el("button", { text: "Try again" }) as HTMLButtonElement;
  retry.type = "button";
  retry.addEventListener("click", () => {
    // The field may have been edited since: show the ZIP code that is really being checked.
    input.value = zip;
    input.focus();
    void check(zip);
  });
  showResult(
    "failed",
    el("h2", { text: "We couldn’t check that just now" }),
    el("p", { className: "say", text: "So we can’t say whether this ZIP code is open. Please try again in a moment." }),
    el("div", { className: "actions" }, retry),
  );
}

/** Draws a tool result. Returns the answer when there is one. */
function draw(result: Parameters<typeof zipCardView>[0], zip: string): ReturnType<typeof zipCardView> {
  const view = zipCardView(result);
  setBusy(false);
  showProblem(view.kind === "invalid" ? view.message : null);
  if (view.kind === "answer") drawAnswer(view.answer);
  else if (view.kind === "failed") drawFailed(zip);
  else showResult(null);
  return view;
}

async function check(raw: string): Promise<void> {
  const zip = raw.trim();
  if (!/^\d{5}(-\d{4})?$/.test(zip)) {
    latest += 1;
    setBusy(false);
    showResult(null);
    showProblem("Enter a 5-digit US ZIP code.");
    input.focus();
    return;
  }
  const mine = ++latest;
  showProblem(null);
  setBusy(true);
  const result = await app.callServerTool({ name: ZIP_CARD_TOOL, arguments: { zip: zip.slice(0, 5) } }, { timeout: CHECK_TIMEOUT_MS }).catch(() => null);
  if (mine !== latest) return;
  const view = draw(result, zip);
  // Lets the conversation know what the person just looked up. A chat app may not support it; that is fine.
  if (view.kind === "answer" && app.getHostCapabilities()?.updateModelContext) {
    await app.updateModelContext({ content: [{ type: "text", text: `Checked on the ZIP code card: ${zipCardSentence(view.answer)}` }] }).catch(() => undefined);
  }
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  if (checkButton.getAttribute("aria-disabled") === "true") return;
  void check(input.value);
});
input.addEventListener("input", () => showProblem(null));

const givenZip = (args: Record<string, unknown> | undefined) => (typeof args?.zip === "string" ? args.zip.trim() : "");

app.ontoolinput = ({ arguments: args }) => {
  const zip = givenZip(args);
  if (!zip || latest > 0) return;
  input.value = zip.slice(0, 10);
  setBusy(true);
};
app.ontoolresult = (result) => {
  // The person may already have checked something else; their own check wins.
  if (latest > 0) return;
  const stored = zipCardView(result);
  if (stored.kind === "answer") input.value = stored.answer.zip;
  // An old conversation reopened: the stored answer may no longer be true, so it is never shown.
  if (stored.kind === "answer" && stored.stale) void check(stored.answer.zip);
  else draw(result, input.value);
};
app.ontoolcancelled = () => {
  if (latest === 0) setBusy(false);
};

function applyInsets(): void {
  const insets = app.getHostContext()?.safeAreaInsets;
  if (insets) document.body.style.padding = `${insets.top}px ${insets.right}px ${insets.bottom}px ${insets.left}px`;
}
app.onhostcontextchanged = applyInsets;

app.connect().then(applyInsets, () => {
  showResult("failed", el("p", { className: "say", text: "This card could not connect to the chat. You can check a ZIP code at ypnus.com/check-zip." }));
});
