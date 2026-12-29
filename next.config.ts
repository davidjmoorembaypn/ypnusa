import { execSync } from "node:child_process";
import { readdirSync } from "node:fs";
import { join } from "node:path";
import type { NextConfig } from "next";
// Imported by relative path, not the "@/" alias: next.config.ts runs outside the
// app's webpack/TS path-alias resolution, so "@/content/wp-import" (which itself
// imports "@/content/blog") would fail to resolve here.
import wpRedirects from "./src/content/wp-import/redirects.json";
import legacyRedirects from "./src/content/legacy-redirects.json";
import consolidatedPages from "./src/content/consolidated-pages.json";
import wpPages from "./src/content/wp-import/pages.json";
import wpPosts from "./src/content/wp-import/posts.json";
import augustBatchJson from "./src/content/august-batch-redirects.json";
import duplicatePostRedirects from "./src/content/duplicate-post-redirects.json";
import { US_STATES } from "./src/content/us-states";
import bookLinks from "./src/content/book-links.json";
import { googleAdsConfig } from "./src/lib/google-ads-config";
// Posts folded into a stronger post: the 2026-08-07 batch plus later duplicates.
const augustBatchRedirects: Record<string, string> = { ...augustBatchJson, ...duplicatePostRedirects };

function gitCommit(): string {
  try {
    return execSync("git rev-parse --short HEAD", { stdio: ["ignore", "pipe", "ignore"] })
      .toString()
      .trim();
  } catch {
    return "unknown";
  }
}

// Stamped at build time so /api/health shows which build is live after a deploy.
const buildInfo = {
  APP_BUILT_AT: new Date().toISOString(),
  APP_COMMIT: process.env.APP_COMMIT ?? process.env.RENDER_GIT_COMMIT?.slice(0, 7) ?? gitCommit(),
};

const immutableCache = "public, max-age=31536000, immutable";
const publicAssetCache = "public, max-age=86400, stale-while-revalidate=604800";

/** What the Google Ads tag needs on top of the policy below; nothing while Google Ads is off. */
const GOOGLE_ADS_CSP = googleAdsConfig()
  ? {
      script: " https://www.googleadservices.com https://www.google.com",
      img: " https://www.googleadservices.com https://googleads.g.doubleclick.net https://pagead2.googlesyndication.com https://www.google.com",
      connect:
        " https://www.googleadservices.com https://googleads.g.doubleclick.net https://pagead2.googlesyndication.com https://ad.doubleclick.net https://www.google.com https://google.com",
      frame: " https://www.googletagmanager.com",
    }
  : { script: "", img: "", connect: "", frame: "" };

/**
 * Real CSP (script-src/style-src/connect-src/img-src/...), not just frame-ancestors.
 * Origins enumerated from what the app actually loads: GA4 (src/app/layout.tsx),
 * Microsoft Clarity (src/components/analytics/clarity-tag.tsx, src/lib/clarity.ts),
 * the YouTube-nocookie and Google Maps embeds (src/components/youtube-facade.tsx,
 * src/components/local-seo/location-page.tsx, src/app/onboarding/wizard.tsx), and the
 * service worker (public/sw.js, same-origin only). Stripe is a plain top-level
 * navigation to a Stripe-hosted Payment Link (src/lib/checkout.ts) — not embedded —
 * so it needs no entry here; the destination's own CSP governs that page.
 *
 * The list must also cover what those tags fetch once they run, which is not visible in
 * this repo. Two were missing from 5 to 14 Dec 2026 and the browser silently dropped them:
 * the Clarity tag loads its recorder from scripts.clarity.ms (and a pixel from c.clarity.ms),
 * and gtag sends GA4 page views to analytics.google.com. Clarity recorded nothing and GA4
 * received no hits. src/lib/csp-analytics.test.ts fails if either origin is dropped again.
 *
 * Google Ads and DoubleClick endpoints are allowed only in a build that has the Google Ads
 * ids set (src/lib/google-ads-config.ts), because turning them on is a privacy decision. The hosts
 * are Google's own list for the Ads conversion tag, for a US audience (www.google.com only):
 * https://developers.google.com/tag-platform/security/guides/csp
 *
 * script-src and style-src keep 'unsafe-inline': some WordPress-imported blog posts
 * (src/content/wp-import/*.json) carry real inline <script> blocks (e.g. the ZIP
 * checker on the territory-exclusivity post, the ?zip= poller on claim-territory),
 * rendered via dangerouslySetInnerHTML. A nonce-based strict CSP would drop those and
 * would also force every one of this site's ~250 statically-generated SEO pages into
 * per-request dynamic rendering (Next's nonce support requires it) — not an acceptable
 * trade for an SEO-driven marketing site. 'unsafe-eval' is intentionally left out
 * (neither React nor Next.js need it in production).
 */
