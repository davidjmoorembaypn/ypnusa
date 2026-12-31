import type { Lang } from "@/lib/lang";

/**
 * A borrower-facing label for a funnel source, or null when there is nothing a borrower should
 * read. Funnel sources are internal tags ("city-fresno-ca", "zip-93720", "mortgage-loans",
 * "ypn_embed_canonical"); they are stored on the lead as they are and must never be shown raw.
 */
export function funnelSourceLabel(source: string | undefined, lang: Lang = "en"): string | null {
  if (!source) return null;
  const zip = /^zip-(\d{5})(-dpa)?$/.exec(source);
  if (zip && lang === "es") return `Código postal ${zip[1]}${zip[2] ? ", ayuda para el pago inicial" : ""}`;
  if (zip) return `ZIP code ${zip[1]}${zip[2] ? ", down payment help" : ""}`;
  const city = /^city-([a-z]+(?:-[a-z]+)*)-([a-z]{2})$/.exec(source);
  if (city) {
    const name = city[1]
      .split("-")
      .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
      .join(" ");
    return `${name}, ${city[2].toUpperCase()}`;
  }
  return null;
}
