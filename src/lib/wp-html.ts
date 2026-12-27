/**
 * Render-time cleanup for HTML migrated from ypnus.com's WordPress
 * (src/content/wp-import/*.json). The stored JSON stays as exported; these
 * helpers fix what the export carried over so the rendered page doesn't:
 *   - send every internal link through a 308 (trailing slashes, absolute
 *     ypnus.com / app.ypnus.com URLs, retired WordPress paths),
 *   - reference WordPress-only endpoints (pingback, xmlrpc, /feed/),
 *   - show a broken banner image, or load relative style.css / script.js that 404,
 *   - ship zero or several <h1>s.
 */

import { zipCodeCopyHtml } from "@/lib/zip-copy";
import mediaManifest from "@/content/wp-import/media-manifest.json";
import postsData from "@/content/wp-import/posts.json";
import redirectsData from "@/content/wp-import/redirects.json";
import consolidatedData from "@/content/consolidated-pages.json";
import augustBatchData from "@/content/august-batch-redirects.json";
import duplicatePostData from "@/content/duplicate-post-redirects.json";

/** Hosts that are this site. app.ypnus.com now 301s to ypnus.com. */
const SAME_SITE_HOSTS = new Set(["ypnus.com", "www.ypnus.com", "app.ypnus.com"]);

/** Retired WordPress paths -> the page that replaced them (exact path match, after slash stripping). */
const PATH_REWRITES: Readonly<Record<string, string>> = {
  "/check-zip.html": "/claim-territory",
  "/pricing-plans": "/pricing",
  "/pricing.html": "/pricing",
  "/va-loans": "/loan-types/va-loan-leads",
  "/terms": "/terms-of-service",
  "/privacy": "/privacy-policy",
  "/lo-signup": "/login?next=%2Fonboarding",
  "/register": "/login?next=%2Fonboarding",
  // /onboarding needs a session: send signed-out readers to sign-in first, skipping the 307 hop.
  "/onboarding": "/login?next=%2Fonboarding",
  "/predictive-intelligence": "/predictive-lead-gen",
  "/ai-tools": "/features",
  "/marketing-tools": "/features",
  // Old WordPress pages folded into a native page (src/content/consolidated-pages.json).
  ...(consolidatedData as Record<string, string>),
};

/** Blog posts live under /blog/<slug>, but WordPress linked many of them at the site root. */
const POST_SLUGS: ReadonlySet<string> = new Set((postsData as { slug: string }[]).map((post) => post.slug));
/** WordPress-era redirects (old slug -> current path), applied to links so they skip the 308 hop. */
const LINK_REDIRECTS = redirectsData as Readonly<Record<string, string>>;

/**
 * Posts folded into a stronger post (old slug -> the post that replaced it). /blog/<old slug> is
 * a redirect in next.config.ts, which reads these same two files.
 */
const MERGED_POSTS: Readonly<Record<string, string>> = { ...augustBatchData, ...duplicatePostData };

/** Resolve an internal path to where it really lives now: no .html, no redirect hop, posts under /blog. */
function resolveInternalPath(input: string): string {
  let path = (PATH_REWRITES[input] ?? input).replace(/\.html?$/i, "") || "/";
  for (let hops = 0; hops < 3; hops++) {
    const next = PATH_REWRITES[path] ?? LINK_REDIRECTS[path] ?? LINK_REDIRECTS[`${path}/`];
    if (!next || next === path || /^https?:/i.test(next)) break;
    path = next.length > 1 ? next.replace(/\/+$/, "") : next;
  }
  const single = /^\/([a-z0-9-]+)$/i.exec(path);
  if (single && POST_SLUGS.has(single[1])) path = `/blog/${single[1]}`;
  const post = /^\/blog\/([a-z0-9-]+)$/i.exec(path);
  const merged = post ? MERGED_POSTS[post[1]] : undefined;
  return merged ? `/blog/${merged}` : path;
}

/** The WordPress banner that was never migrated (404 on every page that used it). */
const BROKEN_IMAGE_PATHS = new Set([
  "/wp-content/uploads/2026/08/ypn-usa-mlo-banner.jpg",
  "/wp-content/uploads/2026/06/ai-replacing-real-estate-agents-family-buying-1024x559.jpg",
  "/wp-content/uploads/ypn-usa-logo.png",
]);

