import { borrowerZipPage, type BorrowerProgramKey, type BorrowerProgramSection, type BorrowerZipPageData } from "@/content/borrower-zip-pages";

/**
 * The hand-written borrower ZIP code pages in Spanish, served at /es/zip/<zip>. Written in plain
 * Spanish as spoken in the Central Valley, with usted. Facts, places and official sources come from
 * the English entry, so there is one place to correct a fact.
 *
 * When an English page changes, change its Spanish here too: borrower-zip-pages-es.test.ts compares
 * the two (same notes, same questions, same numbers) and fails when they drift apart. Never add a
 * machine-made page for a ZIP code that has no hand-written one.
 *
 * Compliance is the same as in English: no rate, no approval, no promise.
 */
interface SpanishText {
  areaLabel: string;
  intro: string;
  localNotes: Array<{ heading: string; body: string }>;
  programNotes: Record<BorrowerProgramKey, string>;
  /** In the English order. The "who can help me" question is written once, below. */
  faqs: Array<{ q: string; a: string }>;
}

/** The question every page has, in the place the English page has it. */
function whoCanHelp(city: string, zip: string): { q: string; a: string } {
  return {
    q: `¿Quién me puede ayudar a conseguir un préstamo para casa en ${city} ${zip}?`,
    a: `Empiece el formulario corto de esta página y un oficial de préstamos hipotecarios con licencia que atiende el código postal ${zip} le contactará. YPN USA es una plataforma de tecnología de mercadeo para oficiales de préstamos. No es un prestamista, no toma decisiones de crédito y no cotiza tasas.`,
  };
}

const intro = (start: string, area: string, options: string) =>
  `${start} Conteste unas preguntas y un oficial de préstamos hipotecarios con licencia que atiende ${area} le contactará para hablar de ${options}.`;

