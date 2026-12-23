import type { BlogPost } from "@/content/blog";

/** One of David's own YouTube videos (channel "Investing Success | ToInvested"), embedded on a pillar. */
export interface PillarVideo {
  id: string;
  title: string;
  /** One or two plain sentences on what the video covers, for VideoObject JSON-LD. */
  description: string;
  /** ISO 8601 with a UTC offset, as YouTube reports publishedAt. */
  uploadDate: string;
  /** ISO 8601 duration, e.g. PT2M28S. */
  duration: string;
}

/**
 * A pillar guide: a long post that is the hub for one topic. Its `html` uses `<h2 id="...">` on
 * every section so the page can build a jump-link table of contents, and `children` lists the
 * existing posts on the same topic; each of those links up to the pillar.
 */
export interface PillarPost extends BlogPost {
  pillar: true;
  /** Existing blog slugs on the same topic. Each child shows a "Part of the guide" link to this pillar. */
  children: readonly string[];
  video?: PillarVideo;
}
