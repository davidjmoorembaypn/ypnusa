/**
 * Removes the repeated template text the WordPress export pasted into many posts (Dec 26 2026).
 *
 * 55 live posts and three top-level pages carried the same ~1,150-word block
 * ("Why this matters for mortgage loan officers right now", "The MLO production problem this
 * article helps solve", "30-day implementation checklist" and so on) with only the post title
 * swapped in. On many posts it was half of the page. Near-identical text across dozens of pages is
 * what Google calls scaled content, and it hides the part of each post that is worth reading.
 *
 * Blocks in the same wrapper that hold text written for their own post are kept: only a block with
 * TEMPLATE_MARKER in it is removed. The compliance line at the end of the block stays on the page.
 */

/** A heading that only the copied block has. */
export const TEMPLATE_MARKER = "The MLO production problem this article helps solve";

const BLOCK_OPEN = '<div class="ypnus-depth-expand">';
const COMPLIANCE = /<p class="ypnus-depth-compliance">[\s\S]*?<\/p>/;
/** The version comment WordPress left in front of the block, on its own or in an empty paragraph. */
const VERSION_COMMENT = /(?:<p>\s*)?<!--\s*ypnus-depth-v\d+\s*-->(?:\s*<\/p>)?\s*$/;
/** A numbered "3. Conversion Tech Stack & Next Steps" heading with nothing under it but a contact button (the page has its own next step). */
const ORPHAN_HEADING =
  /<h2 id="sec-conversion">\s*3\. Conversion Tech Stack (?:&#0?38;|&amp;|&) Next Steps\s*<\/h2>\s*(?:<div class="wp-block-buttons[^>]*>\s*<div class="wp-block-button[^>]*>\s*<a [^>]*>Scale Your Pipeline Today[^<]*<\/a>\s*<\/div>\s*<\/div>\s*)?/g;

/** True when the copied heading is in the text. A few posts wrap "MLO" in a tag, so tags are ignored. */
export function hasTemplateMarker(html: string): boolean {
  return html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").includes(TEMPLATE_MARKER);
}

/** Index just past the </div> that closes the div starting at `start`, or -1 when it never closes. */
function endOfDiv(html: string, start: number): number {
  const tags = /<(\/?)div\b[^>]*>/g;
  tags.lastIndex = start;
  let depth = 0;
  for (let tag = tags.exec(html); tag; tag = tags.exec(html)) {
    depth += tag[1] ? -1 : 1;
    if (depth === 0) return tag.index + tag[0].length;
  }
  return -1;
}

/** Body HTML without the copied template block. Returns the same string when there is none. */
export function stripTemplateFiller(html: string): string {
  let out = html;
  let from = 0;
  for (;;) {
    const start = out.indexOf(BLOCK_OPEN, from);
    if (start === -1) break;
    const end = endOfDiv(out, start);
    if (end === -1) break;
    const block = out.slice(start, end);
    if (!hasTemplateMarker(block)) {
      from = end;
      continue;
    }
    const before = out.slice(0, start).replace(VERSION_COMMENT, "");
    const compliance = block.match(COMPLIANCE)?.[0] ?? "";
    out = before + compliance + out.slice(end);
    from = before.length + compliance.length;
  }
  return out.replace(ORPHAN_HEADING, "");
}

/** Reading time at 220 words a minute, never under one minute. */
export function readingMinutes(html: string): number {
  const words = html.replace(/<(script|style)\b[\s\S]*?<\/\1>/g, " ").replace(/<[^>]+>/g, " ").split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 220));
}
