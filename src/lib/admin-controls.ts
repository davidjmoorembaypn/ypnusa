import { MAX_ADMIN_AUDIT } from "@/lib/admin-accounts";
import { checkOwnerStyle } from "@/lib/ai/owner-style";
import { checkMarketingCompliance } from "@/lib/ai/marketing-compliance";
import { PROBATE_PATH } from "@/content/probate-guide";
import { DEMO_SCENARIOS, type DemoScenario } from "@/lib/demo-scenarios";
import { StoreNotDurableError, readDb, writeDb, writeDbDurably } from "@/lib/db";
import { FEATURE_FLAGS, type FeatureFlagId } from "@/lib/feature-flags";
import { generateId } from "@/lib/id";
import { SPONSOR_PLANS } from "@/content/advertise";
import { isValidEmail } from "@/lib/validation";
import type { AdminAuditRecord, AdminControlsState, DbShape, SiteBannerRecord, SponsorListingRecord } from "@/lib/types";

/**
 * The owner's site controls (/admin): sponsor listings, Cerebro's tone and demo buttons, the
 * site-wide banner and the on/off switches. Saved in the app's data file, so a change is live
 * without a release. Every change and its audit entry are one durable save: there is never a
 * change without a record of who made it.
 *
 * Callers must have checked requireAdminSession first; nothing here knows who is asking.
 */

export type ControlResult = { ok: true; message: string } | { ok: false; message: string };
const no = (message: string): ControlResult => ({ ok: false, message });

export const NOT_SAVED = "Nothing was changed: the change couldn't be saved. Try again in a minute.";

