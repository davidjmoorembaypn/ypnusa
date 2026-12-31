/**
 * Down payment help programs and their income limits, for California ZIP codes.
 *
 * Every figure below was read on the official page named beside it, on the date given. Nothing here
 * says a program is open: money runs out during the year, so the page always tells the buyer to ask.
 *
 * To update (the limits change every summer): read both PDFs again, change the numbers and the dates,
 * and move REVIEW_BY. After REVIEW_BY the quiz hides itself instead of using old limits.
 */

export const REVIEW_BY = "2027-07-31";

export const HOME_LIMITS_SOURCE = {
  name: "California HCD, 2026 HOME income limits",
  nameEs: "HCD de California, límites de ingreso HOME 2026",
  url: "https://www.hcd.ca.gov/sites/default/files/docs/grants-and-funding/2026-california-HOME-income-limits_0.pdf",
  effective: "June 1, 2026",
  effectiveEs: "1 de junio de 2026",
} as const;

export const CALHFA_LIMITS_SOURCE = {
  name: "CalHFA, 2026 income limits",
  nameEs: "CalHFA, límites de ingreso 2026",
  url: "https://calhfa.ca.gov/homeownership/limits/income/income.pdf",
  effective: "June 30, 2026",
  effectiveEs: "30 de junio de 2026",
} as const;

type EightLimits = readonly [number, number, number, number, number, number, number, number];

/**
 * 80% of area median income by household size (1 to 8 people), the federal HOME program's "low income"
 * line. City and county down payment programs paid for with federal or state housing money use it.
 * Counties on the state's floor share the first row. Source: HOME_LIMITS_SOURCE, read Nov 7 2026;
 * every row was checked against HUD's household size formula (70% to 132% of the four-person limit).
 */