const TEXT: Record<string, SpanishText> = {
  "93291": {
    areaLabel: "el noroeste de Visalia y las zonas cercanas del condado de Tulare",
    intro: intro("¿Quiere comprar casa, obtener una preaprobación o refinanciar en el código postal 93291?", "el noroeste de Visalia", "préstamos FHA, VA, convencionales y opciones para su primera casa"),
    localNotes: [
      { heading: "¿Dirección de la ciudad o del condado?", body: "El código postal 93291 cubre el noroeste de Visalia y se extiende a zonas del condado de Tulare que no pertenecen a la ciudad. Tener una dirección 93291 no siempre significa que la casa está dentro de los límites de Visalia, y eso puede cambiar los servicios, las cuotas y los cargos especiales. Revise la propiedad con el tasador del condado de Tulare antes de confiar en un cálculo." },
      { heading: "Prepárese para el impuesto suplementario", body: "Cuando una casa cambia de dueño en California, el condado la vuelve a valuar, y el condado de Tulare manda una factura suplementaria del impuesto a la propiedad por la diferencia entre el valor anterior y el nuevo. Esa factura normalmente no se paga con la cuenta de depósito (escrow) de su hipoteca, así que aparte dinero para después del cierre." },
      { heading: "Casas en las orillas de la ciudad", body: "Algunas propiedades en las orillas del 93291 tienen terrenos más grandes, y unas cuantas usan pozo privado o fosa séptica. Los prestamistas y los valuadores revisan esos sistemas, y algunos programas tienen reglas propias para ellos. Algunas direcciones fuera de la ciudad también pueden estar en zonas rurales elegibles para USDA, lo que puede verificar en el sitio de elegibilidad de propiedades del USDA." },
      { heading: "Ingresos de temporada y del campo", body: "La agricultura es una parte importante del trabajo en el condado de Tulare. Si su ingreso es de temporada, viene del campo o cambia durante el año, los prestamistas normalmente revisan dos años para sacar un promedio. Lleve sus formularios W-2 o declaraciones de impuestos de los últimos dos años a la primera plática, para que el oficial de préstamos vea el panorama completo." },
    ],
    programNotes: {
      fha: "El límite FHA de este año para una casa de una unidad en el condado de Tulare está en los datos locales de abajo. Compárelo pronto con el precio que busca, porque un préstamo que pasa del límite no puede ser FHA.",
      va: "Los veteranos que compran en el 93291 pueden pedirle al oficial de préstamos que solicite el Certificado de Elegibilidad desde el principio, para tenerlo listo antes de hacer una oferta.",
      conventional: "Un préstamo convencional puede convenir a compradores del 93291 con mejor crédito o con 5% a 20% de pago inicial que quieren un seguro hipotecario que después puedan quitar.",
      "first-time": "Si es su primera casa en Visalia, pídale al oficial de préstamos que compare un préstamo FHA, uno convencional con pago inicial bajo y cualquier ayuda de CalHFA, lado a lado y para el mismo precio.",
      "pre-approval": "Tenga listos sus últimos dos talones de cheque, dos años de W-2 o declaraciones de impuestos y dos meses de estados de cuenta del banco. Son los papeles que la mayoría de los prestamistas piden primero.",
      refinance: "Los dueños de casa en el 93291 que compraron con FHA a veces refinancian a un préstamo convencional cuando ya tienen suficiente valor acumulado, para dejar de pagar el seguro hipotecario de FHA.",
    },
    faqs: [
      whoCanHelp("Visalia", "93291"),
      { q: "¿Puedo comprar casa en Visalia con un préstamo FHA?", a: "Sí, si usted y la propiedad cumplen las reglas de FHA y el préstamo no pasa del límite FHA del condado de Tulare. HUD pide al menos 3.5% de pago inicial a quienes cumplen sus reglas de puntaje de crédito, y los préstamos FHA llevan seguro hipotecario." },
      { q: "¿Necesito una preaprobación antes de hacer una oferta en el 93291?", a: "La ley no lo exige, pero muchos vendedores y agentes esperan una carta de preaprobación con la oferta. La preaprobación se basa en sus ingresos, ahorros, deudas y crédito. No es una aprobación final ni un compromiso de prestar." },
      { q: "¿Por qué me llegó otra factura de impuestos después de comprar en Visalia?", a: "Normalmente es el impuesto suplementario. El condado de Tulare vuelve a valuar la casa cuando cambia de dueño y cobra la diferencia entre el valor anterior y el nuevo. Muchas veces no se paga con la cuenta de depósito (escrow) de la hipoteca, así que prepárese para pagarlo después del cierre." },
    ],
  },
  "93230": {
    areaLabel: "Hanford, la cabecera del condado de Kings",
    intro: intro("¿Quiere comprar o refinanciar una casa en Hanford, código postal 93230?", "Hanford", "préstamos VA, FHA, convencionales y opciones para su primera casa"),
    localNotes: [
      { heading: "Mudanzas militares y préstamos VA", body: "La base naval aérea de Lemoore está al oeste de Hanford, y muchas familias militares compran en la zona. Si se muda por órdenes, dígale pronto al oficial de préstamos la fecha en que debe presentarse: la compra, el avalúo de VA y su mudanza tienen que coincidir. Los veteranos que ya usaron un préstamo VA pueden tener todavía parte de su beneficio para la siguiente casa." },
      { heading: "Casas antiguas y reglas de FHA", body: "Hanford tiene muchas casas antiguas cerca de su centro histórico. Los valuadores de FHA y VA revisan el estado de la casa y, en las construidas antes de 1978, la pintura descascarada normalmente se tiene que arreglar antes del cierre. Pida pronto una inspección para incluir las reparaciones en el trato." },
      { heading: "Registros del condado de Kings", body: "Hanford es la cabecera del condado de Kings. Las preguntas sobre impuestos, terrenos y valuación van con el tasador del condado de Kings. El condado vuelve a valuar la casa cuando se vende, y eso puede traer una factura suplementaria de impuestos después del cierre." },
    ],
    programNotes: {
      fha: "Quienes compran en Hanford con FHA deben comparar el límite FHA del condado de Kings, en los datos locales de abajo, con los precios que buscan antes de salir a ver casas.",
      va: "Los militares de la base de Lemoore muchas veces pueden empezar el Certificado de Elegibilidad y la preaprobación antes de que sus órdenes entren en vigor, para buscar casa en cuanto lleguen.",
      conventional: "Los hogares de Hanford con un ingreso militar y otro civil a veces comparan un préstamo convencional con uno VA. La mejor opción depende del beneficio disponible, el pago inicial y la cuota de financiamiento.",
      "first-time": "Quien compra su primera casa en Hanford puede pedirle al oficial de préstamos los números de la misma casa con FHA, con un convencional de 3% de pago inicial y con cualquier ayuda de CalHFA, lado a lado.",
      "pre-approval": "Si se está mudando a Hanford, tener la preaprobación antes de llegar les muestra a los vendedores que está preparado, aunque compre desde otra ciudad.",
      refinance: "Los dueños de casa en Hanford con un préstamo VA pueden preguntar por el refinanciamiento VA para reducir la tasa de interés (IRRRL), que normalmente pide menos papeleo que un refinanciamiento completo.",
    },
    faqs: [
      { q: "¿Puedo usar un préstamo VA para comprar casa en Hanford, cerca de la base de Lemoore?", a: "Sí, si es elegible para los beneficios de préstamo VA y la casa cumple las reglas de VA. Los compradores elegibles muchas veces pueden comprar sin pago inicial y sin seguro hipotecario mensual, y puede aplicar una cuota de financiamiento de VA a menos que esté exento." },
      { q: "¿Una casa antigua de Hanford puede pasar el avalúo de FHA?", a: "Puede. Los valuadores de FHA revisan que la casa sea segura, firme y habitable. En las casas construidas antes de 1978, la pintura descascarada normalmente se tiene que reparar antes del cierre, así que una inspección temprana ayuda." },
      whoCanHelp("Hanford", "93230"),
    ],
  },
  "93274": {
    areaLabel: "la ciudad de Tulare",
    intro: intro("¿Quiere comprar casa, obtener una preaprobación o refinanciar en Tulare, código postal 93274?", "Tulare", "préstamos FHA, convencionales, VA y opciones para su primera casa"),
    localNotes: [
      { heading: "Ingresos del campo y las lecherías", body: "Las lecherías y la agricultura son una gran parte de la economía de Tulare. Si es dueño de un rancho o una lechería, los prestamistas normalmente piden dos años de declaraciones de impuestos personales y del negocio, incluido el Anexo F (Schedule F), y promedian el ingreso. A los trabajadores del campo que cobran por temporada también se les suele revisar un historial de dos años." },
      { heading: "Casas nuevas y costos de la comunidad", body: "Cuando vea fraccionamientos nuevos en Tulare, pregunte si la casa tiene cuotas de asociación de dueños (HOA) o un impuesto especial, como el de un distrito de instalaciones comunitarias. Esos costos cuentan en el pago mensual que el prestamista usa para calificarle." },
      { heading: "Revise el terreno, no solo el código postal", body: "Una dirección 93274 puede estar dentro de la ciudad de Tulare o en una zona del condado de Tulare fuera de la ciudad. Eso cambia los servicios y los cargos locales, así que busque la propiedad con el tasador del condado de Tulare y con la ciudad de Tulare antes de confiar en un cálculo." },
    ],
    programNotes: {
      fha: "FHA es una opción común para compradores de Tulare con un pago inicial más bajo. Compare el límite FHA del condado de Tulare, en los datos locales de abajo, con el precio de la casa.",
      va: "Los veteranos que compran en Tulare pueden pedirle al oficial de préstamos que solicite primero el Certificado de Elegibilidad, para tener listo el préstamo VA cuando encuentren casa.",
      conventional: "Los compradores de Tulare con ingreso estable y 5% o más de pago inicial muchas veces comparan un préstamo convencional, porque su seguro hipotecario se puede quitar después.",
      "first-time": "Si es su primera casa en Tulare, lleve dos años de W-2 o declaraciones de impuestos a la primera llamada, sobre todo si sus horas o su pago cambian con la temporada.",
      "pre-approval": "Los dueños de ranchos y lecherías deben esperar que la preaprobación tarde más, porque el prestamista revisa las declaraciones del negocio además de las personales.",
      refinance: "Los dueños de casa en Tulare que compraron con FHA a veces refinancian a un préstamo convencional cuando ya tienen suficiente valor acumulado, para dejar de pagar el seguro hipotecario de FHA.",
    },
    faqs: [
      { q: "¿Puedo obtener una hipoteca en Tulare si mi ingreso viene de una lechería o un rancho?", a: "Sí. Los prestamistas normalmente promedian dos años de ingresos de sus declaraciones de impuestos, incluido el Anexo F (Schedule F) para ingresos agrícolas, y pueden pedir las declaraciones del negocio si usted es el dueño. A los trabajadores de temporada se les suele revisar un historial de dos años." },
      { q: "¿Las casas nuevas de Tulare tienen costos mensuales adicionales?", a: "Algunas sí. Las casas en fraccionamientos nuevos pueden tener cuotas de asociación de dueños (HOA) o un impuesto especial, como el de un distrito de instalaciones comunitarias. Pregunte por esas cantidades antes de hacer una oferta, porque afectan cuánto le pueden prestar." },
      whoCanHelp("Tulare", "93274"),
    ],
  },
  "93618": {
    areaLabel: "Dinuba y el norte del condado de Tulare",
    intro: intro("¿Quiere comprar o refinanciar una casa en Dinuba, código postal 93618?", "Dinuba", "préstamos FHA, convencionales, VA, USDA y opciones para su primera casa"),
    localNotes: [
      { heading: "Cerca de la línea del condado", body: "Dinuba está en el condado de Tulare, mientras que su vecina Reedley está en el condado de Fresno. Si busca casa en las dos ciudades, el impuesto a la propiedad, los cargos especiales y algunos programas locales vienen de condados distintos, así que compare cada casa con los registros de su propio condado." },
      { heading: "Verifique si aplica USDA", body: "Los préstamos para casa del USDA pueden permitir comprar sin pago inicial en zonas rurales elegibles, para compradores que no pasan de los límites de ingreso del programa. Algunas casas en Dinuba y sus alrededores pueden calificar. El sitio de elegibilidad de propiedades del USDA muestra si una dirección específica califica." },
      { heading: "Un mercado más pequeño", body: "Dinuba tiene menos casas en venta que Fresno o Visalia, así que una buena casa se puede vender rápido. Obtener la preaprobación antes de empezar a buscar le permite hacer una oferta cuando salga la casa indicada." },
    ],
    programNotes: {
      fha: "Muchos compradores de Dinuba usan FHA por su pago inicial más bajo. Compare el límite FHA del condado de Tulare, en los datos locales de abajo, con los precios que busca.",
      va: "Los veteranos que compran en Dinuba pueden empezar con el Certificado de Elegibilidad, que el oficial de préstamos normalmente puede solicitar por usted.",
      conventional: "Si tiene 5% o más de pago inicial, pídale al oficial de préstamos que compare un préstamo convencional, cuyo seguro hipotecario se puede quitar después.",
      "first-time": "Quien compra su primera casa en Dinuba puede pedirle al oficial de préstamos que compare FHA, USDA si la dirección es elegible, un convencional con 3% de pago inicial y cualquier ayuda de CalHFA para la misma casa.",
      "pre-approval": "Como hay menos casas en venta en Dinuba, tenga lista su carta de preaprobación antes de visitar casas, para poder hacer la oferta el mismo día si hace falta.",
      refinance: "Los dueños de casa en Dinuba que compraron con FHA o USDA pueden preguntar si un refinanciamiento bajaría el pago o quitaría el seguro hipotecario cuando ya haya suficiente valor acumulado.",
    },
    faqs: [
      { q: "¿Puedo comprar casa en Dinuba sin pago inicial?", a: "Es posible. Los préstamos USDA pueden permitirlo a compradores elegibles en zonas rurales elegibles, y los préstamos VA a veteranos y militares elegibles. Verifique la dirección en el sitio de elegibilidad de propiedades del USDA y pregúntele al oficial de préstamos qué programas le convienen." },
      { q: "¿Dinuba está en el condado de Tulare o en el de Fresno?", a: "Dinuba está en el condado de Tulare. Reedley, que queda cerca, está en el condado de Fresno, así que casas a pocas millas de distancia pueden tener impuestos y programas de condados distintos." },
      whoCanHelp("Dinuba", "93618"),
    ],
  },
  "93654": {
    areaLabel: "Reedley y la zona del río Kings",
    intro: intro("¿Quiere comprar o refinanciar una casa en Reedley, código postal 93654?", "Reedley", "préstamos FHA, convencionales, VA y opciones para su primera casa"),
    localNotes: [
      { heading: "Revise el mapa de inundaciones", body: "Reedley está a la orilla del río Kings, y algunas propiedades cerca del río pueden estar en una zona de inundación de FEMA. Si la casa está en una zona de alto riesgo de inundación, los prestamistas exigen seguro contra inundaciones en la mayoría de las hipotecas, y eso aumenta el costo mensual. Busque la dirección en el centro de mapas de inundación de FEMA antes de hacer una oferta." },
      { heading: "Casas en terreno agrícola", body: "Algunas casas de la zona de Reedley vienen con huertas o viñedos. La mayoría de los préstamos para casa cubren la vivienda y un terreno residencial normal, no un rancho en operación, así que una propiedad con tierra que produce ingresos puede necesitar otro tipo de financiamiento. Háblele del terreno al oficial de préstamos desde el principio." },
      { heading: "Condado de Fresno, junto al de Tulare", body: "Reedley está en el condado de Fresno, mientras que su vecina Dinuba está en el de Tulare. Si compara casas en las dos ciudades, los impuestos y los cargos vienen de condados distintos, así que revise cada propiedad con el tasador de su condado." },
    ],
    programNotes: {
      fha: "Quienes compran en Reedley con FHA deben comparar el límite FHA del condado de Fresno, en los datos locales de abajo, con los precios que buscan antes de salir a ver casas.",
      va: "Los veteranos que compran en Reedley pueden pedir que el oficial de préstamos solicite primero el Certificado de Elegibilidad, para tener listo el préstamo VA cuando salga la casa indicada.",
      conventional: "Si una casa de Reedley necesita seguro contra inundaciones, pídale al oficial de préstamos que le muestre el pago mensual completo, con ese seguro incluido, al comparar tipos de préstamo.",
      "first-time": "Quien compra su primera casa en Reedley puede pedirle al oficial de préstamos que compare FHA, un convencional con 3% de pago inicial y cualquier ayuda de CalHFA para el mismo precio.",
      "pre-approval": "La preaprobación para una casa en Reedley también depende de la propiedad, así que avise pronto al oficial de préstamos si la casa tiene mucho terreno, pozo o está en zona de inundación.",
      refinance: "Los dueños de casa en Reedley pueden preguntar si un refinanciamiento bajaría el pago, acortaría el plazo o quitaría el seguro hipotecario cuando ya haya suficiente valor acumulado.",
    },
    faqs: [
      { q: "¿Necesito seguro contra inundaciones para comprar casa en Reedley?", a: "Solo si la casa está en una zona de alto riesgo de inundación de FEMA, como puede pasar con algunas propiedades cerca del río Kings. En ese caso los prestamistas exigen seguro contra inundaciones en la mayoría de las hipotecas. Verifique la dirección en el centro de mapas de inundación de FEMA." },
      { q: "¿Puedo obtener un préstamo normal para una casa de Reedley con huerta?", a: "A veces. La mayoría de los préstamos para casa financian la vivienda y un terreno normal, no un rancho en operación. Una propiedad con tierra que produce ingresos puede necesitar otro tipo de préstamo, así que dele los detalles pronto al oficial de préstamos." },
      whoCanHelp("Reedley", "93654"),
    ],
  },
  "93637": {
    areaLabel: "Madera, justo al norte de Fresno",
    intro: intro("¿Quiere comprar o refinanciar una casa en Madera, código postal 93637?", "Madera", "préstamos FHA, convencionales, VA y opciones para su primera casa"),
    localNotes: [
      { heading: "Vivir en Madera y trabajar en Fresno", body: "Muchos compradores de Madera viajan a trabajar a Fresno. Madera está en el condado de Madera, no en el de Fresno, así que los impuestos a la propiedad, los cargos y algunos programas locales siguen las reglas del condado de Madera. Compare las casas de los dos lados de la línea con los registros de cada condado." },
      { heading: "Calcule el impuesto suplementario", body: "Los condados de California vuelven a valuar la casa cuando se vende y mandan una factura suplementaria por la diferencia. El tasador del condado de Madera tiene una calculadora en línea para estimarla, así que puede preparar ese gasto antes del cierre y no después." },
      { heading: "Casas prefabricadas", body: "Si está viendo una casa prefabricada en Madera o sus alrededores, las opciones de préstamo dependen de si está sobre una base permanente y se vende junto con el terreno. Pregúntele al oficial de préstamos qué programas sirven para esa casa antes de hacer una oferta." },
    ],
    programNotes: {
      fha: "Quienes compran en Madera con FHA deben comparar el límite FHA del condado de Madera, en los datos locales de abajo, con los precios que buscan.",
      va: "Los veteranos que compran en Madera pueden empezar con el Certificado de Elegibilidad, que el oficial de préstamos normalmente puede solicitar por usted.",
      conventional: "Si tiene 5% o más de pago inicial, pídale al oficial de préstamos que compare un préstamo convencional para su casa en Madera, porque su seguro hipotecario se puede quitar después.",
      "first-time": "Quien compra su primera casa en Madera puede pedirle al oficial de préstamos los números de la misma casa con FHA, con un convencional de 3% de pago inicial y con cualquier ayuda de CalHFA, lado a lado.",
      "pre-approval": "Si trabaja en Fresno y compra en Madera, tenga listos sus talones de cheque, W-2 y estados de cuenta: la preaprobación se basa en su ingreso, sin importar dónde trabaje.",
      refinance: "Los dueños de casa en Madera que compraron con FHA a veces refinancian a un préstamo convencional cuando ya tienen suficiente valor acumulado, para dejar de pagar el seguro hipotecario de FHA.",
    },
    faqs: [
      { q: "¿Madera está en el condado de Fresno?", a: "No. Madera está en el condado de Madera, justo al norte de Fresno. Los impuestos a la propiedad y algunos programas locales siguen las reglas del condado de Madera, así que revise la propiedad con el tasador de ese condado." },
      { q: "¿Cómo calculo el impuesto suplementario de una casa en Madera?", a: "El tasador del condado de Madera ofrece una calculadora en línea. La factura cubre la diferencia entre el valor anterior y el nuevo después de la venta, y muchas veces no se paga con la cuenta de depósito (escrow) de la hipoteca." },
      whoCanHelp("Madera", "93637"),
    ],
  },
  "93277": {
    areaLabel: "el sur y el oeste de Visalia",
    intro: intro("¿Quiere comprar, obtener una preaprobación o refinanciar en Visalia, código postal 93277?", "Visalia", "préstamos FHA, VA, convencionales y opciones para condominios y propiedades de varias unidades"),
    localNotes: [
      { heading: "Casas de dos a cuatro unidades", body: "¿Quiere comprar un dúplex, tríplex o cuádruplex y vivir en una de las unidades? Los préstamos FHA y convencionales pueden financiar propiedades de dos a cuatro unidades donde usted vive, con límites más altos que los de una casa de una sola familia. El prestamista puede contar parte de la renta esperada de las otras unidades como ingreso suyo." },
      { heading: "Condominios y casas adosadas", body: "En un condominio o una casa adosada (townhome), el préstamo depende del proyecto tanto como de usted. FHA exige que el proyecto esté aprobado por FHA, y los prestamistas revisan el presupuesto y el seguro de la asociación de dueños (HOA). Pida pronto el nombre de la HOA para que el oficial de préstamos la pueda revisar." },
      { heading: "Registros del condado de Tulare", body: "Antes de confiar en un cálculo de impuestos para una casa del 93277, busque la propiedad con el tasador del condado de Tulare. La venta hace que se vuelva a valuar, y la factura suplementaria que sigue muchas veces no se paga con la cuenta de depósito (escrow)." },
    ],
    programNotes: {
      fha: "En el 93277, FHA también puede financiar un dúplex, tríplex o cuádruplex donde viva el dueño, hasta los límites más altos para varias unidades del condado de Tulare.",
      va: "Los veteranos pueden usar un préstamo VA para una propiedad de dos a cuatro unidades en Visalia si viven en una de ellas.",
      conventional: "El préstamo convencional es muchas veces la opción para un condominio de Visalia cuyo proyecto no está aprobado por FHA.",
      "first-time": "Quien compra su primera casa en el sur de Visalia y compara un condominio con una casa puede pedirle al oficial de préstamos los números de las dos, con las cuotas de HOA incluidas.",
      "pre-approval": "Si piensa comprar una propiedad de varias unidades, dígaselo al oficial de préstamos antes de la preaprobación, porque la renta y las reservas cambian los números.",
      refinance: "Los dueños de rentas y propiedades de varias unidades en Visalia pueden preguntar qué opciones de refinanciamiento hay cuando ya no viven en la propiedad.",
    },
    faqs: [
      { q: "¿Puedo comprar un dúplex en Visalia con un préstamo FHA?", a: "Sí, si va a vivir en una de las unidades y usted y la propiedad cumplen las reglas de FHA. Los límites FHA para propiedades de dos a cuatro unidades son más altos que para una casa de una sola familia, y parte de la renta esperada puede contar como ingreso." },
      { q: "¿Puedo usar un préstamo FHA para un condominio en Visalia?", a: "Solo si el proyecto del condominio está aprobado por FHA. Un oficial de préstamos puede revisar el proyecto, y un préstamo convencional puede funcionar cuando no lo está." },
      whoCanHelp("Visalia", "93277"),
    ],
  },
  "93631": {
    areaLabel: "Kingsburg, entre Fresno y Visalia",
    intro: intro("¿Quiere comprar, obtener una preaprobación o refinanciar en Kingsburg, código postal 93631?", "Kingsburg", "préstamos FHA, convencionales, VA y opciones para su primera casa"),
    localNotes: [
      { heading: "Viajar por la autopista 99", body: "Kingsburg está sobre la autopista 99, entre Fresno y Visalia, y muchos compradores viajan a su trabajo. Los prestamistas revisan todas sus deudas mensuales, incluido el pago del carro, así que un préstamo nuevo para un vehículo antes del cierre puede bajar la cantidad que le presten. Espere a que cierre el préstamo antes de sacar crédito nuevo." },
      { heading: "Pida pronto cotizaciones de seguro", body: "Los prestamistas exigen seguro de casa antes del cierre, y en California algunas aseguradoras han reducido las pólizas nuevas. Empiece a pedir cotizaciones en cuanto tenga contrato, y pregúntele a su agente por el plan FAIR de California si es difícil encontrar cobertura normal." },
      { heading: "Registros del condado de Fresno", body: "Kingsburg está en el condado de Fresno. Revise el valor y los impuestos de la propiedad con el tasador del condado de Fresno, y prepárese para la factura suplementaria que normalmente llega después de comprar." },
    ],
    programNotes: {
      fha: "Quienes compran en Kingsburg con FHA deben comparar el límite FHA del condado de Fresno, en los datos locales de abajo, con los precios que buscan.",
      va: "Los veteranos que compran en Kingsburg pueden pedir que el oficial de préstamos solicite el Certificado de Elegibilidad desde el principio.",
      conventional: "Con 5% o más de pago inicial, un préstamo convencional para una casa en Kingsburg puede llevar un seguro hipotecario que se quita después.",
      "first-time": "Quien compra su primera casa en Kingsburg debe esperar hasta después del cierre para sacar crédito nuevo, como un préstamo de carro.",
      "pre-approval": "Su preaprobación en Kingsburg supone que sus deudas siguen igual, así que avise al oficial de préstamos antes de aceptar un pago nuevo.",
      refinance: "Los dueños de casa en Kingsburg pueden preguntar si un refinanciamiento bajaría el pago o quitaría el seguro hipotecario cuando ya haya suficiente valor acumulado.",
    },
    faqs: [
      { q: "¿Un préstamo de carro afecta mi hipoteca en Kingsburg?", a: "Puede afectarla. Los prestamistas cuentan sus deudas mensuales para decidir cuánto le pueden prestar, así que un pago nuevo de carro puede bajar la cantidad. Evite el crédito nuevo hasta que cierre su préstamo." },
      { q: "¿Qué hago si no encuentro seguro para una casa en Kingsburg?", a: "Empiece pronto a pedir cotizaciones y pregúntele a un agente por otras aseguradoras. El plan FAIR de California es una opción de último recurso, y el Departamento de Seguros de California tiene consejos para buscar cobertura." },
      whoCanHelp("Kingsburg", "93631"),
    ],
  },
  "93662": {
    areaLabel: "Selma, la capital mundial de la pasa",
    intro: intro("¿Quiere comprar, obtener una preaprobación o refinanciar en Selma, código postal 93662?", "Selma", "préstamos FHA, convencionales, VA y opciones para su primera casa"),
    localNotes: [
      { heading: "Comprar en familia", body: "Muchas familias de Selma compran juntas. FHA permite que un familiar que no va a vivir en la casa sea codeudor, lo que puede ayudarle a calificar. Todos los que firman el préstamo son responsables del pago, así que tomen la decisión juntos." },
      { heading: "Dinero regalado para el pago inicial", body: "El dinero del pago inicial muchas veces puede ser un regalo de un familiar. Los prestamistas necesitan una carta de regalo firmada y comprobantes de cómo llegó el dinero a su cuenta, así que no deposite cantidades grandes en efectivo sin hablar antes con el oficial de préstamos." },
      { heading: "Revise la propiedad en el condado de Fresno", body: "Selma está en el condado de Fresno. Busque la propiedad con el tasador del condado de Fresno antes de confiar en un cálculo de impuestos, y aparte dinero para la factura suplementaria después del cierre." },
    ],
    programNotes: {
      fha: "Quienes compran en Selma con FHA pueden agregar como codeudor a un familiar que no va a vivir en la casa, dentro de las reglas de FHA.",
      va: "Los veteranos que compran en Selma pueden empezar con el Certificado de Elegibilidad, que el oficial de préstamos normalmente puede solicitar por usted.",
      conventional: "Los préstamos convencionales también aceptan dinero regalado por la familia para el pago inicial, con una carta de regalo.",
      "first-time": "Si compra su primera casa en Selma con ayuda de su familia, hable con el oficial de préstamos antes de mover el dinero, para que quede bien documentado.",
      "pre-approval": "Para su preaprobación en Selma, lleve dos meses de estados de cuenta del banco y explique desde el principio cualquier depósito grande.",
      refinance: "Los dueños de casa en Selma que compraron con un familiar como codeudor pueden preguntar si un refinanciamiento podría quitarlo del préstamo cuando su propio ingreso alcance.",
    },
    faqs: [
      { q: "¿Mis papás me pueden ayudar a comprar casa en Selma?", a: "Sí. Pueden regalarle dinero para el pago inicial con una carta de regalo firmada o, con FHA, ser codeudores sin vivir en la casa. En cualquier caso, hable con el oficial de préstamos antes de mover el dinero." },
      { q: "¿Por qué el prestamista pregunta por los depósitos grandes?", a: "Los prestamistas tienen que documentar de dónde viene su pago inicial. Un depósito grande en efectivo sin comprobantes puede no contar, así que guarde los papeles y pregunte antes." },
      whoCanHelp("Selma", "93662"),
    ],
  },
  "93720": {
    areaLabel: "el norte de Fresno, cerca de Woodward Park",
    intro: intro("¿Quiere comprar, obtener una preaprobación o refinanciar en Fresno, código postal 93720?", "Fresno", "préstamos FHA, convencionales, jumbo, VA y opciones para refinanciar"),
    localNotes: [
      { heading: "¿Conforme o jumbo?", body: "Algunas casas del norte de Fresno tienen precios cerca o por encima del límite de préstamo conforme de este año para el condado de Fresno, que aparece en los datos locales de abajo. Un préstamo que pasa de ese límite es un préstamo jumbo, que normalmente pide un pago inicial más grande y más reservas en efectivo. Compare con el límite la cantidad del préstamo, no el precio." },
      { heading: "Vender una casa para comprar la siguiente", body: "Muchos compradores del 93720 ya tienen casa y buscan una más grande. Puede hacer una oferta que dependa de vender su casa actual, o preguntarle al oficial de préstamos si puede calificar con los dos pagos por un tiempo corto. Cada opción cambia qué tan fuerte se ve su oferta." },
      { heading: "Comunidades con HOA", body: "Algunos vecindarios del norte de Fresno tienen asociación de dueños (HOA). La cuota mensual cuenta en el pago que el prestamista usa para calificarle, así que averigüe la cantidad antes de hacer una oferta." },
    ],
    programNotes: {
      fha: "En el 93720, revise pronto el límite FHA del condado de Fresno que aparece abajo, porque algunos precios del norte de Fresno lo pasan.",
      va: "Los préstamos VA para compradores elegibles con su beneficio completo no tienen límite de préstamo de VA, lo que puede importar en las casas más caras del norte de Fresno.",
      conventional: "Los compradores del norte de Fresno que están cerca del límite conforme a veces pueden quedar por debajo con un pago inicial un poco más grande y evitar un préstamo jumbo.",
      "first-time": "Quien compra su primera casa en el norte de Fresno puede pedirle al oficial de préstamos que compare FHA, un convencional con 3% de pago inicial y cualquier ayuda de CalHFA para el mismo precio.",
      "pre-approval": "Si va a vender una casa para comprar en el 93720, dígaselo al oficial de préstamos, porque su hipoteca actual cuenta en la preaprobación hasta que se pague.",
      refinance: "Los dueños de casa del norte de Fresno con un préstamo jumbo pueden preguntar si es posible refinanciar a un préstamo conforme cuando el saldo baje del límite.",
    },
    faqs: [
      { q: "¿Cuál es el límite de préstamo conforme en el norte de Fresno?", a: "El límite conforme de este año para una casa de una unidad en el condado de Fresno está en los datos locales de esta página. Un préstamo que lo pasa es un préstamo jumbo, con sus propias reglas de pago inicial y reservas." },
      { q: "¿Puedo comprar en el 93720 antes de vender mi casa actual?", a: "Es posible. Puede hacer una oferta que dependa de la venta, o el oficial de préstamos puede revisar si califica con los dos pagos por un tiempo. Cada opción afecta su oferta y su presupuesto." },
      whoCanHelp("Fresno", "93720"),
    ],
  },
  "93612": {
    areaLabel: "el centro de Clovis",
    intro: intro("¿Quiere comprar, obtener una preaprobación o refinanciar en Clovis, código postal 93612?", "Clovis", "préstamos FHA, convencionales, VA y opciones para casas nuevas y para refinanciar"),
    localNotes: [
      { heading: "Verifique el distrito escolar por dirección", body: "Muchas familias buscan casa en Clovis por sus escuelas. La escuela asignada depende de la dirección, no del código postal, así que confirme con el distrito escolar cuáles le tocan a la casa exacta antes de comprar." },
      { heading: "Comprar directo del constructor", body: "Los constructores de la zona de Clovis a veces ofrecen incentivos por usar a su prestamista preferido. Usted es libre de elegir a su propio prestamista, así que compare la oferta completa, incluida la tasa, los cargos y el incentivo, antes de decidir." },
      { heading: "Impuestos del condado de Fresno", body: "Clovis está en el condado de Fresno. Revise la propiedad con el tasador del condado de Fresno y pregunte si una casa nueva tiene impuestos o cargos especiales, que cuentan en su pago mensual." },
    ],
    programNotes: {
      fha: "Quienes compran en Clovis con FHA deben comparar el límite FHA del condado de Fresno, en los datos locales de abajo, con los precios que buscan.",
      va: "Los veteranos que compran una casa nueva en Clovis pueden usar un préstamo VA cuando la casa esté terminada y pase el avalúo de VA.",
      conventional: "Los préstamos convencionales son comunes para casas nuevas en Clovis, sobre todo cuando se tiene 5% o más de pago inicial.",
      "first-time": "Quien compra su primera casa en Clovis puede pedirle al oficial de préstamos que compare el incentivo del constructor con un préstamo de otro prestamista, lado a lado.",
      "pre-approval": "Los constructores de Clovis muchas veces piden una preaprobación antes de firmar el contrato de compra, así que consiga la suya antes de visitar casas modelo.",
      refinance: "Los dueños de casa en Clovis pueden preguntar si un refinanciamiento bajaría el pago o quitaría el seguro hipotecario cuando ya haya suficiente valor acumulado.",
    },
    faqs: [
      { q: "¿Tengo que usar al prestamista del constructor para una casa nueva en Clovis?", a: "No. El constructor puede ofrecer incentivos por usar a su prestamista preferido, pero usted puede elegir el suyo. Compare el costo total de cada oferta antes de decidir." },
      { q: "¿Un código postal de Clovis garantiza cierta escuela?", a: "No. La escuela depende de la dirección exacta. Verifique con el distrito escolar cuáles le tocan a la casa antes de comprar." },
      whoCanHelp("Clovis", "93612"),
    ],
  },
  "93292": {
    areaLabel: "el noreste de Visalia",
    intro: intro("¿Quiere comprar, obtener una preaprobación o refinanciar en Visalia, código postal 93292?", "Visalia", "préstamos FHA, VA, convencionales y opciones para refinanciar"),
    localNotes: [
      { heading: "Casas con una vivienda adicional", body: "California facilita construir viviendas adicionales en el mismo terreno (ADU, o casita). Si la casa que quiere tiene una ADU legal, algunos préstamos convencionales pueden contar parte de su renta como ingreso suyo. La ADU debe tener permiso, así que pídale los papeles al vendedor." },
      { heading: "Paneles solares: ¿propios o rentados?", body: "Muchas casas de Visalia tienen paneles solares. Los paneles propios normalmente quedan como parte de la casa, pero los rentados o con préstamo traen un contrato que usted y el prestamista deben revisar, y un préstamo solar registrado como gravamen puede tener que pagarse o resolverse antes del cierre. Pregúntele pronto al vendedor de qué tipo son." },
      { heading: "Revise si la factura de impuestos tiene cargos", body: "Algunas facturas del impuesto a la propiedad traen cargos adicionales, como un préstamo PACE para mejoras de energía. La mayoría de los prestamistas exigen pagar el gravamen PACE antes de cerrar una compra o un refinanciamiento, así que revise la factura actual en los registros del condado de Tulare antes de hacer una oferta." },
    ],
    programNotes: {
      fha: "Quienes compran en el noreste de Visalia con FHA deben comparar el límite FHA del condado de Tulare, en los datos locales de abajo, con los precios que buscan.",
      va: "Si una casa del 93292 tiene paneles solares rentados, el avalúo de VA y la revisión del préstamo también verán ese contrato, así que compártalo pronto.",
      conventional: "Un préstamo convencional puede contar como ingreso suyo parte de la renta de una ADU legal en una casa del 93292.",
      "first-time": "Quien compra su primera casa en el noreste de Visalia puede pedirle al oficial de préstamos que compare FHA, un convencional con 3% de pago inicial y cualquier ayuda de CalHFA para el mismo precio.",
      "pre-approval": "Si piensa usar la renta de una ADU para calificar en el 93292, dígaselo al oficial de préstamos antes de la preaprobación, para que use el préstamo correcto.",
      refinance: "Los dueños de casa en el 93292 con un cargo PACE deben saber que normalmente hay que pagarlo al refinanciar, lo que afecta el efectivo necesario o la cantidad del préstamo nuevo.",
    },
    faqs: [
      { q: "¿La renta de una ADU me ayuda a calificar para una hipoteca en Visalia?", a: "A veces. Algunos préstamos convencionales pueden contar parte de la renta de una ADU legal y con permiso en una casa de una sola familia. Pregúntele al oficial de préstamos cuáles lo permiten." },
      { q: "¿Los paneles solares rentados afectan la compra de una casa en Visalia?", a: "Pueden afectarla. Los paneles rentados o un préstamo solar registrado traen un contrato que el prestamista tiene que revisar, y algunos se deben pagar o transferir antes del cierre. Pídale pronto los papeles al vendedor." },
      whoCanHelp("Visalia", "93292"),
    ],
  },
  "93611": {
    areaLabel: "el norte y el este de Clovis",
    intro: intro("¿Quiere comprar, obtener una preaprobación o refinanciar en Clovis, código postal 93611?", "Clovis", "préstamos FHA, convencionales, VA y opciones para casas nuevas"),
    localNotes: [
      { heading: "Impuestos especiales en vecindarios nuevos", body: "Algunos vecindarios nuevos de Clovis están en un distrito de instalaciones comunitarias, conocido como Mello-Roos, que agrega un impuesto especial a la factura del impuesto a la propiedad. Ese impuesto cuenta en el pago mensual que el prestamista usa para calificarle, así que pregúntele la cantidad al vendedor o al constructor." },
      { heading: "Usar ahorros de retiro para el pago inicial", body: "Si parte de su pago inicial viene de un 401(k) o una cuenta IRA, el prestamista querrá los estados de cuenta y los papeles del préstamo o del retiro. El pago de un préstamo del 401(k) puede contar como deuda mensual, así que pregúntele al oficial de préstamos cómo cambia lo que le pueden prestar antes de sacar el dinero." },
      { heading: "Registros del condado de Fresno", body: "Clovis está en el condado de Fresno. Revise con el tasador del condado de Fresno el valor, los impuestos especiales y los cargos de la casa antes de confiar en un cálculo." },
    ],
    programNotes: {
      fha: "Quienes compran en el 93611 con FHA deben comparar el límite FHA del condado de Fresno, en los datos locales de abajo, con los precios que buscan.",
      va: "Los veteranos que compran en el norte de Clovis pueden usar un préstamo VA para una casa nueva en un distrito Mello-Roos. El impuesto especial es parte del pago que revisa el prestamista.",
      conventional: "Muchos compradores del 93611 comparan un préstamo convencional, sobre todo con 5% o más de pago inicial, porque su seguro hipotecario se puede quitar después.",
      "first-time": "Quien compra su primera casa en el norte de Clovis debe preguntar la cantidad del impuesto especial de cada casa que le guste, porque cambia el costo mensual.",
      "pre-approval": "Si su pago inicial viene de una cuenta de retiro, lleve esos estados de cuenta a la preaprobación para que el oficial de préstamos lo tome en cuenta.",
      refinance: "Los dueños de casa en el norte de Clovis pueden preguntar si un refinanciamiento bajaría el pago o quitaría el seguro hipotecario cuando ya haya suficiente valor acumulado.",
    },
    faqs: [
      { q: "¿Qué es Mello-Roos en una casa de Clovis?", a: "Es un impuesto especial de un distrito de instalaciones comunitarias, usado en algunos vecindarios nuevos para pagar cosas como calles y escuelas. Aparece en la factura del impuesto a la propiedad y cuenta en el costo mensual de su casa." },
      { q: "¿Puedo usar mi 401(k) para el pago inicial en Clovis?", a: "Muchas veces sí, con un préstamo del 401(k) o con un retiro. El prestamista necesitará los papeles, y el pago de un préstamo del 401(k) puede contar como deuda. Pregunte por los impuestos y las multas antes de retirar el dinero." },
      whoCanHelp("Clovis", "93611"),
    ],
  },
  "93619": {
    areaLabel: "el este de Clovis",
    intro: intro("¿Quiere comprar, obtener una preaprobación o refinanciar en Clovis, código postal 93619?", "Clovis", "préstamos FHA, convencionales, VA y opciones para casas nuevas"),
    localNotes: [
      { heading: "Comprar una casa que todavía se está construyendo", body: "En el este de Clovis hay mucha construcción nueva. Cuando faltan meses para terminar la casa, pregúntele al oficial de préstamos cuánto tiempo se puede asegurar una tasa, y cuente con que el avalúo y la inspección final se harán cuando la casa esté lista." },
      { heading: "Las mejoras y el avalúo", body: "Las mejoras que agrega el constructor suben el precio, pero el avalúo puede no contar cada dólar. Si el valor del avalúo sale por debajo del precio del contrato, puede que tenga que poner más efectivo o renegociar, así que elija las mejoras con eso en mente." },
      { heading: "Prepárese para el impuesto suplementario", body: "Una casa nueva en el condado de Fresno se valúa cuando se termina y se vende, y muchas veces llega después una factura suplementaria. Normalmente no se paga con la cuenta de depósito (escrow), así que aparte dinero para después del cierre." },
    ],
    programNotes: {
      fha: "Quienes compran casa nueva en el este de Clovis con FHA deben comparar el límite FHA del condado de Fresno, en los datos locales de abajo, con el precio completo, mejoras incluidas.",
      va: "Los veteranos que compran una casa nueva en el 93619 pueden usar un préstamo VA cuando la casa esté terminada y pase el avalúo de VA.",
      conventional: "Los préstamos convencionales son comunes para casas nuevas en el este de Clovis. Pregunte por cuánto tiempo se puede asegurar una tasa según la fecha de entrega.",
      "first-time": "Quien elige mejoras para su primera casa nueva en el este de Clovis debe guardar algo de efectivo por si el avalúo sale bajo.",
      "pre-approval": "Los constructores del este de Clovis muchas veces quieren una preaprobación antes de firmar, y sus finanzas deben seguir igual hasta que la casa esté lista.",
      refinance: "Los dueños del este de Clovis que fijaron una tasa durante la construcción pueden preguntar después si un refinanciamiento bajaría el pago.",
    },
    faqs: [
      { q: "¿Por cuánto tiempo se puede asegurar la tasa para una casa nueva en el este de Clovis?", a: "Depende del prestamista y del préstamo. Para casas en construcción muchas veces hay plazos más largos, a veces con un cargo. Pídale al oficial de préstamos que ajuste el plazo al calendario del constructor." },
      { q: "¿Qué pasa si el avalúo de una casa nueva en Clovis sale por debajo del precio?", a: "Puede que tenga que poner más efectivo, pedirle al constructor que ajuste el precio o las mejoras, o cambiar el préstamo. Elegir las mejoras con cuidado ayuda a que el precio vaya de acuerdo con el avalúo." },
      whoCanHelp("Clovis", "93619"),
    ],
  },
  "93711": {
    areaLabel: "el noroeste de Fresno",
    intro: intro("¿Quiere comprar, obtener una preaprobación o refinanciar en Fresno, código postal 93711?", "Fresno", "préstamos FHA, convencionales, HELOC y opciones para refinanciar"),
    localNotes: [
      { heading: "Casas establecidas con alberca", body: "El noroeste de Fresno tiene muchas casas establecidas, y muchas tienen alberca. Una alberca puede afectar la inspección, el avalúo y el costo del seguro de la casa, así que mándela inspeccionar y pida cotizaciones de seguro pronto." },
      { heading: "Comprar de una herencia o un fideicomiso", body: "Algunas casas antiguas las vende un fideicomiso o se venden por sucesión testamentaria (probate). Esas ventas pueden tardar más y necesitar la aprobación de un juez, así que pregúntele a su agente por los tiempos y mantenga vigente su preaprobación mientras espera." },
      { heading: "Usar el valor de su casa para remodelar", body: "Si ya es dueño en el 93711 y quiere renovar una casa antigua, una línea de crédito con garantía de la casa (HELOC) o un refinanciamiento con retiro de efectivo puede convertir el valor acumulado en efectivo. Cada una tiene costos distintos, así que compárelas antes de empezar la obra." },
    ],
    programNotes: {
      fha: "Quienes compran en el noroeste de Fresno con FHA deben saber que el valuador revisa que la alberca y su equipo sean seguros.",
      va: "Los veteranos que compran una casa antigua en el 93711 deben esperar que el avalúo de VA señale las reparaciones que necesita antes del cierre.",
      conventional: "Un préstamo convencional es muchas veces la opción para casas del 93711 que solo necesitan arreglos pequeños de apariencia y están en buen estado.",
      "first-time": "Quien busca su primera casa entre las casas antiguas del noroeste de Fresno debe apartar dinero para reparaciones además del pago inicial.",
      "pre-approval": "Si compra en el 93711 una casa de una herencia o un fideicomiso, pídale al oficial de préstamos que mantenga vigente su preaprobación, porque esas ventas pueden tardar más.",
      refinance: "Los dueños de casa del 93711 que planean remodelar pueden pedirle al oficial de préstamos que compare un HELOC con un refinanciamiento con retiro de efectivo.",
    },
    faqs: [
      { q: "¿Una alberca afecta la compra de una casa en el noroeste de Fresno?", a: "Puede afectarla. La alberca puede aparecer en la inspección y en el avalúo, y normalmente sube el costo del seguro de la casa. Mándela inspeccionar y pida cotizaciones de seguro pronto." },
      { q: "¿Me conviene un HELOC o un refinanciamiento con retiro de efectivo para remodelar mi casa en Fresno?", a: "Depende de su tasa actual, de cuánto necesita y de qué tan rápido lo va a pagar. Un HELOC conserva su primera hipoteca, mientras que el refinanciamiento con retiro de efectivo la reemplaza. Pídale al oficial de préstamos que compare los dos." },
      whoCanHelp("Fresno", "93711"),
    ],
  },
  "93722": {
    areaLabel: "el oeste y el noroeste de Fresno",
    intro: intro("¿Quiere comprar, obtener una preaprobación o refinanciar en Fresno, código postal 93722?", "Fresno", "préstamos FHA, convencionales, VA y opciones para su primera casa"),
    localNotes: [
      { heading: "Formar crédito para comprar", body: "Si tiene poco historial de crédito, todavía puede tener opciones. Los prestamistas FHA a veces pueden usar comprobantes como la renta, los servicios y el teléfono para ver cómo paga sus cuentas. Empiece a juntar 12 meses de esos comprobantes." },
      { heading: "Comparar la renta con ser dueño", body: "Cuando compare su renta con comprar en el 93722, use el pago mensual completo: capital, intereses, impuesto a la propiedad, seguro de la casa y cualquier seguro hipotecario o cuota de HOA. El oficial de préstamos puede mostrarle ese número completo para un precio específico." },
      { heading: "Registros del condado de Fresno", body: "El 93722 está en el condado de Fresno. Busque la propiedad con el tasador del condado de Fresno para ver los impuestos antes de hacer una oferta, y aparte dinero para la factura suplementaria después del cierre." },
    ],
    programNotes: {
      fha: "Quien compra su primera casa en el oeste de Fresno y tiene poco historial de crédito puede preguntar si FHA podría usar sus comprobantes de renta y servicios.",
      va: "Los veteranos que compran en el 93722 pueden pedir que el oficial de préstamos solicite primero el Certificado de Elegibilidad.",
      conventional: "Los compradores del 93722 con crédito estable y 3% a 5% de pago inicial pueden pedirle al oficial de préstamos que compare un préstamo convencional con FHA.",
      "first-time": "Quien compra su primera casa en el oeste de Fresno debe comparar con su renta el pago mensual completo, no solo el capital y los intereses.",
      "pre-approval": "Lleve 12 meses de comprobantes de renta a su preaprobación en el 93722 si tiene poco historial de crédito.",
      refinance: "Los dueños de casa del 93722 que compraron con FHA a veces refinancian a un préstamo convencional cuando ya tienen suficiente valor acumulado, para dejar de pagar el seguro hipotecario de FHA.",
    },
    faqs: [
      { q: "¿Puedo comprar casa en Fresno sin puntaje de crédito?", a: "A veces. Algunos prestamistas FHA pueden usar crédito no tradicional, como 12 meses de pagos de renta, servicios y teléfono. Pregúntele al oficial de préstamos qué comprobantes necesita." },
      { q: "¿Cómo comparo mi renta con el pago de una hipoteca en Fresno?", a: "Compare su renta con el pago mensual completo: capital, intereses, impuesto a la propiedad, seguro de la casa y cualquier seguro hipotecario o cuota de HOA. Un oficial de préstamos puede mostrarle ese número para un precio específico." },
      whoCanHelp("Fresno", "93722"),
    ],
  },
};

