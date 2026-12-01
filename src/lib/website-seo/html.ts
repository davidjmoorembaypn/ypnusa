/**
 * Small, dependency-free HTML readers for the website SEO checker. They are tolerant of messy
 * markup (any attribute order, single or double quotes, upper case) and never execute anything.
 */

const ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  ndash: "–",
  mdash: "—",
  rsquo: "’",
  lsquo: "‘",
  rdquo: "”",
  ldquo: "“",
  hellip: "…",
  reg: "®",
  copy: "©",
  trade: "™",
};

export function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, code: string) => {
    if (code[0] === "#") {
      const n = code[1] === "x" || code[1] === "X" ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : match;
    }
    return ENTITIES[code.toLowerCase()] ?? match;
  });
}

export function cleanSpace(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

/** Removes comments, scripts, styles, noscript and template blocks. */
export function stripNonContent(html: string): string {
  return html
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<script\b[\s\S]*?<\/script\s*>/gi, " ")
    .replace(/<style\b[\s\S]*?<\/style\s*>/gi, " ")
    .replace(/<noscript\b[\s\S]*?<\/noscript\s*>/gi, " ")
    .replace(/<template\b[\s\S]*?<\/template\s*>/gi, " ")
    .replace(/<svg\b[\s\S]*?<\/svg\s*>/gi, " ");
}

/** Visible text of a fragment. */
export function textOf(html: string): string {
  return cleanSpace(decodeEntities(stripNonContent(html).replace(/<[^>]+>/g, " ")));
}

/** Parses the attributes of one start tag, e.g. `<meta name="x" content='y'>`. Keys are lower case. */
export function parseAttributes(tag: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const inner = tag.replace(/^<\s*[a-z0-9-]+/i, "").replace(/\/?\s*>$/, "");
  const re = /([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(inner))) {
    const key = m[1].toLowerCase();
    if (key in attrs) continue;
    attrs[key] = decodeEntities(m[2] ?? m[3] ?? m[4] ?? "");
  }
  return attrs;
}

/** Every start tag with this name, with its attributes. */
export function findTags(html: string, name: string): Record<string, string>[] {
  const re = new RegExp(`<${name}\\b[^>]*>`, "gi");
  return (html.match(re) ?? []).map(parseAttributes);
}

/** Inner HTML of every element with this name (non-nested). */
export function findElements(html: string, name: string): { attrs: Record<string, string>; inner: string }[] {
  const re = new RegExp(`(<${name}\\b[^>]*>)([\\s\\S]*?)<\\/${name}\\s*>`, "gi");
  const out: { attrs: Record<string, string>; inner: string }[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) out.push({ attrs: parseAttributes(m[1]), inner: m[2] });
  return out;
}

export function metaContent(html: string, key: string): string | undefined {
  const lower = key.toLowerCase();
  for (const attrs of findTags(html, "meta")) {
    const n = (attrs.name ?? attrs.property ?? attrs["http-equiv"] ?? "").toLowerCase();
    if (n === lower) return cleanSpace(attrs.content ?? "");
  }
  return undefined;
}

/** Every JSON-LD block that parses, flattened through @graph and arrays. */
export function jsonLdNodes(html: string): Record<string, unknown>[] {
  const nodes: Record<string, unknown>[] = [];
  for (const el of findElements(html, "script")) {
    if (!/ld\+json/i.test(el.attrs.type ?? "")) continue;
    let parsed: unknown;
    try {
      parsed = JSON.parse(el.inner.trim().replace(/^<!\[CDATA\[|\]\]>$/g, ""));
    } catch {
      continue;
    }
    const stack: unknown[] = [parsed];
    while (stack.length) {
      const item = stack.pop();
      if (Array.isArray(item)) {
        stack.push(...item);
      } else if (item && typeof item === "object") {
        const record = item as Record<string, unknown>;
        nodes.push(record);
        if (Array.isArray(record["@graph"])) stack.push(...(record["@graph"] as unknown[]));
      }
    }
  }
  return nodes;
}

export function schemaTypes(node: Record<string, unknown>): string[] {
  const t = node["@type"];
  if (typeof t === "string") return [t];
  if (Array.isArray(t)) return t.filter((x): x is string => typeof x === "string");
  return [];
}
