/**
 * Blog posts written for loan officers in a Central Valley city, linked from that city's territory page
 * so the posts and the page support each other. Each slug must be a published, indexable blog post
 * (checked in src/lib/territories.test.ts); the link text is the post's own title, so it cannot drift.
 */
const CENTRAL_VALLEY_HUB = "central-valley-financing-hub-fresno-visalia-dinuba";

export const TERRITORY_CITY_POSTS: Readonly<Record<string, readonly string[]>> = {
  fresno: ["fresno-mortgage-leads-for-high-converting-mlos", "fresno-93711-mlo-leads-ai-driven-insights", CENTRAL_VALLEY_HUB],
  visalia: [CENTRAL_VALLEY_HUB],
  clovis: [CENTRAL_VALLEY_HUB],
};
