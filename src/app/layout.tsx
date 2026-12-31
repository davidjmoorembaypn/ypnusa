import type { Metadata } from "next";
import { Geist } from "next/font/google";
import Script from "next/script";
import { preconnect } from "react-dom";
import { MARKETING_SITE_URL } from "@/lib/site";
import { businessEntityJsonLd } from "@/lib/business-profile";
import { FOUNDER_ID } from "@/lib/seo";
import "./globals.css";
import { FunnelPageEvents } from "@/components/analytics/funnel-page-events";
import { ClarityTag } from "@/components/analytics/clarity-tag";
import { GoogleAdsTag } from "@/components/analytics/google-ads-tag";
import { normalizeClarityId } from "@/lib/clarity";
import { googleAdsConfig } from "@/lib/google-ads-config";
import { SiteAssistant } from "@/components/assistant/site-assistant";
import { WebMcpTools } from "@/components/agents/webmcp-tools";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
  display: "swap",
});

// Hostinger's CDN honors s-maxage and never purges on deploy; Next's default for a
// static page is a year. ISR every 5 minutes (plus expireTime in next.config.ts)
// caps edge staleness at ~10 minutes. Dynamic pages stay private/no-store.
export const revalidate = 300;

export const metadata: Metadata = {
  // app.ypnus.com 301s to ypnus.com, so relative metadata URLs resolve on the canonical host.
  metadataBase: new URL(MARKETING_SITE_URL),
  title: {
    default: "YPN USA App — Mortgage Growth Platform for Loan Officers",
    template: "%s | YPN USA",
  },
  description:
    "The mortgage growth platform for loan officers: claim an exclusive ZIP code, capture borrowers with Cerebro AI intake, and turn local demand into leads.",
  applicationName: "YPN USA App",
  authors: [{ name: "David Jonathan Moore, MBA" }],
  creator: "YPN USA",
  publisher: "YPN USA",
  category: "Business",
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  openGraph: {
    type: "website",
    siteName: "YPN USA",
    title: "YPN USA App — Mortgage Growth Platform for Loan Officers",
    description:
      "Claim exclusive ZIP code territories, capture borrowers with AI intake, and build an owned mortgage lead pipeline.",
  },
  twitter: {
    card: "summary_large_image",
    title: "YPN USA App — Mortgage Growth Platform for Loan Officers",
    description:
      "Exclusive ZIP code territories and AI borrower intake for mortgage loan officers.",
  },
};

const jsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    businessEntityJsonLd({ "@id": FOUNDER_ID, name: "David Jonathan Moore, MBA" }),
    {
      "@type": "WebSite",
      "@id": `${MARKETING_SITE_URL}/#website`,
      name: "YPN USA",
      url: MARKETING_SITE_URL,
      inLanguage: "en-US",
      publisher: { "@id": `${MARKETING_SITE_URL}/#organization` },
    },
  ],
};

// GA4 stays off until NEXT_PUBLIC_GA_ID is set AND the host CSP allows googletagmanager.com / google-analytics.com.
// One ID, or several separated by commas: each Google Analytics property then gets every visit.
const GA_IDS = (process.env.NEXT_PUBLIC_GA_ID ?? "")
  .split(",")
  .map((id) => id.trim())
  .filter((id) => /^G-[A-Z0-9]+$/.test(id));
const GA_ID = GA_IDS[0];
// Google Ads stays off until its id and both labels are set at build time (docs/GOOGLE_ADS.md). It shares
// the Analytics library below, so the page never loads Google's script twice.
const GOOGLE_ADS_ID = googleAdsConfig()?.id;
const GTAG_ID = GA_ID ?? GOOGLE_ADS_ID;
// Microsoft Clarity stays off until NEXT_PUBLIC_CLARITY_ID is set at build time (public project ID, not a secret).
const CLARITY_ID = normalizeClarityId(process.env.NEXT_PUBLIC_CLARITY_ID);

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // Resource hints only for origins this page actually loads (same gate as the scripts
  // below), so a build with GA4/Clarity off doesn't open connections to nothing.
  // React/Next hoist these into <head> wherever they're called during render.
  if (GTAG_ID) preconnect("https://www.googletagmanager.com");
  if (GA_ID) preconnect("https://www.google-analytics.com");
  if (CLARITY_ID) preconnect("https://www.clarity.ms");

  return (
    <html
      lang="en"
      className={`${geistSans.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
        {GTAG_ID ? (
          <>
            {/* The gtag() queue below is defined early, so events fired before the library arrives
                wait in the page and send once it loads. The ~150 KB library itself loads after the
                page has finished loading, so it no longer competes with the hero image on a phone.
                Accepted trade-off: a visitor who leaves before then sends none of the queued events. */}
            {/* Open house pages have a home's address in the link and title. Analytics stays off there, before
                the first event, because the Privacy Policy says those details are only used for the tool. */}
            <Script src={`https://www.googletagmanager.com/gtag/js?id=${GTAG_ID}`} strategy="lazyOnload" />
            <Script id="ga4-init" strategy="afterInteractive">
              {`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());if(location.pathname.startsWith('/open-house/')){${GA_IDS.map((id) => `window['ga-disable-${id}']=true;`).join("")}}${GA_IDS.map((id) => `gtag('config','${id}');`).join("")}`}
            </Script>
          </>
        ) : null}
        {GOOGLE_ADS_ID ? <GoogleAdsTag /> : null}
        <FunnelPageEvents />
        <WebMcpTools />
        {CLARITY_ID ? <ClarityTag projectId={CLARITY_ID} /> : null}
        {children}
        <SiteAssistant />
      </body>
    </html>
  );
}