function contentSecurityPolicy(frameAncestors: string): string {
  return [
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline' https://www.googletagmanager.com https://www.clarity.ms https://scripts.clarity.ms" + GOOGLE_ADS_CSP.script,
    "style-src 'self' 'unsafe-inline'",
    // i.ytimg.com: the click-to-play video on the home page shows YouTube's thumbnail
    // (src/components/youtube-facade.tsx); without it the browser blocks the picture.
    // cdn-b.saashub.com: the SaaSHub listing badge in the footer (src/components/site-footer.tsx).
    "img-src 'self' data: blob: https://www.google-analytics.com https://www.googletagmanager.com https://*.clarity.ms https://i.ytimg.com https://cdn-b.saashub.com" + GOOGLE_ADS_CSP.img,
    "font-src 'self' data:",
    "connect-src 'self' https://www.google-analytics.com https://*.google-analytics.com https://analytics.google.com https://*.analytics.google.com https://www.googletagmanager.com https://www.clarity.ms https://*.clarity.ms" + GOOGLE_ADS_CSP.connect,
    "frame-src 'self' https://www.youtube-nocookie.com https://www.google.com" + GOOGLE_ADS_CSP.frame,
    "worker-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    `frame-ancestors ${frameAncestors}`,
    "upgrade-insecure-requests",
  ].join("; ");
}

const securityHeaders = [
  {
    key: "X-Content-Type-Options",
    value: "nosniff",
  },
  {
    key: "Referrer-Policy",
    value: "strict-origin-when-cross-origin",
  },
  {
    // payment/usb: confirmed unused anywhere in this app (no Payment Request API, no WebUSB).
    // interest-cohort and browsing-topics were dropped here: Chrome removed both ad features, and
    // naming them logged two console errors on every page. This app never called either one.
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
  },
  {
    // Belt-and-suspenders: hPanel/LiteSpeed should also force HTTPS + HSTS at
    // the edge, but the app enforces it at the origin too so this host never
    // silently serves plain HTTP if that toggle is ever missed or reset.
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains; preload",
  },
  {
    // same-origin is safe here: Google Calendar OAuth is a full-page redirect
    // (src/lib/google-signin.ts), not a popup+window.opener flow, and the one
    // window.open() in the app (src/components/marketing-kit/linkedin-articles.tsx)
    // already passes "noopener", so nothing relies on window.opener.
    key: "Cross-Origin-Opener-Policy",
    value: "same-origin",
  },
  {
    // same-origin is safe here: the /embed/* widgets are embedded as <iframe src="...">
    // (src/lib/embed-branding.ts), never loaded cross-origin as a <script>, <img> or
    // <link> subresource, which is the only thing this header restricts — it does not
    // affect who can frame this origin (that's frame-ancestors, set per-route above).
    key: "Cross-Origin-Resource-Policy",
    value: "same-origin",
  },
  {
    // Legacy Flash/PDF cross-domain policy file hardening; this app serves neither, so
    // this just closes a path that would otherwise fall back to a permissive default.
    key: "X-Permitted-Cross-Domain-Policies",
    value: "none",
  },
  {
    key: "X-DNS-Prefetch-Control",
    value: "on",
  },
];

type Redirect = { source: string; destination: string; permanent: boolean };

/**
 * Lets each redirect source match with or without a trailing slash ("{/}?"), so "/old"
 * and "/old/" both reach the target in one hop from one rule. The WordPress map lists
 * both spellings of most paths; they collapse into one rule here, keeping the redirect
 * count well under Next's 1,000-route performance guideline.
 */