/**
 * WordPress media the imported pages use, rehosted in public/media/uploads (same
 * path under uploads/) with each file's [width, height]. Rewriting to these copies
 * takes the old WordPress server out of every page load. A file not listed keeps
 * its original URL.
 */
const REHOSTED_MEDIA: Record<string, readonly number[] | undefined> = mediaManifest;
const UPLOADS_URL_RE = /(?:https?:\/\/(?:www\.)?ypnus\.com)?\/wp-content\/uploads\/([A-Za-z0-9._\/-]+\.(?:jpe?g|png|webp|gif|avif|svg))/gi;

/** /wp-content/uploads URL (absolute or relative) -> rehosted /media/uploads URL, when we have the file. */
export function rehostWpMediaUrl(text: string): string {
  return text.replace(UPLOADS_URL_RE, (whole, rel: string) => (REHOSTED_MEDIA[rel] ? `/media/uploads/${rel}` : whole));
}

function rehostedSize(src: string): readonly number[] | undefined {
  const m = /^\/media\/uploads\/(.+)$/.exec(src);
  return m ? REHOSTED_MEDIA[m[1]] : undefined;
}

/**
 * Imported WordPress pages that run inline <script>/onclick code. Scripts inside
 * dangerouslySetInnerHTML only execute on a full document load, so links to these
 * must be plain <a> (never next/link client navigation).
 */
export const INTERACTIVE_WP_PATHS: ReadonlySet<string> = new Set([
  "/mortgage-payment-calculator",
  "/mlo-marketing",
]);

