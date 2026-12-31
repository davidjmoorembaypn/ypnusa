import { condado } from "@/content/borrower-zip-pages-es";
import { PROPERTY_TAX_CONTEXT, type ZipLocalIntel } from "@/content/zip-local-intel";

const usd = (n: number) => `$${n.toLocaleString("en-US")}`;

/**
 * The shared borrower questions of zip-local-intel.ts in Spanish, from the same numbers. The English
 * list also has one for loan officers about holding a ZIP code, and one that repeats the page's own
 * "who can help me"; both are left out here.
 */
export function zipIntelFaqsEs(intel: ZipLocalIntel): Array<{ q: string; a: string }> {
  const { zip, city, demand, limits } = intel;
  const faqs: Array<{ q: string; a: string }> = [];
  if (intel.county) {
    const county = condado(intel.county);
    faqs.push(
      {
        q: `¿Cuáles son los límites de préstamo conforme y FHA de ${limits.year} en ${city}, CA ${zip}?`,
        a: `Para una casa de una unidad en el ${county}, el límite de préstamo conforme de ${limits.year} es ${usd(limits.conformingOneUnit)} y el límite FHA es ${usd(limits.fhaFloorOneUnit)}. Un préstamo que pasa del límite conforme es un préstamo jumbo. FHFA y HUD fijan los límites cada año y son más altos para propiedades de dos a cuatro unidades, así que confirme la cifra de su propiedad con un oficial de préstamos con licencia.`,
      },
      {
        q: `¿Cuánto es el impuesto a la propiedad de una casa en ${city} ${zip}?`,
        a: `La tasa base del impuesto a la propiedad en California es ${PROPERTY_TAX_CONTEXT.baseRatePct}% del valor fiscal, según la Proposición 13. Se le suman los bonos aprobados por los votantes y los cargos locales, así que una casa recién comprada en el ${county} muchas veces paga en total entre ${PROPERTY_TAX_CONTEXT.typicalLowPct}% y ${PROPERTY_TAX_CONTEXT.typicalHighPct}% del precio de compra al año. Es un estimado. La cantidad exacta depende de la propiedad, así que revise los registros del recaudador de impuestos del ${county}.`,
      },
      {
        q: `¿Hay ayuda para el pago inicial en ${city} ${zip}?`,
        a: "Los compradores elegibles de California pueden ver los programas de CalHFA. MyHome Assistance es un segundo préstamo con pagos aplazados que puede usarse para el pago inicial o los gastos de cierre, y Dream For All ayuda con el pago inicial a cambio de una parte de la plusvalía futura de la casa. Los dos tienen reglas de elegibilidad y de ingreso, los fondos de Dream For All son limitados y se abren por rondas, y las condiciones cambian, así que revise con CalHFA y con un prestamista participante qué está disponible ahora.",
      },
    );
  } else {
    faqs.push({
      q: `¿Cuáles son los límites de préstamo para una casa en el código postal ${zip}?`,
      a: `Los límites de préstamo conforme y FHA se fijan cada año por condado, y algunos condados tienen límites más altos que la base nacional. Busque el condado de ${zip} en la página de límites conformes de FHFA y en la de límites FHA de HUD, o pídale a un oficial de préstamos con licencia que confirme el límite de su propiedad.`,
    });
  }
  if (demand.basis !== "none") {
    faqs.push({
      q: `¿Cuántos hogares compran o se mudan al código postal ${zip} en 60 días típicos?`,
      a: `En 60 días típicos, alrededor de ${demand.buyers} hogares se mudan a una casa propia en ${city} ${zip} y alrededor de ${demand.movers_in} a una vivienda rentada. Son estimados de YPN USA con datos de la Encuesta sobre la Comunidad Estadounidense de la Oficina del Censo, de hogares que se mudaron en el último año. Son cifras ilustrativas del mercado, no un conteo de clientes ni un pronóstico.`,
    });
  }
  return faqs;
}