/** "Tulare County" as it reads in Spanish: "condado de Tulare". */
export function condado(county: string): string {
  return `condado de ${county.replace(/ County$/, "")}`;
}

/** Every ZIP code with a Spanish page. */
export const SPANISH_ZIPS: readonly string[] = Object.keys(TEXT);

/** Names of official sources that read better in Spanish. The link goes to the same official page. */
const SOURCE_NAMES: ReadonlyArray<[RegExp, string]> = [
  [/^City of (.+)$/, "Ciudad de $1"],
  [/^(.+) County Assessor: homeowner information$/, "Tasador del condado de $1: información para dueños de casa"],
  [/^(.+) County Assessor$/, "Tasador del condado de $1"],
  [/^(.+) County: what are supplemental taxes\?$/, "Condado de $1: qué son los impuestos suplementarios"],
  [/^(.+) County supplemental tax estimator$/, "Calculadora del impuesto suplementario del condado de $1"],
  [/^USDA property eligibility site$/, "Elegibilidad de propiedades del USDA"],
  [/^VA home loans$/, "Préstamos para casa del VA"],
  [/^FEMA Flood Map Service Center$/, "Centro de mapas de inundación de FEMA"],
  [/^California Department of Insurance$/, "Departamento de Seguros de California"],
];

function sourceName(name: string): string {
  for (const [pattern, spanish] of SOURCE_NAMES) if (pattern.test(name)) return name.replace(pattern, spanish);
  return name;
}

