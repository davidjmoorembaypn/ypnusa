import type { Lang } from "@/lib/lang";

/** The words beside the "Watch my neighborhood" button, stored with each sign-up. A change needs the owner's approval. */
export function watchWording(lang: Lang, zip: string): string {
  return lang === "es"
    ? `Al presionar el botón, acepta recibir de YPN USA un correo al mes sobre ${zip}, que puede llevar el nombre del oficial de préstamos de ese código postal. Primero le pediremos que confirme. Sin llamadas ni mensajes de texto. No compartimos su correo con el oficial de préstamos. Puede dejar de recibirlos cuando quiera.`
    : `By pressing the button you agree to get one email a month about ${zip} from YPN USA. It may carry the name of that ZIP code's loan officer. We'll ask you to confirm first. No calls or texts. We don't give your email to the loan officer. Stop any time.`;
}
