export const ADVERTISE_PATH = "/advertise";
export const ADVERTISE_TITLE = "Advertise With YPN USA | Probate & Legal Directory Media Kit";
export const ADVERTISE_DESCRIPTION =
  "Reach families navigating probate real estate and inherited home transfers. Flat-rate sponsored directory placements for probate and estate attorneys.";

/** The owner's required wording. Compliance text: do not reword without the owner's approval. */
export const ADVERTISE_DISCLOSURE =
  "Flat-rate advertising space only. YPN USA (YPN Inc.) is a digital publisher and mortgage marketing technology platform—not a lawyer referral service, law firm, or lender. YPN USA never recommends or endorses any attorney, never matches consumers to specific counsel, and never accepts referral fees or percentages of legal fees.";

/**
 * What a firm can apply for. `exclusive` is enforced at /admin/sponsors: while such a listing is
 * live, no other listing for the same area can be. Prices are set by the owner in writing; add
 * them here once the owner has decided them, and never invent one.
 */
export const SPONSOR_PLANS = [
  {
    name: "County Probate Guide Spotlight",
    exclusive: false,
    summary: "One listing on our probate and inherited-home guide, labeled with your county.",
    points: ["One county named on your card", "Other firms can advertise for the same county", "Can also run on a county probate page if we publish one for your county"],
  },
  {
    name: "Regional Metro Sponsorship",
    exclusive: true,
    summary: "The only law firm listed for your county or metro, such as Tulare County / Visalia or Fresno County / Fresno.",
    points: ["One county or metro named on your card", "No other firm is listed for that area while your listing runs", "Subject to the area being open when you apply"],
  },
  {
    name: "Multi-County or Statewide Placement",
    exclusive: false,
    summary: "One listing that names several counties, or a whole state where your attorneys are licensed.",
    points: ["Several counties or one state named on your card", "Can also run on state probate guides if we publish them", "Areas agreed in writing"],
  },
] as const;

export const AREA_CHOICES = ["Tulare County / Visalia / Dinuba", "Fresno County / Fresno / Clovis"] as const;

export const SAMPLE_SPONSOR = {
  firmName: "Sample Law Firm, APC",
  attorneyName: "Attorney Name Here",
  officeCity: "Visalia",
  officeState: "CA",
  website: "",
  blurb: "Probate, trust administration and inherited property matters.",
  area: "Tulare County / Visalia / Dinuba",
};

export const ADVERTISE_FAQS: ReadonlyArray<{ q: string; a: string }> = [
  { q: "How is the price set?", a: "You pay a flat monthly rate, quoted in writing before anything runs. It never depends on how many people call you, hire you or click your link." },
  { q: "Do you charge per lead or take a share of fees?", a: "No. We don't charge per lead, per client or per case, and we never take a referral fee or a share of a legal fee." },
  { q: "Where will my listing appear?", a: "In the block labeled “Advertisement — Sponsored Directory Listings” on our guide to probate mortgages and inherited homes. If we publish county or state probate guides, we can agree in writing to run it there too." },
  { q: "Do you send people to my firm?", a: "No. We don't match anyone with an attorney or suggest which firm to choose. Readers see the listings and decide for themselves." },
  { q: "Who is responsible for what the ad says?", a: "Your firm is. You supply and approve the wording and confirm it follows the advertising rules of every state where you practice. We can refuse or remove any listing." },
  { q: "How many people will see it?", a: "We don't publish traffic figures or promise views, calls or clients. Ask us for current numbers when you apply." },
];