const HOME_LOW_INCOME: ReadonlyArray<{ counties: string; limits: EightLimits }> = [
  {
    counties: "Butte,Colusa,Del Norte,Fresno,Glenn,Humboldt,Imperial,Inyo,Kern,Kings,Lake,Lassen,Madera,Mariposa,Merced,Modoc,Plumas,Shasta,Sierra,Siskiyou,Tehama,Trinity,Tulare",
    limits: [54_400, 62_200, 69_950, 77_700, 83_950, 90_150, 96_350, 102_600],
  },
  { counties: "Alameda,Contra Costa", limits: [95_050, 108_600, 122_200, 135_750, 146_650, 157_500, 168_350, 179_200] },
  { counties: "Alpine", limits: [69_900, 79_900, 89_900, 99_850, 107_850, 115_850, 123_850, 131_850] },
  { counties: "Amador", limits: [61_900, 70_750, 79_600, 88_400, 95_500, 102_550, 109_650, 116_700] },
  { counties: "Calaveras", limits: [57_500, 65_700, 73_900, 82_100, 88_700, 95_250, 101_850, 108_400] },
  { counties: "El Dorado,Placer,Sacramento", limits: [73_600, 84_100, 94_600, 105_100, 113_550, 121_950, 130_350, 138_750] },
  { counties: "Los Angeles", limits: [93_300, 106_600, 119_950, 133_250, 143_900, 154_600, 165_250, 175_900] },
  { counties: "Marin,San Francisco,San Mateo", limits: [117_700, 134_500, 151_300, 168_100, 181_550, 195_000, 208_450, 221_900] },
  { counties: "Mendocino", limits: [55_900, 63_900, 71_900, 79_850, 86_250, 92_650, 99_050, 105_450] },
  { counties: "Mono", limits: [62_900, 71_900, 80_900, 89_850, 97_050, 104_250, 111_450, 118_600] },
  { counties: "Monterey", limits: [87_600, 100_100, 112_600, 125_100, 135_150, 145_150, 155_150, 165_150] },
  { counties: "Napa", limits: [98_700, 112_800, 126_850, 140_950, 152_250, 163_550, 174_800, 186_100] },
  { counties: "Nevada", limits: [70_050, 80_050, 90_050, 100_100, 108_100, 116_150, 124_100, 132_150] },
  { counties: "Orange", limits: [104_200, 119_100, 134_000, 148_850, 160_800, 172_700, 184_600, 196_500] },
  { counties: "Riverside,San Bernardino", limits: [68_900, 78_750, 88_600, 98_400, 106_300, 114_150, 122_050, 129_900] },
  { counties: "San Benito", limits: [82_350, 94_100, 105_850, 117_600, 127_050, 136_450, 145_850, 155_250] },
  { counties: "San Diego", limits: [97_950, 111_950, 125_950, 139_900, 151_100, 162_300, 173_500, 184_700] },
  { counties: "San Joaquin", limits: [60_550, 69_200, 77_850, 86_500, 93_450, 100_350, 107_300, 114_200] },
  { counties: "San Luis Obispo", limits: [85_700, 97_950, 110_200, 122_400, 132_200, 142_000, 151_800, 161_600] },
  { counties: "Santa Barbara", limits: [102_000, 116_600, 131_150, 145_700, 157_400, 169_050, 180_700, 192_350] },
  { counties: "Santa Clara", limits: [113_700, 129_950, 146_200, 162_400, 175_400, 188_400, 201_400, 214_400] },
  { counties: "Santa Cruz", limits: [122_200, 139_650, 157_100, 174_550, 188_500, 202_500, 216_450, 230_450] },
  { counties: "Solano", limits: [73_150, 83_600, 94_050, 104_500, 112_900, 121_250, 129_600, 137_950] },
  { counties: "Sonoma", limits: [92_300, 105_500, 118_700, 131_850, 142_400, 152_950, 163_500, 174_050] },
  { counties: "Stanislaus", limits: [57_400, 65_600, 73_800, 82_000, 88_600, 95_150, 101_700, 108_250] },
  { counties: "Sutter,Yuba", limits: [57_050, 65_200, 73_350, 81_500, 88_050, 94_550, 101_100, 107_600] },
  { counties: "Tuolumne", limits: [57_250, 65_400, 73_600, 81_750, 88_300, 94_850, 101_400, 107_950] },
  { counties: "Ventura", limits: [87_950, 100_500, 113_050, 125_600, 135_650, 145_700, 155_750, 165_800] },
  { counties: "Yolo", limits: [72_600, 83_000, 93_350, 103_700, 112_000, 120_300, 128_600, 136_900] },
];

/** CalHFA's limit on the borrowers' income, one number per county whatever the household size. Read Dec 19 2026. */
const CALHFA_INCOME: ReadonlyArray<readonly [limit: number, counties: string]> = [
  [192_000, "Butte,Colusa,Del Norte,Fresno,Glenn,Humboldt,Imperial,Inyo,Kern,Kings,Lake,Lassen,Madera,Mariposa,Merced,Modoc,Plumas,Sierra,Siskiyou,Tehama,Trinity,Tulare"],
  [195_000, "Stanislaus"],
  [196_000, "Mendocino"],
  [201_000, "Shasta,Sutter,Yuba"],
  [202_000, "Tuolumne"],
  [203_000, "Calaveras"],
  [210_000, "Riverside,San Bernardino"],
  [214_000, "Los Angeles,San Joaquin"],
  [218_000, "Amador,Monterey"],
  [235_000, "Santa Barbara"],
  [238_000, "Mono"],
  [245_000, "El Dorado,Placer,Sacramento"],
  [246_000, "Solano"],
  [256_000, "Alpine,San Luis Obispo"],
  [259_000, "San Diego"],
  [264_000, "Sonoma"],
  [268_000, "Ventura"],
  [269_000, "Yolo"],
  [271_000, "Santa Cruz"],
  [274_000, "Orange"],
  [277_000, "San Benito"],
  [278_000, "Nevada"],
  [322_000, "Alameda,Contra Costa"],
  [325_000, "Marin,Napa,San Francisco,San Mateo,Santa Clara"],
];

const has = (counties: string, county: string) => counties.split(",").includes(county);