/** True when `href` points at an interactive imported page that needs a full page load. */
export function needsFullPageLoad(href: string): boolean {
  const path = href.split(/[?#]/)[0].replace(/(.)\/+$/, "$1");
  return INTERACTIVE_WP_PATHS.has(path);
}

/**
 * Normalizes one href. Same-site links (relative, or on ypnus.com / www / app)
 * become relative, lose their trailing slash (except "/"), and retired paths are
 * rewritten. Query strings and fragments are kept. Anything else is returned as is.
 */
export function normalizeWpHref(href: string): string {
  const raw = href.trim();
  if (!raw || raw.startsWith("#") || /^(mailto|tel|sms|javascript|data):/i.test(raw)) return href;

  let rest: string;
  const abs = raw.match(/^(?:https?:)?\/\/([^/?#]+)(.*)$/i);
  if (abs) {
    const host = abs[1].toLowerCase().replace(/:\d+$/, "");
    if (!SAME_SITE_HOSTS.has(host)) return href;
    rest = abs[2] || "/";
  } else if (raw.startsWith("/")) {
    rest = raw;
  } else {
    // Relative to the current document (e.g. "style.css"): leave it alone.
    return href;
  }

  const split = rest.search(/[?#]/);
  let path = split === -1 ? rest : rest.slice(0, split);
  const suffix = split === -1 ? "" : rest.slice(split);
  if (!path.startsWith("/")) path = `/${path}`;
  if (path.length > 1) path = path.replace(/\/+$/, "") || "/";
  path = resolveInternalPath(path);
  const cleanSuffix = withoutUtmParams(suffix);
  // A rewrite target may carry its own query (e.g. /login?next=...): keep it, then any original suffix.
  if (path.includes("?") && cleanSuffix.startsWith("?")) return path;
  return `${path}${cleanSuffix}`;
}

/**
 * Drops utm_* parameters from a same-site link's "?query#hash". Campaign tags on internal
 * links start a new session in Google Analytics and credit the visit to "ypnus / cta"
 * instead of the search or referral that brought the reader, so sign-ups lose their real
 * source. They also turn one page into hundreds of crawlable URL variants.
 */
function withoutUtmParams(rawSuffix: string): string {
  if (!rawSuffix.startsWith("?")) return rawSuffix;
  // The WordPress export escapes "&" as "&#038;" too: its "#" is not a fragment.
  const suffix = rawSuffix.replace(/&(?:amp|#0*38|#x0*26);/gi, "&amp;");
  const hashAt = suffix.indexOf("#");
  const query = hashAt === -1 ? suffix.slice(1) : suffix.slice(1, hashAt);
  const hash = hashAt === -1 ? "" : suffix.slice(hashAt);
  // Hrefs read from HTML may still escape "&" as "&amp;": keep whichever the link used.
  const separator = query.includes("&amp;") ? "&amp;" : "&";
  const kept = query.split(/&amp;|&/i).filter((pair) => pair && !/^utm_[a-z_]*(=|$)/i.test(pair));
  return `${kept.length ? `?${kept.join(separator)}` : ""}${hash}`;
}

function srcPath(src: string): string | null {
  const m = src.trim().match(/^(?:(?:https?:)?\/\/([^/?#]+))?(\/[^?#]*)/i);
  if (!m) return null;
  if (m[1] && !SAME_SITE_HOSTS.has(m[1].toLowerCase())) return null;
  return m[2];
}

/**
 * True for a <meta> tag that only makes sense in a document <head> (charset, http-equiv or
 * name="viewport"), read as real attributes so words inside another attribute's quoted value
 * never count. Microdata (<meta itemprop>) is never document metadata.
 */
function isDocumentMeta(tag: string): boolean {
  const attrs = new Map<string, string>();
  const attrRe = /([^\s=/>"']+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>"']+)))?/g;
  for (const m of tag.replace(/^<meta\b/i, "").matchAll(attrRe)) {
    attrs.set(m[1].toLowerCase(), (m[2] ?? m[3] ?? m[4] ?? "").trim().toLowerCase());
  }
  if (attrs.has("itemprop")) return false;
  return attrs.has("charset") || attrs.has("http-equiv") || attrs.get("name") === "viewport";
}

/** Words for an image's alt text from its file name ("/wp-content/uploads/2026/06/closing-table-handshake.webp" -> "closing table handshake"). */
export function altFromFileName(src: string): string {
  const file = (src.split(/[?#]/)[0].split("/").pop() ?? "").replace(/\.[a-z0-9]{2,5}$/i, "");
  const words = file
    .replace(/-\d+x\d+$/i, "")
    .replace(/[-_+]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  // A camera or hash style name ("IMG 2041", "a81f3c9d") says nothing a reader could use.
  if (words.length < 4 || !/[a-z]{3,}/i.test(words) || /^(img|dsc|image|photo|screenshot|untitled)\b[\s\d]*$/i.test(words) || /^[0-9a-f]{6,}$/i.test(words.replace(/\s/g, ""))) return "";
  return words;
}

/** An <img> src that can't be a real file: an editor placeholder such as "image-url" or "#". */
function isPlaceholderSrc(src: string): boolean {
  const value = src.trim();
  if (!value || value === "#") return true;
  if (/^(?:data|blob):/i.test(value)) return false;
  return !value.includes("/") && !/\.[a-z0-9]{2,5}(?:[?#]|$)/i.test(value);
}

/**
 * Pages a reader may need more than once in a post (a sign-up or ZIP code check); a
 * repeated link to these is a call to action, not link padding.
 */
const CTA_PATHS = /^\/(?:claim-territory|check-zip|pricing|login|onboarding|consultation|book|contact)(?:[/?#]|$)/;

/**
 * Link text a WordPress auto-linker attached to a bare term wherever it appeared. "MLO"
 * pointed at one blog post from 98 posts and "pre-approval" pointed at the features page:
 * one-word anchors to a page about something else, which Google's link guidance calls out.
 * The words stay; only the link goes.
 */
function isAutoLinkNoise(text: string, href: string): boolean {
  const t = text.trim().toLowerCase();
  if (t === "mlo" || t === "mlos") return true;
  if (t === "pre-approval" && /^\/features(?:[?#]|$)/.test(href)) return true;
  return false;
}

/**
 * Removes auto-linker noise and repeat links: the same same-site link with the same text
 * a second (or later) time in one body is unwrapped to plain text, except calls to action.
 * Readers keep every word; each post links each related page once.
 */
export function tidyAutoLinks(html: string): string {
  const seen = new Set<string>();
  return html.replace(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi, (whole, attrs: string, inner: string) => {
    const href = /\bhref=["']([^"']*)["']/i.exec(attrs)?.[1] ?? "";
    if (!href.startsWith("/") || href.startsWith("//")) return whole;
    if (/<(?:img|svg|button)\b/i.test(inner)) return whole;
    const text = inner.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
    if (!text) return whole;
    if (isAutoLinkNoise(text, href)) return inner;
    if (CTA_PATHS.test(href)) return whole;
    const key = `${href.split("#")[0]}|${text.toLowerCase()}`;
    if (seen.has(key)) return inner;
    seen.add(key);
    return whole;
  });
}

/** True for a JSON-LD block that is only a BreadcrumbList (not a graph that also holds other data). */
function isBreadcrumbList(json: string): boolean {
  try {
    return (JSON.parse(json) as { "@type"?: unknown } | null)?.["@type"] === "BreadcrumbList";
  } catch {
    return false;
  }
}

/** Link and asset cleanup for imported WordPress HTML. Safe to run more than once. */
/** WordPress's prev/next "Featured Resources" box, with or without the group's inner container. */
const FEATURED_RESOURCES_RE =
  /<div class="wp-block-group has-tertiary-background-color has-background"[^>]*>\s*(?:<div class="wp-block-group__inner-container[^"]*">\s*)?<p><strong>Featured Resources:<\/strong><\/p>\s*<ul>[\s\S]*?<\/ul>\s*(?:<\/div>\s*)?<\/div>/gi;

export function normalizeWpHtml(html: string): string {
  let out = html;

  // WordPress's auto-inserted "Featured Resources: Previous Page / Next Page" box links
  // whichever page happened to sit next to this one (e.g. an old post titled "... rip seo").
  // It reads as leftover theme chrome, and the page already lists curated related links.
  out = out.replace(FEATURED_RESOURCES_RE, "");

  // A post pasted in as a whole HTML document: drop the document wrapper so its own
  // <title> doesn't become a second page title (and <meta>/<html>/<body> don't leak
  // into the page body). Its <style> and content are kept.
  out = out.replace(/<!DOCTYPE[^>]*>\s*/gi, "");
  // <title> inside an <svg> is the graphic's accessible name, not a page title: keep it.
  out = out
    .split(/(<svg\b[\s\S]*?<\/svg>)/i)
    .map((part) => (/^<svg\b/i.test(part) ? part : part.replace(/<title\b[^>]*>[\s\S]*?<\/title>\s*/gi, "")))
    .join("");
  // Only real document metadata (charset, viewport, http-equiv as attributes); microdata <meta itemprop> stays.
  out = out.replace(/<meta\b(?:[^>"']|"[^"]*"|'[^']*')*>\s*/gi, (tag) => (isDocumentMeta(tag) ? "" : tag));
  out = out.replace(/<\/?(?:html|head|body)\b[^>]*>\s*/gi, "");

  // WordPress-only endpoints.
  out = out.replace(/<link\b[^>]*\brel=["']?(?:pingback|EditURI|wlwmanifest)["']?[^>]*>\s*/gi, "");
  out = out.replace(/<link\b[^>]*xmlrpc\.php[^>]*>\s*/gi, "");
  out = out.replace(/<link\b[^>]*\bhref=["'][^"']*\/feed\/?["'][^>]*>\s*/gi, "");
  // <a href=".../feed/">text</a> -> text
  out = out.replace(/<a\b[^>]*\bhref=["'](?:https?:\/\/(?:www\.|app\.)?ypnus\.com)?\/(?:[^"']*\/)?feed\/?["'][^>]*>([\s\S]*?)<\/a>/gi, "$1");

  // Two imported pages carry their own BreadcrumbList with old addresses. Every page already gets a correct
  // one from <Breadcrumbs>, so drop the old copy instead of sending search engines two different trails.
  out = out.replace(/<script\b[^>]*\btype=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>\s*/gi, (tag, json: string) =>
    isBreadcrumbList(json) ? "" : tag,
  );

  // Google Fonts: the site's security policy blocks them, so they never loaded; asking only logged an error.
  out = out.replace(/<link\b[^>]*\bhref=["']https:\/\/fonts\.(?:googleapis|gstatic)\.com[^>]*>\s*/gi, "");

  // Relative style.css / script.js from a static-site export: they 404 here.
  out = out.replace(/<link\b[^>]*\bhref=["'](?:\.\/)?style\.css["'][^>]*>\s*/gi, "");
  out = out.replace(/<script\b[^>]*\bsrc=["'](?:\.\/)?script\.js["'][^>]*>\s*<\/script>\s*/gi, "");

  // Broken images: drop the <img> (and a <p>/<figure> left empty by it). That includes
  // editor placeholders left in the export (src="image-url"): no slash, no file extension.
  out = out.replace(/<img\b[^>]*\bsrc=["']([^"']*)["'][^>]*>/gi, (tag, src: string) => {
    if (isPlaceholderSrc(src)) return "";
    const path = srcPath(src);
    return path && BROKEN_IMAGE_PATHS.has(path) ? "" : tag;
  });
  out = out.replace(/<(p|figure)\b[^>]*>\s*<\/\1>/gi, "");

  // Media guards: an <img> with no src can only render as a broken-image box, so it goes. A content image
  // with missing or empty alt text gets words from its file name; with nothing readable to say it is dropped
  // rather than shipped unnamed. Images marked decorative on purpose (aria-hidden or role="presentation") keep alt="".
  out = out.replace(/<img\b[^>]*>/gi, (tag) => {
    const src = /\bsrc=["']([^"']*)["']/i.exec(tag)?.[1]?.trim();
    if (!src) return "";
    if (/\baria-hidden=["']true["']|\brole=["'](?:presentation|none)["']/i.test(tag)) return tag;
    const alt = /\balt=(["'])([\s\S]*?)\1/i.exec(tag)?.[2]?.trim();
    if (alt) return tag;
    const words = altFromFileName(src);
    if (!words) return "";
    const withoutAlt = tag.replace(/\salt=(["'])[\s\S]*?\1/i, "");
    return withoutAlt.replace(/^<img\b/i, `<img alt="${words.replace(/"/g, "&quot;")}"`);
  });
  out = out.replace(/<(p|figure)\b[^>]*>\s*<\/\1>/gi, "");

  // Serve WordPress media from this app (src, srcset, links to full-size files, inline styles).
  out = rehostWpMediaUrl(out);

  // Images: lazy-load all but the first, decode off the main thread, and give rehosted
  // files their real width/height so the page doesn't shift as they load.
  let imageIndex = 0;
  out = out.replace(/<img\b[^>]*>/gi, (tag) => {
    let next = tag;
    const isFirst = imageIndex++ === 0;
    if (!isFirst && !/\bloading=/i.test(next)) next = next.replace(/^<img\b/i, '<img loading="lazy"');
    if (!/\bdecoding=/i.test(next)) next = next.replace(/^<img\b/i, '<img decoding="async"');
    if (!/\bwidth=/i.test(next) && !/\bheight=/i.test(next)) {
      const src = /\bsrc=["']([^"']*)["']/i.exec(next)?.[1];
      const size = src ? rehostedSize(src) : undefined;
      if (size) next = next.replace(/^<img\b/i, `<img width="${size[0]}" height="${size[1]}"`);
    }
    return next;
  });

  // app.ypnus.com now 301s to ypnus.com: name the canonical host in copy and in any
  // script URLs too (a 301 would turn a script's POST into a GET).
  out = out.replace(/\bapp\.ypnus\.com\b/gi, "ypnus.com");

  // Internal links.
  out = out.replace(/(<a\b[^>]*?\bhref=)(["'])([^"']*)\2([^>]*>)([\s\S]*?<\/a>)/gi, (_m, pre: string, q: string, href: string, attrs: string, inner: string) => {
    const path = normalizeWpHref(href);
    const label = inner.replace(/<[^>]+>/g, " ").replace(/&nbsp;/gi, " ").replace(/\s+/g, " ").trim();
    const isZipCheck = /^(?:check (?:my |your )?zip\b|check (?:zip code |territory )?availability\b|check-zip\.html$)/i.test(label);
    const destination = isZipCheck && (path === "/" || path === "/claim-territory") ? "/check-zip" : path;
    return `${pre}${q}${destination}${q}${attrs}${inner}`;
  });
  // Forms too: WordPress ZIP code forms submitted to the retired check-zip.html page.
  out = out.replace(/(<form\b[^>]*?\baction=)(["'])([^"']*)\2/gi, (_m, pre: string, q: string, href: string) => {
    return `${pre}${q}${normalizeWpHref(href)}${q}`;
  });
  // ...and stop tagging those submissions as a new campaign (see withoutUtmParams).
  out = out.replace(/<input\b(?=[^>]*\stype=["']?hidden\b)(?=[^>]*\sname=["']?utm_)[^>]*>/gi, "");
  // Lead forms WpFormBridge handles: POST, so a submit before the page's JavaScript loads
  // never puts a visitor's name, email or message into the URL.
  out = out.replace(/<form\b(?![^>]*\smethod=)([^>]*\sid=["'](?:contact-form|ypnHubBrief)["'][^>]*)>/gi, '<form method="post"$1>');

  // The MLO hub's briefing form posted to a WordPress REST route that no longer exists
  // (every submit failed). WpFormBridge handles that form now; drop the dead script.
  out = out.replace(/<script\b[^>]*>(?:(?!<\/script>)[\s\S])*\/wp-json\/ypnusa-homepage\/v1\/lead[\s\S]*?<\/script>/gi, "");

  // WordPress posts linked to /claim-territory and signup with the old file names as the
  // visible link text ("See check-zip.html and lo-signup.html."). Readers see words instead.
  out = out.replace(/(<a\b[^>]*>)\s*check-zip\.html\s*(<\/a>)/gi, "$1whether your ZIP code is open$2");
  out = out.replace(/(<a\b[^>]*>)\s*lo-signup\.html\s*(<\/a>)/gi, "$1create your free account$2");

  // A raw slug as link text ("pricing-plans") tells readers and Google nothing.
  out = out.replace(/(<a\b[^>]*>)\s*pricing-plans\s*(<\/a>)/gi, "$1YPN USA plans and pricing$2");

  out = tidyAutoLinks(out);

  // Copy rule: "ZIP code", never a bare "ZIP" (visible text only; see zip-copy.ts).
  out = zipCodeCopyHtml(out);
  return out;
}

/**
 * Leaves the page with exactly one <h1>. When the renderer prints its own title
 * as the <h1> (`rendererHasH1`), every body <h1> is demoted to <h2>. Otherwise the
 * first body <h1> is kept and the rest are demoted; `needsTitleH1` says whether the
 * body had none, so the renderer should print the title as the <h1>.
 */
export function enforceSingleH1(html: string, rendererHasH1: boolean): { html: string; needsTitleH1: boolean } {
  let seen = rendererHasH1;
  let count = 0;
  // Each closing tag follows the decision made for its opening tag.
  const demoteStack: boolean[] = [];
  // <script>/<style> bodies (odd indices after the split) are not markup. An <h1> a
  // script writes into the page at runtime (e.g. a live preview) would be a second
  // h1 once it renders, and the page always has its one h1 from the markup or the
  // renderer, so those are demoted unconditionally.
  const parts = html.split(/(<script\b[\s\S]*?<\/script>|<style\b[\s\S]*?<\/style>)/i);
  const out = parts
    .map((part, i) =>
      i % 2 === 1
        ? /^<script\b(?![^>]*application\/ld\+json)/i.test(part)
          ? part.replace(/<(\/?)h1\b/gi, "<$1h2")
          : part
        : part.replace(/<(\/?)h1\b([^>]*)>/gi, (_m, close: string, attrs: string) => {
            if (close) return demoteStack.pop() ? "</h2>" : "</h1>";
            count += 1;
            const demote = seen;
            seen = true;
            demoteStack.push(demote);
            return demote ? `<h2${attrs}>` : `<h1${attrs}>`;
          }),
    )
    .join("");
  return { html: out, needsTitleH1: !rendererHasH1 && count === 0 };
}

/** Full render-time pass for an imported WordPress body. */
export function prepareWpHtml(html: string, rendererHasH1: boolean): { html: string; needsTitleH1: boolean } {
  return enforceSingleH1(normalizeWpHtml(html), rendererHasH1);
}
