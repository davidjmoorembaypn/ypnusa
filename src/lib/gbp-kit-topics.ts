/** Post topics for the Google Business Profile kit. Kept apart from gbp-kit.ts so the browser form can import it without server code. */
export const GBP_POST_TOPICS = [
  { id: "first_time_buyer", label: "First-time buyer tip" },
  { id: "pre_approval", label: "Why get pre-approved first" },
  { id: "fha_va", label: "FHA or VA basics" },
  { id: "refinance", label: "When a refinance is worth a look" },
  { id: "local_market", label: "Something local (you describe it)" },
  { id: "thank_you", label: "Thank a client or partner (no names)" },
] as const;
export type GbpPostTopic = (typeof GBP_POST_TOPICS)[number]["id"];
