const TURKISH: Record<string, string> = { ı: 'i', ş: 's', ğ: 'g', ü: 'u', ö: 'o', ç: 'c' };
/** Harf başına bir kez hesaplanır, arama her tuşta binlerce satırı buradan geçirir. */
const folded = new Map<string, string>();
function foldChar(c: string) {
  let out = folded.get(c);
  if (out === undefined) {
    const lower = c.toLocaleLowerCase('tr-TR');
    folded.set(c, (out = lower.length === 1 ? (TURKISH[lower] ?? lower.normalize('NFD')[0]!) : lower[0]!));
  }
  return out;
}

/** Büyük küçük harfi ve Türkçe işaretleri eşitler. Uzunluk korunur, bulunan yer özgün metne uyar. */
export function fold(text: string) {
  // Harf harf eklenen metin bellekte parçalı durur. Chat arşivinin aranan kopyası on binlerce metindir, tek seferde birleştirilir.
  const out = new Array<string>(text.length);
  for (let i = 0; i < text.length; i++) out[i] = foldChar(text[i]!);
  return out.join('');
}

export const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export const wordIndex = (text: string, word: string) => {
  const needle = fold(clean(word));
  if (!needle) return -1;
  return fold(text).search(new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegExp(needle)}(?![\\p{L}\\p{N}])`, 'u'));
};

export const clean = (text: string, max = Infinity) => {
  const tidy = text.replace(/\s+/g, ' ').trim();
  return tidy.length > max ? tidy.slice(0, max).trimEnd() : tidy;
};
/** Çok satırlı metin: satırlar durur, satır sonu boşlukları ve art arda boş satırlar gider. */
export const cleanLines = (text: string) => text.replace(/\r\n?/g, '\n').replace(/[^\S\n]+$/gm, '').replace(/\n{3,}/g, '\n\n').trim();
/** Tarayıcının açabileceği adres. İçinde kullanıcı adı ya da parola taşıyan adres kabul edilmez. */
export function webUrl(text: string): URL | null {
  const u = URL.parse(text);
  return u && ['http:', 'https:'].includes(u.protocol) && !u.username && !u.password ? u : null;
}
export const capitalize = (text: string) => (text ? text[0]!.toLocaleUpperCase('tr-TR') + text.slice(1) : text);

/** Yapıştırılan listenin satırları, madde ve kutu işaretleri olmadan. “3.3V” ve “-40” işaret değildir, ardından boşluk aranır. */
export const listLines = (text: string) =>
  text.split(/\r?\n/).map((l) => l.replace(/^\s*(?:(?:[-*]|\d+[.)])\s+|•\s*)?(?:\[[ x]\]\s*)?/i, '').trim()).filter(Boolean);

/** Metnin kısa parmak izi. Güvenlik için değil, “aynı mı kaldı?” sorusu içindir. */
export function hash(text: string) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(36);
}
