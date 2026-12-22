import { MARKETING_SITE_URL } from "@/lib/site";

/**
 * CollectionPage + ItemList JSON-LD for the /blog index. It lists exactly the posts the page prints (the caller
 * passes the same array it renders), each with its canonical no-slash URL. No ratings, reviews or counts of
 * anything that is not on the page.
 */
export function blogIndexJsonLd(
  posts: ReadonlyArray<{ slug: string; title: string }>,
  origin: string = MARKETING_SITE_URL,
) {
  return {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    "@id": `${origin}/blog#webpage`,
    url: `${origin}/blog`,
    name: "YPN USA blog for loan officers",
    isPartOf: { "@id": `${origin}/#website` },
    mainEntity: {
      "@type": "ItemList",
      numberOfItems: posts.length,
      itemListElement: posts.map((post, i) => ({
        "@type": "ListItem",
        position: i + 1,
        url: `${origin}/blog/${post.slug}`,
        name: post.title,
      })),
    },
  };
}