function withOptionalTrailingSlash(redirects: Redirect[]): Redirect[] {
  const seen = new Set<string>();
  const out: Redirect[] = [];
  for (const r of redirects) {
    const base = r.source === "/" ? "/" : r.source.replace(/\/+$/, "");
    if (seen.has(base)) continue;
    seen.add(base);
    out.push(base === "/" ? r : { ...r, source: `${base}{/}?` });
  }
  return out;
}

/**
 * Posts folded into a stronger post (src/content/august-batch-redirects.json, see
 * src/content/august-batch-consolidation.ts) no longer have a page of their own: /blog/<slug>
 * is itself a redirect. Any other redirect whose destination is one of those pages would
 * therefore take two hops (old URL -> /blog/<slug> -> /blog/<target>), so point it straight at
 * the final page instead. Reads the same map as the /blog/<slug> redirects below, so the two
 * cannot drift apart. Query strings, hashes and anything after the slug are kept.
 */
const consolidatedPosts = augustBatchRedirects as Record<string, string>;
function toFinalDestination(redirect: Redirect): Redirect {
  const match = /^\/blog\/([^/?#]+)(.*)$/.exec(redirect.destination);
  const target = match ? consolidatedPosts[match[1]] : undefined;
  return match && target ? { ...redirect, destination: `/blog/${target}${match[2]}` } : redirect;
}

/**
 * Short links printed in "The AI Real Estate Advantage" (ypnus.com/book-ch1, /book-bonus, ...).
 * Each goes to the page its chapter talks about, tagged so Google Analytics shows which
 * chapter sent the reader (source "book", medium "print", content = the chapter). Temporary
 * (307) on purpose: the book is in print for years, and a browser caches a 308 forever, so a
 * 307 lets a destination change later. Destinations live in src/content/book-links.json; any
 * other /book-<something> lands on the reader tools list on /book instead of a 404.
 */
function bookLinkDestination(target: string, content: string): string {
  const [path, hash] = target.split("#");
  const query = new URLSearchParams({
    utm_source: "book",
    utm_medium: "print",
    utm_campaign: bookLinks.campaign,
  }).toString();
  // utm_content is appended by hand: for the catch-all it is the ":slug" placeholder, which
  // URLSearchParams would percent-encode.
  return `${path}?${query}&utm_content=${content}${hash ? `#${hash}` : ""}`;
}

function bookLinkRedirects(): Redirect[] {
  return [
    ...Object.entries(bookLinks.links as Record<string, string>).map(([slug, target]) => ({
      source: `/book-${slug}`,
      destination: bookLinkDestination(target, slug),
      permanent: false,
    })),
    { source: "/book-:slug([a-z0-9-]+)", destination: bookLinkDestination(bookLinks.hub, ":slug"), permanent: false },
  ];
}

/**
 * WordPress also served every post at the site root ("/<slug>/"), and Google picked
 * those root addresses as the canonical copy of many posts. They now 404, so send each
 * one to its /blog page in one hop. Skips slugs that are already a page, a route folder
 * or another redirect's source, so nothing that works today changes.
 */
function rootPostRedirects(taken: Redirect[]): Redirect[] {
  const reserved = new Set<string>([
    ...readdirSync(join(process.cwd(), "src/app")),
    ...((wpPages as { top?: { slug: string }[] }).top ?? []).map((page) => page.slug),
    ...taken.map((r) => r.source.replace(/\{\/\}\?$/, "").replace(/\/+$/, "").slice(1)),
  ]);
  return (wpPosts as { slug: string }[])
    .filter((post) => !reserved.has(post.slug))
    .map((post) => toFinalDestination({ source: `/${post.slug}`, destination: `/blog/${post.slug}`, permanent: true }));
}

const nextConfig: NextConfig = {
  // Smaller Hostinger / Node host deploys; `next start` still works.
  output: "standalone",
  // Don't advertise the framework on every response.
  poweredByHeader: false,
  env: buildInfo,
  // With the root layout's revalidate = 300: s-maxage=300, stale-while-revalidate=300.
  expireTime: 600,
  // Hostinger LVE reports 64 CPUs but caps processes far lower; cap Next's build workers so page-data collection does not hit EAGAIN.
  // inlineCss: the site-wide stylesheet arrives inside the HTML instead of as a separate,
  // render-blocking file, so a first-time visitor on a phone sees the page one round trip
  // sooner (lab, phone throttling: first paint 2.1 s -> 1.2 s, hero image 2.3 s -> 1.7 s).
  // Trade-off: each full page load carries the CSS again (~65 KB compressed); client-side
  // navigations still use the cached stylesheet file.
  experimental: {
    cpus: 2,
    workerThreads: false,
    inlineCss: true,
    // Pages rendered on demand (every /zip/<zip> page, and any made-up /markets/<slug> address)
    // were saved to disk with no limit and filled the 20 GB server (Nov 26-28 2026). Keep them
    // in the in-memory cache instead, which Next caps by size; build-time pages still come off disk.
    isrFlushToDisk: false,
  },
  images: {
    formats: ["image/avif", "image/webp"],
    // Homepage hero poster lives in the media library under ypnus.com/wp-content/uploads.
    remotePatterns: [{ protocol: "https", hostname: "ypnus.com", pathname: "/wp-content/uploads/**" }],
    minimumCacheTTL: 60 * 60 * 24 * 30,
  },
  // Old WordPress URLs end in "/" (that is what Google has indexed). Next's own
  // trailing-slash redirect ran before ours, so each old URL took two hops: "/x/" -> "/x"
  // -> its new page. Handling the slash ourselves sends every old URL to its final page in
  // one 308, and still strips the slash from any other URL (last rule in redirects()).
  skipTrailingSlashRedirect: true,
  async redirects() {
    const mapped = withOptionalTrailingSlash([
      {
        // Marketing copy, Stripe success URLs and prior deploy docs point at
        // /register. WordPress's lo-signup.html is gone now that ypnus.com runs this
        // app, so send sign-up intent to the free-account sign-in (FREE_SIGNUP_HREF
        // in src/lib/checkout.ts). The incoming query string is carried over.
        source: "/register",
        destination: "/login?next=%2Fonboarding",
        permanent: true,
      },
      // The imported WordPress /terms and /privacy pages duplicate the native legal
      // pages (same titles); consolidate on the long forms.
      { source: "/terms", destination: "/terms-of-service", permanent: true },
      { source: "/privacy", destination: "/privacy-policy", permanent: true },
      // Addresses people guess when they want help or their money back (all 404ed until 2026-12-25).
      { source: "/support", destination: "/contact", permanent: false },
      { source: "/help", destination: "/contact", permanent: false },
      { source: "/faq", destination: "/contact", permanent: false },
      { source: "/refund", destination: "/refund-policy", permanent: true },
      { source: "/refunds", destination: "/refund-policy", permanent: true },
      // Marketing copy names the book "/the-book"; its canonical page is /book.
      { source: "/the-book", destination: "/book", permanent: true },
      // Fresno's loan-officer page moved into the territory pages (one page per city).
      { source: "/loan-officers/fresno-ca", destination: "/territories/ca/fresno", permanent: true },
      { source: "/loan-officers/fresno", destination: "/territories/ca/fresno", permanent: true },
      ...bookLinkRedirects(),
      // Migrated from ypnus.com's WordPress (docs/AWS_MIGRATION.md item 1): duplicate
      // post URLs redirecting to their canonical post, plus the handful of page slugs
      // remapped or dropped in favor of an existing native page. See
      // src/content/wp-import/index.ts for how this map is generated.
      ...Object.entries(wpRedirects as Record<string, string>).map(([source, destination]) => ({
        source,
        destination,
        permanent: true,
      })),
      // Old ypnus.com addresses that Google Search Console still shows and that 404ed
      // (checked 2026-11-10), each sent to its closest live page. Kept apart from
      // redirects.json because that file is regenerated from the WordPress export.
      ...Object.entries(legacyRedirects as Record<string, string>).map(([source, destination]) => ({
        source,
        destination,
        permanent: true,
      })),
      // Old WordPress top-level pages folded into the native page that covers the same topic
      // (thin, broken or duplicate copies). See WP_TOP_PAGES in src/content/wp-import/index.ts.
      ...Object.entries(consolidatedPages as Record<string, string>).map(([source, destination]) => ({
        source,
        destination,
        permanent: true,
      })),
      // WordPress addresses Search Console still lists that 404ed (checked 2026-11-17).
      // Junk pages (test posts, form-plugin screens) stay 404 so Google drops them.
      // People type /compliance looking for the licensing page (it 404ed until 2026-11-27).
      { source: "/compliance", destination: "/licensing-disclosures", permanent: true },
      // Short state addresses go to the state hub. Next matches these in any letter case.
      ...US_STATES.map(({ code, slug }) => ({ source: `/markets/${code.toLowerCase()}`, destination: `/markets/${slug}`, permanent: true })),
      ...["dc", "district-of-columbia"].map((s) => ({ source: `/markets/${s}`, destination: "/markets/metro/washington-dc", permanent: true })),
      { source: "/about-us", destination: "/about", permanent: true },
      { source: "/contact-3", destination: "/contact", permanent: true },
      { source: "/cart", destination: "/pricing", permanent: true },
      { source: "/real-estate-coaching-technology", destination: "/features", permanent: true },
      { source: "/top-5-tips-for-stress-free-home-buying-in-2025", destination: "/blog", permanent: true },
      { source: "/keywords/:tag", destination: "/blog", permanent: true },
      { source: "/category/:name", destination: "/blog", permanent: true },
      { source: "/:year(\\d{4})/:month(\\d{2})/:day(\\d{2})", destination: "/blog", permanent: true },
    ]).map(toFinalDestination);
    // The 74 templated posts dated 2026-08-07 are folded into their closest strong post (see
    // src/content/august-batch-consolidation.ts). Every redirect above that used to land on one of
    // them (old WordPress and root addresses, the "-2" twins) now goes straight to the final page.
    const augustBatch = withOptionalTrailingSlash(
      Object.entries(augustBatchRedirects as Record<string, string>).map(([slug, target]) => ({
        source: `/blog/${slug}`,
        destination: `/blog/${target}`,
        permanent: true,
      })),
    );
    return mapped.concat(withOptionalTrailingSlash(rootPostRedirects(mapped))).concat(augustBatch).concat([
      // WordPress's machine-translated Hebrew copies (/he/...) that Google still crawls:
      // send each to the English address it copied.
      { source: "/he", destination: "/", permanent: true },
      { source: "/he/:path*", destination: "/:path*", permanent: true },
      // Every other URL with a trailing slash: one hop to the slash-less URL (what
      // Next did on its own before skipTrailingSlashRedirect). Must stay last.
      { source: "/:path+/", destination: "/:path+", permanent: true },
    ]);
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: securityHeaders,
      },
      {
        // /embed/* is intentionally iframe-embeddable on MLO sites; everything
        // else (intake, login, dashboards) must not be framable.
        source: "/((?!embed/).*)",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Content-Security-Policy", value: contentSecurityPolicy("'none'") },
        ],
      },
      {
        // The embeddable widgets (calculator, equity snapshot, intake) may be framed by any site:
        // loan officers and their Realtor partners paste them into their own pages. Listed before
        // the Cerebro rule so that rule still wins for /embed/cerebro.
        source: "/embed/:path+",
        headers: [{ key: "Content-Security-Policy", value: contentSecurityPolicy("*") }],
      },
      {
        // Cerebro launcher: only the marketing site may frame it. The DENY rule
        // above already skips /embed/*, and this comes after it so that, per
        // Next docs, the last matching rule wins for the same header key.
        source: "/embed/cerebro",
        headers: [
          {
            key: "Content-Security-Policy",
            value: contentSecurityPolicy("https://ypnus.com https://www.ypnus.com"),
          },
        ],
      },
      {
        // Service worker: always revalidate so a fixed worker reaches phones on the next
        // visit, and allow it to control the whole site (start_url is /dashboard).
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Service-Worker-Allowed", value: "/" },
        ],
      },
      {
        source: "/assets/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: immutableCache,
          },
        ],
      },
      {
        source: "/fonts/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: immutableCache,
          },
        ],
      },
      {
        source: "/:path*.(avif|webp|png|jpg|jpeg|gif|svg|ico)",
        headers: [
          {
            key: "Cache-Control",
            value: publicAssetCache,
          },
        ],
      },
    ];
  },
};

export default nextConfig;
