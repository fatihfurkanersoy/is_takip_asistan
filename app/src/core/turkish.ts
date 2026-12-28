// Ortak Türkçe kuralları: tırnak, bağlaç, ek, olumsuzluk, soru ve koşul. Hızlı ekle, Chat, “AI ile bul” ve yazım denetimi aynı sözü aynı biçimde okusun diye tek yerdedir. Gün ve saat `spoken.ts` içindedir.
// Desenler fold() sonrası metne göredir: küçük harf, Türkçe işaretsiz. Yapay zekâ ve ağ gerekmez.

/** Sözcüğün başı ile sonu, kesme işaretinin klavyelerdeki biçimleri. */
export const W = '(?<![\\p{L}\\p{N}])', E = '(?![\\p{L}\\p{N}])', AP = "['’‘`´]";
/** Metindeki yer. Uzunluk hiçbir adımda değişmez, bulunan yer özgün metne uyar. */
export interface Span { from: number; to: number }
export const overlaps = (a: Span, b: Span) => a.from < b.to && b.from < a.to;
/** Parçaları aynı uzunlukta örter: yerler kaymaz, örtülen söz yeniden okunmaz. */
export const blank = (text: string, spans: readonly Span[], by = ' ') => spans.reduce((t, { from, to }) => t.slice(0, from) + by.repeat(to - from) + t.slice(to), text);