/** The Spanish page for a ZIP code: Spanish words on the English entry's facts. Undefined when nobody has written one. */
export function borrowerZipPageEs(zip: string): BorrowerZipPageData | undefined {
  const page = borrowerZipPage(zip);
  const text = TEXT[zip];
  if (!page || !text) return undefined;
  return { ...page, ...text, sources: page.sources.map((source) => ({ ...source, name: sourceName(source.name) })) };
}

/** The shared program sections in Spanish, in the English order, with the same links. */
export function borrowerProgramSectionsEs(page: Pick<BorrowerZipPageData, "city" | "county" | "zip">, english: readonly BorrowerProgramSection[]): BorrowerProgramSection[] {
  const { city } = page;
  const county = condado(page.county);
  const words: Record<BorrowerProgramKey, { heading: string; body: string; guideLabel?: string }> = {
    fha: {
      heading: `Préstamos FHA en ${city}`,
      guideLabel: "Cómo funcionan los préstamos FHA (en inglés)",
      body: `Los préstamos FHA están asegurados por la Administración Federal de Vivienda y muchas veces convienen a quienes tienen un pago inicial más bajo o todavía están formando su historial de crédito. HUD pide un mínimo de 3.5% de pago inicial a quienes cumplen sus reglas de puntaje, y todo préstamo FHA lleva seguro hipotecario. La cantidad del préstamo tiene un tope por condado, así que el límite del ${county} que aparece abajo es el máximo para una casa de una unidad en ${city}.`,
    },
    va: {
      heading: `Préstamos VA en ${city}`,
      guideLabel: "Cómo funcionan los préstamos VA (en inglés)",
      body: "Los préstamos VA son para veteranos y militares elegibles y para algunos cónyuges sobrevivientes. Los compradores elegibles muchas veces pueden comprar sin pago inicial y sin seguro hipotecario mensual, aunque puede aplicar una cuota de financiamiento de VA a menos que estén exentos. El primer paso es el Certificado de Elegibilidad, que un oficial de préstamos normalmente puede solicitar por usted.",
    },
    conventional: {
      heading: `Préstamos convencionales en ${city}`,
      guideLabel: "Cómo funcionan los préstamos convencionales (en inglés)",
      body: `Los préstamos convencionales no tienen seguro del gobierno y siguen las reglas de Fannie Mae y Freddie Mac. Algunas personas que compran su primera casa pueden dar desde 3% de pago inicial, y con menos de 20% el préstamo lleva un seguro hipotecario privado que normalmente se puede quitar cuando ya se acumuló suficiente valor. Los préstamos que pasan del límite conforme del ${county} son préstamos jumbo, con sus propias reglas.`,
    },
    "first-time": {
      heading: `Ayuda para comprar su primera casa en ${city}`,
      body: `Quienes compran su primera casa en ${city} normalmente comparan FHA, préstamos convencionales con pago inicial bajo y, si son elegibles, préstamos VA. En California también se pueden ver los programas de CalHFA, que pueden ayudar con el pago inicial o los gastos de cierre cuando se cumplen las reglas de ingreso y otras. Los fondos y las condiciones cambian, así que un oficial de préstamos debe confirmar qué está abierto cuando usted esté listo para comprar.`,
    },
    "pre-approval": {
      heading: `Preaprobación de hipoteca en ${city}`,
      body: `Una preaprobación significa que un prestamista revisó sus ingresos, ahorros, deudas y crédito y dijo cuánto le podría prestar, con condiciones. Los vendedores y sus agentes en ${city} muchas veces esperan una carta de preaprobación con la oferta. No es una aprobación final ni un compromiso de prestar: falta que la propiedad, el avalúo y cualquier cambio en sus finanzas salgan bien.`,
    },
    refinance: {
      heading: `Refinanciar una casa en ${city}`,
      guideLabel: "Cómo funciona un refinanciamiento (en inglés)",
      body: "Los dueños de casa refinancian para cambiar la tasa o el plazo, quitar el seguro hipotecario o sacar efectivo del valor acumulado. Los préstamos FHA y VA tienen opciones simplificadas con menos papeleo para quienes son elegibles. Que convenga o no depende de los gastos de cierre, de cuánto tiempo piensa quedarse y de su préstamo actual, así que hay que hacer los números de su caso.",
    },
  };
  return english.map((section) => ({
    ...section,
    ...words[section.key],
    ...(section.source ? { source: { ...section.source, name: section.source.name === "CalHFA homebuyer programs" ? "Programas de CalHFA para compradores" : section.source.name === "HUD: FHA loans" ? "HUD: préstamos FHA" : sourceName(section.source.name) } } : {}),
  }));
}
