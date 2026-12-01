/** Which "Fix it for me" each website check offers. Shared by the server and the dashboard. */

export type FixKind = "title" | "description" | "h1" | "intro" | "faq" | "schema" | "footer" | "phone";

/** Which fix each check offers. */
export const FIX_FOR_CHECK: Record<string, FixKind> = {
  title: "title",
  description: "description",
  h1: "h1",
  "local-keywords": "intro",
  content: "intro",
  faq: "faq",
  schema: "schema",
  nmls: "footer",
  "equal-housing": "footer",
  phone: "phone",
};

/** Fix kinds included in the Free plan, as a sample. */
export const FREE_FIX_KINDS: ReadonlySet<FixKind> = new Set(["title", "description"]);

