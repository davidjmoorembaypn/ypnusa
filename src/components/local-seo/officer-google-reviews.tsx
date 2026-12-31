import type { Lang } from "@/lib/lang";
import type { PublicOfficerPage } from "@/lib/officer-profile";

/**
 * A loan officer's own Google reviews: Google's live card (name, star rating, number of reviews) when
 * they added it, and a link to every review. YPN USA never copies, picks or types a rating, so there is
 * nothing here to go out of date. The license link opens the regulators' own record; they publish no badge
 * for other sites to use, so there is a link and no logo. Renders nothing until the officer adds their Google profile.
 */
export function OfficerGoogleReviews({ officer, lang = "en", className = "mx-auto max-w-6xl px-6 pt-12" }: { officer: Pick<PublicOfficerPage, "profile" | "settings"> | null; lang?: Lang; className?: string }) {
  const { reviewsUrl, mapEmbedUrl } = officer?.settings ?? {};
  if (!officer || (!reviewsUrl && !mapEmbedUrl)) return null;
  const say = (en: string, es: string) => (lang === "es" ? es : en);
  const name = officer.profile.fullName;
  return (
    <section aria-labelledby="google-reviews-heading" className={className}>
      <div className={`grid gap-6 rounded-3xl border border-slate-200 bg-white p-6 ${mapEmbedUrl ? "lg:grid-cols-[1fr_1.2fr] lg:items-center" : ""}`}>
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-violet-700">{say("Google reviews", "Reseñas en Google")}</p>
          <h2 id="google-reviews-heading" className="mt-2 text-2xl font-semibold text-slate-900">
            {say(`What people say about ${name}`, `Lo que dicen de ${name}`)}
          </h2>
          <p className="mt-3 text-sm leading-6 text-slate-700">
            {say(
              "These come straight from Google. YPN USA doesn't pick, edit or score them.",
              "Vienen directamente de Google. YPN USA no las elige, edita ni califica.",
            )}
          </p>
          {reviewsUrl ? (
            <a
              href={reviewsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-5 inline-flex min-h-[48px] items-center rounded-full bg-violet-700 px-6 py-3 text-sm font-semibold text-white hover:bg-violet-800"
            >
              {say("Read the reviews on Google ↗", "Leer las reseñas en Google ↗")}
            </a>
          ) : null}
          <p className="mt-4 text-sm text-slate-700">
            NMLS #{officer.profile.nmlsId}{" · "}
            <a
              href={`https://www.nmlsconsumeraccess.org/EntityDetails.aspx/individual/${officer.profile.nmlsId}`}
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-violet-700 underline underline-offset-2 hover:text-violet-900"
            >
              {say("Check the license on NMLS Consumer Access ↗", "Revisar la licencia en NMLS Consumer Access ↗")}
            </a>
          </p>
        </div>
        {mapEmbedUrl ? (
          <iframe
            src={mapEmbedUrl}
            title={say(`${name} on Google Maps, with their rating`, `${name} en Google Maps, con su calificación`)}
            loading="lazy"
            referrerPolicy="no-referrer-when-downgrade"
            allowFullScreen
            className="h-72 w-full rounded-2xl border border-slate-200"
          />
        ) : null}
      </div>
    </section>
  );
}
