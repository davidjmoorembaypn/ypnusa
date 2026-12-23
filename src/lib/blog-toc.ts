/**
 * "On this page" jump links for every blog post. Imported posts have headings without ids, so this
 * adds one to each section heading of the rendered body and lists them. Existing ids are kept,
 * because links elsewhere may already point at them.
 */
export interface TocEntry {
  id: string;
  text: string;
}

/** Fewer sections than this and a list of jump links is noise. */
const MIN_ENTRIES = 3;

/** Ids the page template itself uses around the body (src/app/blog/[slug]/page.tsx). */
const RESERVED_IDS = ["main-content", "toc-heading", "pillar-children-heading", "post-faq-heading", "related-heading"];

/** A leftover call-to-action heading in imported posts, not a section of the article. */
const NOT_A_SECTION = new Set(["sec-conversion"]);

const ENTITIES: Readonly<Record<string, string>> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", mdash: "—", ndash: "–",
  rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", hellip: "…",
};

function headingText(html: string): string {
  return html
    .replace(/<[^>]+>/g, "")
    .replace(/&(?:#(\d+)|#x([0-9a-f]+)|([a-z]+));/gi, (whole, dec?: string, hex?: string, name?: string) => {
      if (dec) return String.fromCodePoint(Number(dec));
      if (hex) return String.fromCodePoint(parseInt(hex, 16));
      return ENTITIES[(name ?? "").toLowerCase()] ?? whole;
    })
    .replace(/\s+/g, " ")
    .trim();
}

function slugify(text: string): string {
  const slug = text
    .toLowerCase()
    .replace(/['’‘]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .slice(0, 60)
    .replace(/^-+|-+$/g, "");
  return slug || "section";
}

/** The body with an id on every section heading, and the jump links to show above it. */
export function withSectionAnchors(html: string): { html: string; toc: TocEntry[] } {
  const used = new Set<string>([...RESERVED_IDS, ...[...html.matchAll(/\sid=["']([^"']+)["']/gi)].map((m) => m[1])]);
  const toc: TocEntry[] = [];
  const out = html.replace(/<h2\b([^>]*)>([\s\S]*?)<\/h2>/gi, (whole, attrs: string, inner: string) => {
    const text = headingText(inner);
    // Inline-styled headings are the titles of call-to-action boxes in imported posts.
    // "Home > Resources > ..." is a breadcrumb trail that one imported post carries as a heading.
    if (!text || /\sstyle=/i.test(attrs) || /^Home\s*[>»]/.test(text)) return whole;
    const existing = /\sid=["']([^"']+)["']/i.exec(attrs)?.[1];
    if (existing) {
      if (!NOT_A_SECTION.has(existing)) toc.push({ id: existing, text });
      return whole;
    }
    const base = slugify(text);
    let id = base;
    for (let n = 2; used.has(id); n++) id = `${base}-${n}`;
    used.add(id);
    toc.push({ id, text });
    return `<h2 id="${id}"${attrs}>${inner}</h2>`;
  });
  return { html: out, toc: toc.length >= MIN_ENTRIES ? toc : [] };
}
