// Yazım önerisinin denetimi. Kodu, sayıyı, adı, çekimi ya da anlamı değiştiren düzeltme gösterilmez.
// Cümle sözcük sözcük karşılaştırılır: her sözcük ya aynıdır, ya yazım yanlışı düzelmiştir (spelling.ts), ya da bitişik veya ayrı yazılışı değişmiştir. Emin olunamayan öneri çıkmaz.
import { joinedKey, normalText, piecesOf, wordsOf } from './match.ts';
import { isSpelling, STEMS } from './spelling.ts';
import { clean, fold } from './text.ts';
import { isQuestion } from './turkish.ts';

const LONGEST = 200;
const numbers = (text: string) => (text.match(/\d+(?:[.,:]\d+)*/g) ?? []).join(' ');
/** “@ahmet”, “a_b”, “src/ui”, “readSpan”: biçimi anlam taşıyan parçalar aynen kalır. */
const technical = (text: string) => text.split(/\s+/).map((w) => w.replace(/^["'“‘(]+|["'”’).,;:!?…]+$/g, '')).filter((w) => /[@#_/\\]|\p{Ll}\p{Lu}/u.test(w));
const lower = (text: string) => text.toLocaleLowerCase('tr-TR');
/** Yalnız ilk harfin büyümesi ya da sona nokta gelmesi düzeltme sayılmaz. */
const bare = (text: string) => { const t = normalText(text); return lower(t.slice(0, 1)) + t.slice(1); };

const isShouting = (text: string) => !/\p{Ll}/u.test(text);

/** Modelin düzelttiği metin. Güvenle gösterilemiyorsa ya da değişen bir şey yoksa null. */
export function safeFix(before: string, answer: unknown): string | null {
  if (typeof answer !== 'string') return null;
  const quoted = /^["“«].*["”»]$/.test(answer.trim()) && !/^["“«]/.test(before.trim());
  const after = clean((quoted ? answer.trim().slice(1, -1) : answer).normalize('NFC').replace(/[*`]/g, ''));
  if (after.length < 3 || after.length > LONGEST || bare(after) === bare(before) || (isShouting(after) && !isShouting(before))) return null;
  if (numbers(before) !== numbers(after) || (before.includes('?') ? !after.includes('?') : after.includes('?') && !isQuestion(fold(after.replaceAll('?', ''))))) return null;
  const old = wordsOf(before), now = wordsOf(after), typed = [...old.map((w) => w.key), ...piecesOf(before).map(joinedKey)];
  // Kısaltmanın harfleri büyüyebilir (“rs-485” → “RS-485”), yazılmış kod küçülemez; metinde olmayan kod da eklenemez.
  if (old.some((w) => w.code && !now.some((x) => x.raw === w.raw || x.raw === w.raw.toUpperCase())) || now.some((w) => w.code && !typed.some((t) => t.startsWith(w.key)))) return null;
  const kept = technical(after);
  if (technical(before).some((w) => !kept.includes(w))) return null;
  return isSameSentence(tokensOf(before), tokensOf(after)) ? after : null;
}

/** Sözcük; `name` cümle içinde büyük harfle başlayan kişi, kurum ya da ürün adı, `last` yargının son sözcüğüdür. */
interface Token { word: string; name: boolean; last: boolean }
const WORD = /[@#]?[\p{L}\p{N}]+(?:(?:['’‘`´_/@#+-]|\.(?!\p{Lu}\p{Ll}))[\p{L}\p{N}]+)*/gu;
function tokensOf(text: string): Token[] {
  const shouting = isShouting(text);
  return [...text.normalize('NFC').matchAll(WORD)].map((m) => ({
    word: m[0], name: !shouting && /^\p{Lu}/u.test(m[0]) && /[^\s.!?:]\s*["'“‘(]?$/u.test(text.slice(0, m.index)), last: /^\s*(?:$|[.,;:!?)])/.test(text.slice(m.index + m[0].length)),
  }));
}
/** Sözcükler sırayla karşılanıyor mu? Araya giren ya da düşen sözcük anlamı değiştirir. Aynı yere bir kez bakılır, yinelenen sözcükler denemeleri katlamaz. */
function isSameSentence(a: Token[], b: Token[]): boolean {
  const open: [number, number][] = [[0, 0]], seen = new Set(['0,0']);
  const go = (i: number, j: number) => { if (!seen.has(`${i},${j}`)) { seen.add(`${i},${j}`); open.push([i, j]); } };
  for (const [i, j] of open) {
    const x = a[i], y = a[i + 1], now = b[j], next = b[j + 1];
    if (!x && !now) return true;
    if (!x || !now) continue;
    if (isSameWord(x, now, b[j - 1])) go(i + 1, j + 1);
    if (y && isJoined(x.word, y.word, now.word)) go(i + 2, j + 1);
    if (next && isApart(x, now.word, next.word, a.at(-1)!.word)) go(i + 1, j + 2);
    if (y && isTwice(x, y, a[i + 2])) go(i + 1, j);
  }
  return false;
}

/** Ayrı yazılan ek ve bağlaç önündeki sözcüğe uyar: “kartı de” → “kartı da”, “hazır mi” → “hazır mı”. */
const ALSO = /^[dt][ae]$/;
const QUESTION = /^m[ıiuü](?:s[ıiuü]n(?:[ıiuü]z)?|y[ıiuü][mz]|d[ıiuü]r|y(?:d[ıiuü]|m[ıiuü]ş)(?:m|n|k|n[ıiuü]z)?)?$/;
const narrow: Record<string, string> = { a: 'ı', ı: 'ı', e: 'i', i: 'i', o: 'u', u: 'u', ö: 'ü', ü: 'ü' };
/** Sadece ünlü uyumu değişebilir. Kısaltmanın ve sayının okunuşunu tahmin etme. */
function particleAfter(before: string, typed: string): string | null {
  if (/\d$|^\p{Lu}{2,}$/u.test(before)) return null;
  const word = lower(before), last = word.match(/[aeıioöuü]/g)?.at(-1);
  if (!last) return null;
  // Bazı alıntı sözcükler ince ünlü alır. “Saat mi”, “kontrol mü”.
  const vowel = /(?:saat|harf|dikkat|seyahat)$/.test(word) ? 'i' : /(?:kontrol|petrol|^rol)$/.test(word) ? 'ü' : narrow[last]!;
  if (ALSO.test(typed)) return 'ıu'.includes(vowel) ? 'da' : 'de';
  return QUESTION.test(typed) ? typed.replace(/[ıiuü]/g, vowel) : null;
}
function isSameWord(x: Token, y: Token, before: Token | undefined): boolean {
  // “Ali’ye” ile “Aliye” başka kişilerdir. Yazılmış kesme işareti de kalkmaz.
  if ((x.name && !/^\p{Lu}/u.test(y.word)) || (/['’]/.test(x.word) ? !/['’]/.test(y.word) : /i['’]ye$/.test(y.word))) return false;
  const a = lower(x.word), b = lower(y.word);
  if (a !== b && (ALSO.test(a) || QUESTION.test(a) || ALSO.test(b) || QUESTION.test(b))) return !!before && particleAfter(before.word, a) === b;
  return isSpelling(x.word, y.word, x.name);
}

const NUMBER = 'bir|iki|uc|dort|bes|alti|yedi|sekiz|dokuz|on|yirmi|otuz|kirk|elli|altmis|yetmis|seksen|doksan|yuz|bin|yarim';
/** Birleşince ya da ayrılınca başka anlama gelebilen kısa sözler: “masa da” ile “masada”, “bir az” ile “biraz”. */
const SMALL = new RegExp(`^(?:[dt][ae]n?|k[iu]|m[iu]\\p{L}{0,4}|ve|veya|ya|ne|ile|ama|cok|az|en|bu|su|o|her|hic|degil|var|yok|${NUMBER})$`, 'u');
const letters = (a: string, b: string) => a.length > 3 ? isSpelling(a, b) : fold(a) === fold(b);
const TOGETHER = /^(?:bircok|birkac|hicbir|herhangi|herkes|bugun|birbiri|halbuki|oysaki|mademki)/, PLACE = /(?:[dt][ae]|n[dt][ae]|dun|bugun|yarin|once|sonra|simdi|sabah|aksam|gece)$/;
/** Yardımcı eylemle birleşirken değişenler: “kayıt ettim” → “kaydettim”, “red ettim” → “reddettim”. */
const FUSED: Record<string, string> = { kayit: 'kayd', red: 'redd', his: 'hiss' };
/** “Masada ki” → “masadaki”, “bir çok” → “birçok”, “bilgi sayar” → “bilgisayar”. “Saha da” ile “sahada” ayrı şeylerdir. */
function isJoined(x: string, y: string, now: string): boolean {
  const [a, b] = [fold(x), fold(y)] as const;
  if (FUSED[a] && /^e[dt]/.test(b)) return letters(FUSED[a] + y, now);
  if (!letters(x + y, now)) return false;
  if (/^k[iu](?:l[ae]r\p{L}*|n\p{L}*)?$/u.test(b)) return PLACE.test(a) || TOGETHER.test(a + b);
  return TOGETHER.test(a + b) || (!SMALL.test(a) && !SMALL.test(b));
}
/** Yargıyı bitiren çekim. Soru eki yalnız ondan ayrılır: “bitti mi”. “Eğitimi” ve “yardımı” addır. */
const FINITE = /(?:yor(?:s[iu]n(?:[iu]z)?|l[ae]r)?|[ae]c[ae]k|m[iu]s|^(?:var|yok|degil|olur|gerekir|tamam|hazir|bozuk|uygun|dogru|yanlis|eksik|mumkun|musait|gerekli|yeterli))$/, PAST = /(?:[cfhkpst]t[iu]|(?<!^(?:a|yar|ta|yu))d[iu])$/;
/** Yardımcı eylem ayrı yazılır: “farkettim” → “fark ettim”. “Kaydettim” ve “hissettim” bitişiktir. */
const DOING = /^(?:fark|test|kontrol|takip|iptal|terk|yardim|not|park|ilave|tamir|monte|analiz|rapor|devam|kabul|teklif|talep|tespit|entegre|organize|revize|elde|arz|merak|tercih|ziyaret|teyit)$/;
/** Kişisi belli geçmiş zaman: “ettim”, “gördük”. “Testim” ve “adım” addır, bu yüzden eylemler tek tek yazılıdır. */
const SAID = /^(?:et|git|yap|al|ol|ver|gel|bak|yaz|gor|bul|olc|sor|tak|sok|de|dene|ekle|bekle|gonder|duzelt|calis(?:tir)?|tamamla|hazirla|guncelle|incele|soyle|anla)[dt][iu][mk]$/;
/** Bulunma eki almayan sözler: “hemde” → “hem de”, “bugünde” → “bugün de”. */
const ADVERB = /^(?:hem|belki|yine|gene|gercekten|bugun|yarin|dun|simdi|sonra|artik|zaten|(?:bu|su|o)rada)$/;
/** Bağlaç olan “da” ancak önündeki söz bulunma eki alamayacak biçimdeyse ayrılır: “kartıda” → “kartı da”. “Toplantıda” ve “raporda” yer bildirir. */
const takesAlso = (one: string, end: string) => {
  const w = lower(one), stem = STEMS.find((s) => w.startsWith(s) && /^[ıiuü]$/.test(w.slice(s.length)) && !/[aeıioöuü]$/.test(s));
  if (/^(?:ben|biz)$/.test(w)) return (w === 'ben' ? /[iu]m$/ : /(?:[dt][iu]k|[iu]z)$/).test(fold(end));
  return w === 'ya' || !!stem || /l[ae]r[ıi]$/.test(w) || ADVERB.test(fold(w)) || SAID.test(fold(w));
};
/** Bitişik yazılan kalıplar: “ozaman”, “nekadar”, “birdaha”, “pekçok”. “Bugün” ve “biraz” düzgündür. */
const PHRASES: [first: RegExp, second: RegExp][] = [
  [/^(?:her|bir|hicbir)$/, /^sey/], [/^her$/, /^(?:gun|yer|zaman|hafta|sabah|aksam|sefer|defa|biri|iki|an$)/], [/^bir$/, /^(?:daha|an|anda|tek|sekilde)$/], [/^pek$/, /^(?:cok|az|fazla)$/], [/^hic$/, /^kimse/], [/^ara$/, /^sira$/],
  [/^(?:o|bu|su|ne)$/, /^(?:zaman|kadar|yuzden|nedenle|sebeple|sayede|sekilde|arada|sefer|an(?:da|dan|ki)?$)/],
];
/** “Herşeyi” → “her şeyi”, “bittimi” → “bitti mi”, “bende test ettim” → “ben de test ettim”. */
function isApart(x: Token, one: string, two: string, end: string): boolean {
  if (!letters(x.word, one + two)) return false;
  const [a, b] = [fold(one), fold(two)] as const;
  if (QUESTION.test(lower(two))) return (FINITE.test(a) || (x.last && PAST.test(a))) && particleAfter(one, lower(two)) === lower(two);
  if (/^d[ae]$/.test(b)) return takesAlso(one, end) && particleAfter(one, b) === b;
  // Bağlaç olan “ki” çekimli eylemden sonra hep ayrıdır: “gördümki” → “gördüm ki”.
  if (b === 'ki') return /(?:yor(?:um|uz|l[ae]r)?|^(?:dedi|demek|oyle|yeter|belli|umarim|eminim))$/.test(a) || SAID.test(a);
  if (PHRASES.some(([first, second]) => first.test(a) && second.test(b))) return true;
  if (DOING.test(a)) return /^(?:et|ed|ol)/.test(b);
  return a.length > 3 && b.length > 3 && !SMALL.test(a) && !SMALL.test(b);
}
/** İki kez yazılmış sözcük: “test test ettim”. “Tek tek” ve “adım adım” ikilemedir, tekine inince anlamı değişir. */
const ONCE = /^(?:ve|ile|icin|bu|su|de|da|ama|veya|gibi|olarak|sonra|kadar)$/, REPORTED = /..(?:[dt][iu]|yor[iu]?|[ae]c[ae]g[iu]|m[iu]s[iu]?)[mkz]$/;
const isTwice = (x: Token, y: Token, next: Token | undefined) => lower(x.word) === lower(y.word) && (ONCE.test(fold(x.word)) || REPORTED.test(fold(x.word)) || (!!next && DOING.test(fold(x.word)) && /^(?:et|ed)/.test(fold(next.word))));

export interface Piece { text: string; changed: boolean }
/** `after` metni, `before` içinde olmayan sözcükleri işaretli parçalar hâlinde. */
export function changedIn(before: string, after: string): Piece[] {
  const a = clean(before).split(' '), b = clean(after).split(' ');
  const same = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) same[i]![j] = a[i] === b[j] ? same[i + 1]![j + 1]! + 1 : Math.max(same[i + 1]![j]!, same[i]![j + 1]!);
  const out: Piece[] = [];
  const add = (word: string, changed: boolean) => {
    const last = out.at(-1);
    if (last?.changed === changed) last.text += ` ${word}`;
    else out.push({ text: word, changed });
  };
  for (let i = 0, j = 0; j < b.length;) {
    if (i < a.length && a[i] === b[j]) { add(b[j]!, false); i++; j++; }
    else if (i < a.length && same[i + 1]![j]! >= same[i]![j + 1]!) i++;
    else add(b[j++]!, true);
  }
  return out;
}