/** Tek tırnak kesme işareti de olabilir: açılışı sözcüğün başında, kapanışı sonundadır. */
const QUOTED = /["“”„]([^"“”„\n]+)["“”]|«([^»\n]+)»|(?<![\p{L}\p{N}])[‘'’](?=\S)((?:[^\n'’‘]|(?<=[\p{L}\p{N}])['’](?=\p{L}))+)(?<=\S)['’](?![\p{L}\p{N}])/gu;
export interface Quote extends Span { text: string }
/** Tırnak içindekiler. Aranan ya da aktarılan sözdür, cümlenin isteği değildir. */
export const quotesIn = (text: string): Quote[] =>
  [...text.matchAll(QUOTED)].map((m) => ({ text: (m[1] ?? m[2] ?? m[3]!).trim(), from: m.index, to: m.index + m[0].length })).filter((q) => q.text);

/** Cümle küçük harfle sürerken büyük yazılmış “DA” ya da “KI” ek ve bağlaç değil, bir addır. */
export const capsIn = (text: string): Span[] =>
  /\p{Ll}/u.test(text) ? [...text.matchAll(/(?<![\p{L}\p{N}'’])(?:[DT][AE]|K[Iİ])(?![\p{L}\p{N}])/gu)].map((m) => ({ from: m.index, to: m.index + m[0].length })) : [];

/** İyelik ya da ad tamlaması eki: “testi”, “kablosu”, “yazılımının”, “sırasında”. Yalnız kısa olmayan sözcükte bakılır. */
export const OWNED = /(?:[^aeiou][iu]|[aeiou]s[iu])(?:n(?:[iu]n?|[ae]|d[ae]n?(?:ki)?))?$/;

// Bağlaçlar

/** Karşıtlık: sonra gelen söz öncekini değiştirir. */
export const BUT = '(?:ama|fakat|ancak|lakin|oysa(?:ki)?|halbuki)';
/** Seçenek: en az biri. */
export const OR = '(?:ve ?/ ?veya|veya(?:hut)?|ya ?da|yahut)';
/** Metnin cümleleri. “2. Fazı”, “2.4” ve “Dr. Aylin” içindeki nokta cümleyi bitirmez. Fold edilmemiş metinde çalışır. */
export const sentencesOf = (text: string) => text.split(/(?<=[!?…]|(?<!(?:^|\s)(?:\d{1,2}|[Dd]r|[Pp]rof|[Dd]oç|[Ss]n|[Nn]o|[Bb]kz|[Öö]rn|vb|vs))\.)\s+(?=[\p{Lu}\d“"])/u);
/** Virgülsüz başlayan ikinci yargı: “iptal ettik belki haftaya yaparız”, “toplantı var belki Ece de gelir”. “Toplantıyı belki iptal ederiz” bölünmez. */
const ANEW = `(?<=[dt][iu](?:m|k|n[iu]z|l[ae]r)|(?:[iu][ln]|len|et|ol)[dt][iu]|yor(?:um|uz|l[ae]r)?|[ae]c[ae](?:k|g[iu][mz])|${W}(?:iptal|var|yok))\\s+(?=(?:belki|muhtemelen|galiba|sanirim|herhalde) \\S)`;
/** Yargının bittiği yer: nokta, virgül ya da bağlaç. “14.00”, “3,5” ve “3. kat” bölünmez. */
const BREAK = new RegExp(`(?<=[!?…]|(?<!(?:^|\\s)\\d{1,2})\\.)\\s+|\\s*[;\\n]+\\s*|,(?!\\d)\\s*|\\s+(?=(?:${BUT}|cunku|ve)${E})|${ANEW}`, 'gu');
/** Cümlenin yargıları. Biri iptal edildi derken öbürü başka bir şey söyleyebilir. */
export function clauseSpans(t: string): Span[] {
  const cuts = [...t.matchAll(BREAK)], from = [0, ...cuts.map((m) => m.index + m[0].length)], to = [...cuts.map((m) => m.index), t.length];
  return from.map((x, i) => ({ from: x, to: to[i]! })).filter((x) => t.slice(x.from, x.to).trim());
}
export const clausesOf = (t: string) => clauseSpans(t).map((x) => t.slice(x.from, x.to).trim());

// Olumsuzluk, soru, koşul

/** Olumsuz çekimin sonu: “edilmedi”, “etmiyoruz”, “yapılmayacak”, “olmaz”, “göndermeyin”. “Yapılmasına”, “göndermem lazım” ve “çalışmam bitti” olumsuz değildir. */
export const DENIAL = `(?:m[iu]yo\\p{L}*|m[ae](?:d[iu]\\p{L}*|m[iu]s\\p{L}*|m[ae]l[iu]\\p{L}*|z(?:l[ae]r|d[iu]\\p{L}*|s[ae]\\p{L}*)?|y[ae]c[ae][kg]\\p{L}*|y[ae]l[iu]m|y[iu]n(?:[iu]z)?|y[iu]z|s[iu]n(?:l[ae]r)?|m(?=\\s*(?:$|[^\\s\\p{L}\\p{N}]))))${E}`;
const DENIED = new RegExp(`${W}(?!tamam|namaz)\\p{L}{2,}${DENIAL}|${W}degil`, 'u');
export const isDenied = (t: string) => DENIED.test(t);
/** Soru eki ayrı yazılır: “uygun mu”. Bitişik yazılan “olurmu” da sorudur; “ölçümü”, “sistemi” ve “müdür” değildir. */
const QUESTION = new RegExp(`(?:${W}|olur|var|yok|degil|uygun|musait|yor|[ae]c[ae]k|[ae]l[iu]m)m[iu]${E}|m[iu](?:s[iu]n(?:[iu]z)?|y[iu][mz])${E}|${W}(?:m[iu]yd[iu]\\p{L}*|midir|(?:uygun|dogru|mumkun|olur|yok) mudur)${E}`, 'u');
export const isQuestion = (t: string) => t.includes('?') || QUESTION.test(t);
/** Koşul: “iptal edilirse”, “eğer olursa”, “hava kötüyse”, “uygunsanız”. */
const IF = new RegExp(`${W}(?:eger|sayet)${E}|(?:\\p{L}{2}[aeiu]r|m[ae]z|yor|m[iu]s|c[ae]k|d[iu]y|${W}(?!oyley|boyley)\\p{L}{2,}[aeiu]y|${W}(?:var|yok|degil|iptal|uygun|musait|mumkun|hazir|gerek))(?:s[ae](?:[mnk]|n[iu]z|l[ae]r)?${E}| ise${E})`, 'u');
export const isConditional = (t: string) => IF.test(t);