/** Income limits for one county ("Tulare County" or "Tulare"), or null outside California's 58. */
export function californiaIncomeLimits(countyName: string): { homeLowIncome: EightLimits; calhfa: number } | null {
  const county = countyName.replace(/ County$/, "");
  const home = HOME_LOW_INCOME.find((row) => has(row.counties, county));
  const calhfa = CALHFA_INCOME.find(([, counties]) => has(counties, county));
  return home && calhfa ? { homeLowIncome: home.limits, calhfa: calhfa[0] } : null;
}

export interface HelpProgram {
  id: string;
  name: string;
  /** One or two sentences in plain words, from the program's own page. */
  about: string;
  /** The same in Spanish. Change both together. */
  aboutEs: string;
  /** Which published limit applies. "own" = the program has its own list, which we link and do not copy. */
  incomeTest: "calhfa" | "home_low_income" | "own";
  firstTimeOnly: boolean;
  url: string;
  checkedOn: string;
}

const CALIFORNIA_PROGRAMS: readonly HelpProgram[] = [
  {
    id: "calhfa-myhome",
    name: "CalHFA MyHome Assistance",
    about: "A second loan of up to 3.5% of the price with an FHA loan, or 3% with a conventional loan. No payments are due until you sell, refinance or pay off the home.",
    aboutEs: "Un segundo préstamo de hasta 3.5% del precio con un préstamo FHA, o 3% con uno convencional. No hay pagos hasta que venda, refinancie o termine de pagar la casa.",
    incomeTest: "calhfa",
    firstTimeOnly: true,
    url: "https://calhfa.ca.gov/homebuyer/programs/myhome.htm",
    checkedOn: "2026-11-03",
  },
  {
    id: "gsfa-golden-opportunities",
    name: "Golden Opportunities (Golden State Finance Authority)",
    about: "Up to 5% toward the down payment or closing costs, as a 15-year second loan plus a possible gift. Repeat buyers can ask too.",
    aboutEs: "Hasta 5% para el pago inicial o los gastos de cierre, como un segundo préstamo a 15 años más un posible regalo. También puede preguntar quien ya ha comprado casa antes.",
    incomeTest: "own",
    firstTimeOnly: false,
    url: "https://gsfahome.org/programs/dpa/go.shtml",
    checkedOn: "2026-12-31",
  },
];

