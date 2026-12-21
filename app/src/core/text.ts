const FOLDED: Record<string, string> = { ı: 'i', ş: 's', ğ: 'g', ü: 'u', ö: 'o', ç: 'c' };

/** Büyük küçük harfi ve Türkçe işaretleri eşitler. Uzunluk korunur, bulunan yer özgün metne uyar. */
export function fold(text: string) {
  let out = '';
  for (let i = 0; i < text.length; i++) {
    const lower = text[i]!.toLocaleLowerCase('tr-TR');
    const base = lower.length === 1 ? (FOLDED[lower] ?? lower.normalize('NFD')[0]!) : lower[0]!;
    out += base;
  }
  return out;
}

const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export const wordIndex = (text: string, word: string) => {
  const needle = fold(clean(word));
  if (!needle) return -1;
  return fold(text).search(new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegExp(needle)}(?![\\p{L}\\p{N}])`, 'u'));
};
export const hasWord = (text: string, word: string) => wordIndex(text, word) !== -1;

export const clean = (text: string, max = Infinity) => {
  const tidy = text.replace(/\s+/g, ' ').trim();
  return tidy.length > max ? tidy.slice(0, max).trimEnd() : tidy;
};
export const capitalize = (text: string) => (text ? text[0]!.toLocaleUpperCase('tr-TR') + text.slice(1) : text);

/** Yapıştırılan listenin satırları, madde ve kutu işaretleri olmadan. “3.3V” ve “-40” işaret değildir, ardından boşluk aranır. */
export const listLines = (text: string) =>
  text.split(/\r?\n/).map((l) => l.replace(/^\s*(?:(?:[-*]|\d+[.)])\s+|•\s*)?(?:\[[ x]\]\s*)?/i, '').trim()).filter(Boolean);
