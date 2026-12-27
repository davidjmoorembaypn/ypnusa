import { blogImageFor, postThumbAlt } from "@/lib/blog-images";

/**
 * 16:9 thumbnail of a post's header photo for post lists. The alt text comes from the post's
 * title, at the owner's request (Dec 26 2026). Trade-off: in a card that is one link, a screen
 * reader hears the title twice.
 */
export function PostThumb({ slug, title, eager = false, className = "" }: { slug: string; title: string; eager?: boolean; className?: string }) {
  const photo = blogImageFor(slug);
  if (!photo) return null;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={photo.thumb}
      width={480}
      height={270}
      alt={postThumbAlt(title)}
      loading={eager ? undefined : "lazy"}
      decoding="async"
      className={`aspect-[16/9] w-full rounded-2xl bg-slate-100 object-cover ${className}`}
    />
  );
}
