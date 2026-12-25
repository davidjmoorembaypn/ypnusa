/**
 * Undoes the usual ways of hiding a word from a filter, so "gu\u200baranteed", "ＧＵＡＲＡＮＴＥＥＤ",
 * "guаranteed" (Cyrillic а), "gu4r4nt33d" and "g u a r a n t e e d" are all read as "guaranteed".
 *
 * Used only for checking. The message that goes out is never changed by this.
 */

/** Characters that take no space or change direction: zero-width, joiners, soft hyphen, bidi marks, tags, fillers. */
const INVISIBLE = /[\u00ad\u034f\u061c\u115f\u1160\u17b4\u17b5\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u206f\u3164\ufe00-\ufe0f\ufeff\uffa0\u{e0000}-\u{e007f}\u{e0100}-\u{e01ef}]/gu;

/** Cyrillic and Greek letters that look like Latin ones. NFKC leaves these alone because they are real letters. */
const LOOKALIKES: Readonly<Record<string, string>> = {
  а: "a", в: "b", с: "c", ԁ: "d", е: "e", ё: "e", һ: "h", і: "i", ї: "i", ј: "j", к: "k", ӏ: "l", м: "m", н: "h", о: "o", р: "p", ԛ: "q",
  ѕ: "s", т: "t", у: "y", ѵ: "v", ԝ: "w", х: "x",
  α: "a", β: "b", ε: "e", η: "n", ι: "i", κ: "k", ν: "v", ο: "o", ρ: "p", τ: "t", υ: "u", χ: "x", ω: "w",
  ı: "i", ł: "l", ø: "o", đ: "d",
};

const LEET: Readonly<Record<string, string>> = { "0": "o", "3": "e", "4": "a", "5": "s", "7": "t", "8": "b", "9": "g", "@": "a", $: "s", "!": "i", "|": "l" };

/** NFKC, invisible characters and accents removed, look-alike letters mapped, lower case, single spaces. */
export function normalizeText(text: string): string {
  return text
    .normalize("NFKC")
    .replace(INVISIBLE, "")
    .normalize("NFKD")
    .replace(/\p{M}+/gu, "")
    .toLowerCase()
    .replace(/[^\u0000-\u007f]/gu, (character) => LOOKALIKES[character] ?? character)
    .replace(/[\u2018\u2019\u02bc]/g, "'")
    .replace(/[\u2010-\u2015\u2212]/g, "-")
    .replace(/\s+/g, " ")
    .trim();
}

/** Decodes digits and symbols used as letters, only inside a word that also has letters, so "$1,200" and "5%" stay. */
function decodeLeet(text: string, one: "i" | "l"): string {
  return text.replace(/[a-z0-9@$!|]+/g, (word) => {
    const core = word.replace(/!+$/, "");
    if ((core.match(/[a-z]/g) ?? []).length < 2 || !/[0-9@$!|]/.test(core)) return word;
    // An ordinary number stuck to a word: "30yr", "24hr", "203k", "1st".
    if (/^\$?\d+[a-z]{1,3}$/.test(core) || /^[a-z]+-?\d{2,}$/.test(core)) return word;
    return [...core].map((character) => (character === "1" ? one : (LEET[character] ?? character))).join("") + word.slice(core.length);
  });
}

/** Joins letters that were spaced or dotted apart: "g u a r" and "g.u.a.r" become "guar". Four or more in a row. */
function joinSpacedLetters(text: string): string {
  return text.replace(/(?<![a-z0-9])(?:[a-z0-9@$!|][ ._*-]){3,}[a-z0-9@$!|](?![a-z0-9])/g, (run) => run.replace(/[ ._*-]/g, ""));
}

/** Every reading of the text a tripwire is tested against, without repeats. The first is the plain one. */
export function readingsOf(text: string): string[] {
  const plain = normalizeText(text);
  const joined = joinSpacedLetters(plain);
  // "gua-ran-teed", "guar_anteed": punctuation inside a word.
  const closed = plain.replace(/(?<=[a-z0-9])[._*-]+(?=[a-z0-9])/g, "");
  const bases = [plain, joined, closed];
  return [...new Set([...bases, ...bases.flatMap((base) => [decodeLeet(base, "i"), decodeLeet(base, "l")])])];
}