export function cleanText(value: unknown, max: number): string {
  return String(value ?? "")
    .replace(/[\u0000-\u001f\u007f<>]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

/** Adds one entry to the audit log inside a save that is already running. */
export function pushControlAudit(db: DbShape, actorEmail: string, action: AdminAuditRecord["action"], target: string, detail: string, at: string): string {
  const id = generateId("audit");
  db.adminAudit.push({ id, at, actorEmail, action, accountId: "", accountEmail: "", target, detail: detail.slice(0, 1000) });
  if (db.adminAudit.length > MAX_ADMIN_AUDIT) db.adminAudit.splice(0, db.adminAudit.length - MAX_ADMIN_AUDIT);
  return id;
}

/** Records an owner change that another module saves itself (a headline, a ZIP code lock). Throws when it can't be saved. */
export function recordControlAudit(actorEmail: string, action: AdminAuditRecord["action"], target: string, detail: string): string {
  let id = "";
  writeDbDurably((db) => {
    id = pushControlAudit(db, actorEmail, action, target, detail, new Date().toISOString());
  });
  return id;
}

export function listControlAudit(limit = 200, db: DbShape = readDb()): AdminAuditRecord[] {
  return [...db.adminAudit].reverse().slice(0, limit);
}

/** One change plus its audit entry. On a failed disk write both are put back, then NOT_SAVED is returned. */
function change(
  actorEmail: string,
  action: AdminAuditRecord["action"],
  target: string,
  okMessage: string,
  mutate: (controls: AdminControlsState) => { detail: string } | { refuse: string },
): ControlResult {
  let result: ControlResult = no("Nothing to change.");
  let before: AdminControlsState | null = null;
  let auditId: string | null = null;
  try {
    writeDbDurably((db) => {
      before = structuredClone(db.adminControls);
      const outcome = mutate(db.adminControls);
      if ("refuse" in outcome) {
        db.adminControls = before;
        result = no(outcome.refuse);
        return;
      }
      auditId = pushControlAudit(db, actorEmail, action, target, outcome.detail, new Date().toISOString());
      result = { ok: true, message: okMessage };
    });
  } catch (error) {
    if (!(error instanceof StoreNotDurableError)) throw error;
    writeDb((db) => {
      if (before) db.adminControls = before;
      db.adminAudit = db.adminAudit.filter((entry) => entry.id !== auditId);
    });
    return no(NOT_SAVED);
  }
  return result;
}

/** Public pages must never fail because the data file can't be read: they fall back to the defaults. */
function controls(): AdminControlsState | null {
  try {
    return readDb().adminControls;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------- ZIP code notes

export const MAX_NOTE = 300;

export function zipNote(zip: string): { priority: boolean; note: string } {
  const found = controls()?.zipNotes.find((item) => item.zip === zip);
  return { priority: found?.priority ?? false, note: found?.note ?? "" };
}

export function priorityZips(): { zip: string; note: string }[] {
  return (controls()?.zipNotes ?? []).filter((item) => item.priority).map(({ zip, note }) => ({ zip, note }));
}

/** Private to /admin: a priority mark never appears on the public site. */
export function saveZipNote(actorEmail: string, zip: string, priority: boolean, rawNote: unknown): ControlResult {
  const note = cleanText(rawNote, MAX_NOTE);
  return change(actorEmail, "zip_note", zip, `Saved for ${zip}. Only you can see it.`, (state) => {
    state.zipNotes = state.zipNotes.filter((item) => item.zip !== zip);
    if (priority || note) state.zipNotes.push({ zip, priority, note });
    return { detail: `priority ${priority ? "on" : "off"}${note ? `, note: ${note}` : ""}` };
  });
}

// ---------------------------------------------------------------- Sponsor listings

export const SPONSOR_PAGE = PROBATE_PATH;
export const MAX_SPONSORS = 20;
/** Applications from /advertise that can wait at once, so a flood can't fill the data file. */
export const MAX_SPONSOR_APPLICATIONS = 50;

/** https only, with a real host name. Returns the cleaned address or null. */
export function cleanWebsite(raw: unknown): string | null {
  try {
    const url = new URL(String(raw ?? "").trim());
    if (url.protocol !== "https:" || url.username || url.password || !/^[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(url.hostname)) return null;
    return url.href.length <= 300 ? url.href : null;
  } catch {
    return null;
  }
}

const STATES = new Set(
  "AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY PR".split(" "),
);

export type SponsorInput = Record<"id" | "firmName" | "attorneyName" | "officeCity" | "officeState" | "website" | "blurb", unknown> & { area?: unknown; exclusive?: boolean };

type SponsorFields = Pick<SponsorListingRecord, "firmName" | "attorneyName" | "officeCity" | "officeState" | "website" | "blurb" | "area" | "exclusive">;

/** The same checks for a listing the owner types and one a firm sends in. A string is the problem. */
function sponsorFields(input: SponsorInput): SponsorFields | string {
  const firmName = cleanText(input.firmName, 120);
  const attorneyName = cleanText(input.attorneyName, 120);
  const officeCity = cleanText(input.officeCity, 80);
  const officeState = cleanText(input.officeState, 2).toUpperCase();
  const website = cleanWebsite(input.website);
  const blurb = cleanText(input.blurb, 200);
  const area = cleanText(input.area, 100);
  if (firmName.length < 2) return "Enter the law firm's name.";
  if (attorneyName.length < 3) return "Enter the name of the attorney responsible for this ad.";
  if (officeCity.length < 2 || !STATES.has(officeState)) return "Enter the office city and a two-letter state, like CA.";
  if (!website) return "Enter the firm's full website address, starting with https://.";
  const problems = checkMarketingCompliance({ fields: { "Firm name": firmName, Description: blurb, Area: area } });
  if (problems.length) return problems.join(" ");
  return { firmName, attorneyName, officeCity, officeState, website, blurb, area, exclusive: Boolean(input.exclusive && area) };
}

/** The other active listing that stops this one from going live: one of them bought the area to itself. */
function areaConflict(sponsors: SponsorListingRecord[], target: Pick<SponsorListingRecord, "id" | "area" | "exclusive">): string | null {
  const key = target.area?.toLowerCase();
  if (!key) return null;
  return sponsors.find((item) => item.id !== target.id && item.active && item.area?.toLowerCase() === key && (item.exclusive || target.exclusive))?.firmName ?? null;
}

export type SponsorApplicationInput = SponsorInput & Record<"plan" | "barNumber" | "barState" | "contactEmail" | "contactPhone", unknown> & { confirmed: boolean };

/**
 * A law firm's application from the public /advertise form. It waits as "pending": nothing about
 * it is public until the owner approves it. Not an owner change, so it is not in the change log.
 * `saved` is false for a repeat of an application already waiting, so it isn't emailed twice.
 */
export function submitSponsorApplication(input: SponsorApplicationInput): ControlResult & { saved: boolean } {
  const refuse = (message: string) => ({ ...no(message), saved: false });
  const fields = sponsorFields({ ...input, id: "" });
  if (typeof fields === "string") return refuse(fields);
  const plan = SPONSOR_PLANS.find((item) => item.name === input.plan);
  const barNumber = cleanText(input.barNumber, 30);
  const barState = cleanText(input.barState, 2).toUpperCase();
  const contactEmail = cleanText(input.contactEmail, 160).toLowerCase();
  const contactPhone = cleanText(input.contactPhone, 30);
  if (!plan) return refuse("Pick a placement.");
  if (!fields.area) return refuse("Enter the county or metro you want.");
  if (!/^[A-Za-z0-9 .-]{2,30}$/.test(barNumber) || !STATES.has(barState)) return refuse("Enter the attorney's state bar number and its two-letter state.");
  if (!isValidEmail(contactEmail)) return refuse("Enter a valid contact email address.");
  if (contactPhone.replace(/\D/g, "").length < 10) return refuse("Enter a contact phone number with its area code.");
  if (!input.confirmed) return refuse("Tick the box to confirm your firm supplies and approves its own ad copy.");
  const now = new Date().toISOString();
  const id = generateId("sponsor");
  let saved = false;
  let full = false;
  try {
    writeDbDurably((db) => {
      const waiting = db.adminControls.sponsors.filter((item) => item.pending);
      if (waiting.some((item) => item.website === fields.website && item.application?.contactEmail === contactEmail)) return;
      full = waiting.length >= MAX_SPONSOR_APPLICATIONS;
      if (full) return;
      saved = true;
      db.adminControls.sponsors.push({
        id,
        active: false,
        createdAt: now,
        ...fields,
        exclusive: plan.exclusive,
        pending: true,
        application: { submittedAt: now, plan: plan.name, barNumber, barState, contactEmail, contactPhone, confirmedAdRulesAt: now },
      });
    });
  } catch (error) {
    if (!(error instanceof StoreNotDurableError)) throw error;
    writeDb((db) => {
      db.adminControls.sponsors = db.adminControls.sponsors.filter((item) => item.id !== id);
    });
    return refuse("Your application couldn't be saved. Please try again in a minute.");
  }
  if (full) return refuse("We can't take more applications right now. Please email us instead.");
  return { ok: true, message: "Application received. We review every firm before anything is published, and we'll email you.", saved };
}

export function saveSponsor(actorEmail: string, input: SponsorInput): ControlResult {
  const id = cleanText(input.id, 60);
  const fields = sponsorFields(input);
  if (typeof fields === "string") return no(fields);
  const { firmName, attorneyName, officeCity, officeState, website } = fields;
  return change(actorEmail, "sponsor", firmName, "Sponsor listing saved.", (state) => {
    const existing = state.sponsors.find((item) => item.id === id);
    if (id && !existing) return { refuse: "That listing doesn't exist any more." };
    if (existing) {
      const was = `${existing.firmName}, ${existing.attorneyName}, ${existing.officeCity} ${existing.officeState}, ${existing.website}`;
      const conflict = existing.active ? areaConflict(state.sponsors, { ...existing, ...fields }) : null;
      if (conflict) return { refuse: `${conflict} is already live for that area, and one of the two is sold as the only firm there.` };
      Object.assign(existing, fields);
      return { detail: `edited. Before: ${was}` };
    }
    if (state.sponsors.filter((item) => !item.pending).length >= MAX_SPONSORS) return { refuse: `There are already ${MAX_SPONSORS} listings. Remove one first.` };
    // New listings start paused, so the owner sees the finished card before the public does.
    state.sponsors.push({ id: generateId("sponsor"), active: false, createdAt: new Date().toISOString(), ...fields });
    return { detail: `added (paused): ${attorneyName}, ${officeCity} ${officeState}, ${website}` };
  });
}

export function updateSponsor(actorEmail: string, id: string, step: "activate" | "pause" | "up" | "down" | "remove"): ControlResult {
  const name = controls()?.sponsors.find((item) => item.id === id)?.firmName ?? "listing";
  return change(actorEmail, "sponsor", name, "Sponsor listings updated.", (state) => {
    const index = state.sponsors.findIndex((item) => item.id === id);
    if (index < 0) return { refuse: "That listing doesn't exist any more." };
    if (step === "activate") {
      const sponsor = state.sponsors[index];
      const conflict = areaConflict(state.sponsors, sponsor);
      if (conflict) return { refuse: `${conflict} is already live for ${sponsor.area}, and one of the two is sold as the only firm there. Pause it first.` };
      sponsor.active = true;
      delete sponsor.pending;
    } else if (step === "pause") state.sponsors[index].active = false;
    else if (step === "remove") state.sponsors.splice(index, 1);
    else {
      const to = step === "up" ? index - 1 : index + 1;
      if (to < 0 || to >= state.sponsors.length) return { refuse: "It's already at that end of the list." };
      const [moved] = state.sponsors.splice(index, 1);
      state.sponsors.splice(to, 0, moved);
    }
    return { detail: { activate: "switched on", pause: "paused", remove: "removed", up: "moved up", down: "moved down" }[step] };
  });
}

/** Active listings in the owner's order, for the public guide. */
export function activeSponsors(): SponsorListingRecord[] {
  return (controls()?.sponsors ?? []).filter((item) => item.active && !item.pending);
}

// ---------------------------------------------------------------- Cerebro

export function saveOwnerStyle(actorEmail: string, raw: unknown): ControlResult {
  const style = String(raw ?? "").replace(/\r\n/g, "\n").replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, " ").trim();
  const problems = checkOwnerStyle(style);
  if (problems.length) return no(problems.join(" "));
  return change(actorEmail, "cerebro_settings", "tone", style ? "Cerebro will use this tone from the next message." : "Tone notes cleared. Cerebro is back to its standard voice.", (state) => {
    const was = state.ownerStyle;
    if (was === style) return { refuse: "That's already the saved tone." };
    state.ownerStyle = style;
    return { detail: `now: ${style || "(none)"} | before: ${was || "(none)"}` };
  });
}

/** The homepage demo buttons: the built-in ones with the owner's wording laid over them. */
export function demoScenarios(): DemoScenario[] {
  const edits = controls()?.demoScenarios ?? [];
  return DEMO_SCENARIOS.flatMap((base) => {
    const edit = edits.find((item) => item.id === base.id);
    if (!edit) return [base];
    if (edit.hidden) return [];
    // The canned sample answers the built-in question. With a new question it would not fit, so it is dropped.
    return [{ ...base, label: edit.label, opener: edit.opener, sample: edit.opener === base.opener ? base.sample : undefined }];
  });
}

export function saveDemoScenario(actorEmail: string, id: string, input: { label: unknown; opener: unknown; hidden: boolean; reset?: boolean }): ControlResult {
  const base = DEMO_SCENARIOS.find((item) => item.id === id);
  if (!base) return no("That demo button doesn't exist.");
  const label = cleanText(input.label, 40);
  const opener = cleanText(input.opener, 400);
  if (!input.reset) {
    if (label.length < 3) return no("Give the button a name of at least 3 characters.");
    if (opener.length < 15) return no("Write the borrower's question in at least 15 characters.");
    const problems = checkMarketingCompliance({ fields: { "Button name": label, Question: opener } });
    if (problems.length) return no(problems.join(" "));
  }
  return change(actorEmail, "cerebro_settings", `demo button ${id}`, input.reset ? "Back to the original demo button." : "Demo button saved.", (state) => {
    state.demoScenarios = state.demoScenarios.filter((item) => item.id !== id);
    if (!input.reset) state.demoScenarios.push({ id, label, opener, hidden: input.hidden });
    return { detail: input.reset ? "reset to the original" : `${input.hidden ? "hidden; " : ""}"${label}": ${opener}` };
  });
}

export function demoScenarioEdit(id: string): { label: string; opener: string; hidden: boolean; edited: boolean } {
  const base = DEMO_SCENARIOS.find((item) => item.id === id);
  const edit = controls()?.demoScenarios.find((item) => item.id === id);
  return { label: edit?.label ?? base?.label ?? "", opener: edit?.opener ?? base?.opener ?? "", hidden: edit?.hidden ?? false, edited: Boolean(edit) };
}

// ---------------------------------------------------------------- Banner and switches

export const BANNER_KINDS = { notice: "Notice", promo: "Promotion", maintenance: "Maintenance" } as const;

export function bannerSettings(): SiteBannerRecord | null {
  return controls()?.banner ?? null;
}

/** The banner visitors should see now, or null. */
export function activeBanner(now: number = Date.now()): SiteBannerRecord | null {
  const banner = bannerSettings();
  if (!banner?.on || !banner.text) return null;
  return banner.endsAt && Date.parse(banner.endsAt) <= now ? null : banner;
}

export function saveBanner(
  actorEmail: string,
  input: { on: boolean; kind: unknown; text: unknown; linkLabel: unknown; linkHref: unknown; endsOn: unknown },
): ControlResult {
  const text = cleanText(input.text, 200);
  const linkLabel = cleanText(input.linkLabel, 40);
  const rawHref = String(input.linkHref ?? "").trim();
  const linkHref = !rawHref ? "" : /^\/(?![/\\])[^\s\\<>"]{0,200}$/.test(rawHref) ? rawHref : (cleanWebsite(rawHref) ?? null);
  const kind = Object.hasOwn(BANNER_KINDS, String(input.kind)) ? (String(input.kind) as SiteBannerRecord["kind"]) : "notice";
  const endsOn = String(input.endsOn ?? "").trim();
  if (input.on && text.length < 8) return no("Write the banner message first (at least 8 characters).");
  if (linkHref === null) return no("The link must be a page on this site, like /pricing, or a full https:// address.");
  if (Boolean(linkLabel) !== Boolean(linkHref)) return no("A link needs both its words and its address.");
  if (endsOn && !/^\d{4}-\d{2}-\d{2}$/.test(endsOn)) return no("Pick the end date again.");
  // The end of that day in California, where the owner is.
  const endsAt = endsOn ? new Date(`${endsOn}T23:59:59-08:00`) : null;
  if (endsAt && (Number.isNaN(endsAt.getTime()) || (input.on && endsAt.getTime() <= Date.now()))) return no("Pick an end date that hasn't passed.");
  const problems = checkMarketingCompliance({ fields: { Banner: text, "Link words": linkLabel } });
  if (problems.length) return no(problems.join(" "));
  return change(actorEmail, "announcement", "site banner", input.on ? "The banner is live. Every page shows it within about 5 minutes." : "The banner is off.", (state) => {
    const was = state.banner;
    state.banner = { on: input.on, kind, text, linkLabel, linkHref, ...(endsAt ? { endsAt: endsAt.toISOString() } : {}) };
    return { detail: `${input.on ? "on" : "off"}, ${kind}: ${text || "(empty)"}${endsOn ? `, until ${endsOn}` : ""} | before: ${was ? `${was.on ? "on" : "off"}, ${was.text}` : "(none)"}` };
  });
}

export function setFeatureFlag(actorEmail: string, id: string, on: boolean): ControlResult {
  const flag = FEATURE_FLAGS.find((item) => item.id === id);
  if (!flag) return no("That switch doesn't exist.");
  return change(actorEmail, "feature_flag", flag.name, `${flag.name} is ${on ? "on" : "off"}.`, (state) => {
    state.flagsOff = state.flagsOff.filter((item) => item !== flag.id);
    if (!on) state.flagsOff.push(flag.id as FeatureFlagId);
    return { detail: on ? "switched on" : "switched off" };
  });
}