/** City and county programs in the Central Valley. A program shows only where its own page says it works. */
const LOCAL_PROGRAMS: ReadonlyArray<{ county: string; cities?: readonly string[]; program: HelpProgram }> = [
  {
    county: "Fresno",
    cities: ["Fresno"],
    program: {
      id: "fresno-city-map",
      name: "City of Fresno Mortgage Assistance Program",
      about: "Up to $100,000 as a 0% loan that is forgiven after 15 years, for a first home inside Fresno city limits. County islands don't count.",
      aboutEs: "Hasta $100,000 como préstamo al 0% que se perdona después de 15 años, para la primera casa dentro de los límites de la ciudad de Fresno. No cuentan las zonas del condado rodeadas por la ciudad.",
      incomeTest: "home_low_income",
      firstTimeOnly: true,
      url: "https://www.fresno.gov/wp-content/uploads/2026/03/Updated-2025-PLHA-Mortgage-Assistance-Program-Guidelines-2026-10w1414.pdf",
      checkedOn: "2026-12-31",
    },
  },
  {
    county: "Fresno",
    program: {
      id: "fresno-county-hap",
      name: "Fresno County Homebuyer Assistance",
      about:
        "A 0% loan with payments put off for up to 30 years. It covers unincorporated areas, county islands in Fresno, and homes in Fowler, Kerman, Kingsburg, Mendota, Orange Cove, Reedley, Sanger and Selma.",
      aboutEs:
        "Un préstamo al 0% con los pagos aplazados hasta 30 años. Cubre zonas del condado fuera de las ciudades, las que están rodeadas por Fresno, y casas en Fowler, Kerman, Kingsburg, Mendota, Orange Cove, Reedley, Sanger y Selma.",
      incomeTest: "home_low_income",
      firstTimeOnly: true,
      url: "https://www.fresnocountyca.gov/Departments/Public-Works-and-Planning/divisions-of-public-works-and-planning/community-development-division/housing-programs",
      checkedOn: "2026-12-31",
    },
  },
  ...(["Tulare", "Kings", "Madera"] as const).map((county) => ({
    county,
    program: {
      id: "self-help-enterprises",
      name: "Self-Help Enterprises homebuyer assistance",
      about: `A nonprofit that runs down payment programs for ${county} County and for several cities nearby. It works first come, first served, while money lasts.`,
      aboutEs: `Una organización sin fines de lucro que administra programas de pago inicial para el condado de ${county} y varias ciudades cercanas. Se atiende por orden de llegada, mientras haya fondos.`,
      incomeTest: "home_low_income" as const,
      firstTimeOnly: true,
      url: "https://www.selfhelpenterprises.org/programs/down-payment-assistance/",
      checkedOn: "2026-12-31",
    },
  })),
  {
    county: "Kings",
    cities: ["Hanford"],
    program: {
      id: "hanford-home-sweet-home",
      name: "Hanford HOME Sweet Home",
      about: "Up to 35% of the price as a 45-year 0% loan, for Hanford residents buying a first home inside city limits. The city keeps an interest list.",
      aboutEs: "Hasta 35% del precio como préstamo al 0% a 45 años, para residentes de Hanford que compran su primera casa dentro de la ciudad. La ciudad tiene una lista de interesados.",
      incomeTest: "home_low_income",
      firstTimeOnly: true,
      url: "https://hanfordca.gov/1213",
      checkedOn: "2026-12-31",
    },
  },
  {
    county: "Madera",
    cities: ["Madera"],
    program: {
      id: "madera-city-fthb",
      name: "City of Madera First-Time Homebuyers Program",
      about: "Help with the down payment and closing costs on a first home inside Madera city limits.",
      aboutEs: "Ayuda con el pago inicial y los gastos de cierre de la primera casa dentro de los límites de la ciudad de Madera.",
      incomeTest: "home_low_income",
      firstTimeOnly: true,
      url: "https://www.madera.gov/living-in-madera/housing-grants-assistance-programs/",
      checkedOn: "2026-12-31",
    },
  },
];

/** Shown as a plain note, because buyers ask for it by name. Change it when CalHFA opens another round. */
export const DREAM_FOR_ALL = {
  note: "Dream For All, the state's 20% shared appreciation loan, is closed to new applications. The last round closed on March 16, 2026.",
  noteEs: "Dream For All, el préstamo estatal de 20% con plusvalía compartida, está cerrado a nuevas solicitudes. La última ronda cerró el 16 de marzo de 2026.",
  url: "https://calhfa.ca.gov/dream/",
  checkedOn: "2026-12-30",
} as const;

export interface HelpArea {
  zip: string;
  city: string;
  /** "Tulare County" */
  county: string;
  homeLowIncome: EightLimits;
  calhfaLimit: number;
  programs: readonly HelpProgram[];
}

/** What the quiz needs for one place, or null outside California or once the limits are due for a new check. */
export function downPaymentHelpArea(place: { zip: string; city: string; state: string; county: string }, now: Date = new Date()): HelpArea | null {
  if (place.state !== "CA" || now.toISOString().slice(0, 10) > REVIEW_BY) return null;
  const limits = californiaIncomeLimits(place.county);
  if (!limits) return null;
  const county = place.county.replace(/ County$/, "");
  const local = LOCAL_PROGRAMS.filter((p) => p.county === county && (!p.cities || p.cities.includes(place.city))).map((p) => p.program);
  return { zip: place.zip, city: place.city, county: `${county} County`, homeLowIncome: limits.homeLowIncome, calhfaLimit: limits.calhfa, programs: [...local, ...CALIFORNIA_PROGRAMS] };
}
