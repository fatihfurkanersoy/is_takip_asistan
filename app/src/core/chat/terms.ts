// “AI ile bul” cümlesinde aranacak sözler ve bağlaçların anlamı: hepsi geçmeli, en az biri geçmeli, hiçbiri geçmemeli.
// Arama kutusuna yazılan metin buradan geçmez, orada her sözcük olduğu gibi aranır. Metin fold() sonrası gelir, sözcükler kullanıcının yazdığı gibi döner.
import { fold } from '../text.ts';
import { AP, BUT, OR, OWNED, W } from '../turkish.ts';
import { HOLE, QUOTE } from './wish.ts';

export interface Terms {
  /** Hepsi geçmeli: “fren ve batarya”. */
  all: string[];
  /** Her kümeden en az biri geçmeli: “fren veya batarya”. */
  any: string[][];
  /** Hiçbiri geçmemeli: “batarya hariç”. */
  not: string[];
}

// Aranmayan sözcükler

/** Koşula dönüşen ya da aramada işe yaramayan sözcüklerin kökleri. Ardından her ek gelebilir. */
const STEMS = [
  'rapor|dosya|belge|dokuman|mesaj|ileti(?!m|sim)|ilett|yanit|cevap|cevab|yorum|sohbet|kayit|kaydi(?!r)|kanal|gru[pb]|oda(?!k)|chat|rocket|pdf|excel|fotograf|resi?m|gorsel|goruntu|surum(?!leme|lu)|versiyon|etiket',
  'gonder|paylas|yolla|soyle|konus|bahse[td]|dedi|demis|diyen|yaz(?:an|ar|d[iu](?!r)|mis|m[ae]y[ae]n|i(?!l[iu]m|c[iu]))|at(?:t[iu]|an|mis|il(?:an|mis))|ist(?:iyor|em|ed[iu]|e[yn]en|emis)|geld[iu]|gelmis|ver(?:d[iu]|en|mis|il(?:en|d[iu]|mis))',
  '(?:yukle|ekle|guncelle)(?:d[iu]|yen|nen|nd[iu]|n?mis)|hazirla(?:d[iu]|yan|nan|mis)|yap(?:t[iu]|ar|ab|mis|iyor|il(?:d[iu]|mis))|ett[iu]|ed(?:en|er|eb|il|iyor)|ol(?:du|mus|mayan|acak)|icer(?:en|iyor|sin|mesi)',
  'getir|goster(?!ge|im)|indir(?!im|ge)|cikar(?!im)|(?:t?ara)(?:d[iu]|nan|yan|m[ae](?:d[ae]n|[mn][iu]?\\p{L}*|y[iu]n))|t?ariyor|bakt[iu]|bakiyor|bakm[ae]|bul(?:d[iu]|un(?:an|d[iu]|mus)|am[aiu]|uyor)|sor(?:d[iu]|an|mus|ul(?:an|d[iu]|mus)|uyor)|hangi|nere|once(?!l)|sonra|ilgili|ilgilen|hakkinda|gecmis|gecerli(?!l)',
].join('|');
/** Kısa sözler yalnız kendi ekleriyle atılır: “o” ile “ölçüm”, “ve” ile “veri”, “geri” ile “gerilim” karışmaz. */
const KI = '(?:ki\\p{L}*|n)?', SHORT = [
  `(?:o|bu|su)(?:n(?:un?|a|da${KI}|lar\\p{L}*)|ra(?:da${KI}|ya|si\\p{L}*))?|(?:ben|sen|[bs]iz)(?:[ei]|de${KI}|[iu][mn](?:ki\\p{L}*|le)?)?|[bs]ana|b?oyle|ayni(?:si\\p{L}*)?`,
  `ne(?:y[ei]|yin|yle|si|ler\\p{L}*|den|dir|yd[iu])?|nasil|niye|nicin|kim(?:in|[ei]|den?|deyd[iu]|dir|d[iu]|ler\\p{L}*|se\\p{L}*)?|kac(?:[ai]|in|ta|t[iu]|inci)?|m[iu](?:s[iu]n(?:[iu]z)?|y[iu][mz]|yd[iu]\\p{L}*|d[iu]r)?`,
  `bir(?:i(?:n[iu]n?|s[iu]\\p{L}*)?|kac|az|den|likte)?|icin(?:de${KI})?|yani|da|de|ki|gibi|diye|dahil|dair|degil(?:d[iu]\\p{L}*|m[iu]s|se)?|kadar|the|en|hal(?:i(?:n(?:[iu]|e|den?|deki))?|ler\\p{L}*)?|son(?:u(?:n(?:u|da${KI}|cu\\p{L}*))?)?`,
  `(?:yeni|eski)(?:si(?:n[iu])?|ler\\p{L}*|den|ye)?|guncel(?:i|ini|ler\\p{L}*)?|ol(?:an(?:i|in|lar\\p{L}*)?|arak|ur|sa|sun|up|m[ae]s[iu]|mak)|yap(?:(?:an|ilan)(?:lar\\p{L}*)?)?|yaz|et|yarin(?:ki)?|tekrar|daha|geri(?:ye|de|den)?|lazim|gerek(?:iyor|ir)?|baglan`,
  `var(?:d[iu]r?|sa|mis)?|yok(?:tu|sa|mus)?|hep(?:si\\p{L}*)?|(?:tum|butun)(?:u(?:n[iu]n?)?)?|gelen(?:ler\\p{L}*)?|soru(?:su(?:n[iu]n?)?|yu|lar\\p{L}*)?|konu(?:yu|nun|da(?:ki)?|lar\\p{L}*)?|sey(?:i|ler\\p{L}*)?|ek(?:i(?:n[iu]|nde(?:ki)?)?|te(?:ki|dir)?|li|ler\\p{L}*)?`,
  `(?:arsiv|sunucu)d[ae](?:n|ki\\p{L}*)?|sunucuya|tarafindan|tarih(?:li|inde(?:ki)?)|aras(?:i|inda(?:ki)?)|(?:hafta|ay|gun|yil)(?:[yns]?[iu](?:n(?:[aeiu]|d[ae]${KI})?)?|d[ae]${KI}|y?[ae]|k[iu])?|acaba|lutfen|rica|merhaba|selam|gec(?:en(?:i|ler\\p{L}*)?|er|iyor|sin|tigi|mesi)`,
  // İstek biçimleri: “bakar mısın”, “arama yap”, “bulsana”. “Bakım”, “bulgu” ve “aralık” aranır.
  `(?:bak(?!ir)|bul|t?ara|arastir|gi[td]|sor(?!un))(?:[aeiu]?r|t(?:[iu]r)?|y?[ae]bil\\p{L}*|y?[ae]l[iu]m|s[ae]n[ae]|(?:[iu]?[ln])?s[iu]n|y?[iu]n(?:[iu]z)?|y?[iu]p|y?[iu]ver\\p{L}*|m[ae]k|m[ae]m(?:[iu]z)?)?`,
  // Neden, koşul ve pekiştirme bağlaçları. Aranacak sözü anlatmaz, birbirine bağlar.
  `cunku|zira|dolayisiyla|dolayi|yuzden|nedenle|sebeple|neden|eger|sayet|ise|(?:sart|kosul|kayd)(?:iyla|uyla)|uzere|hatta|bile|dahi|zaten|yine|yoksa|artik|ayrica|ustelik|halde|ragmen|gore|taraf(?:i|indan)`,
].join('|');
/** Arama ve postane sözleri: aranmaz, koşula dönüşür ya da cümleyi kurar. */
export const isCommon = (t: string) => COMMON.test(t);
const COMMON = new RegExp(`^(?:${STEMS}|(?:${SHORT})$)`, 'u');
/** “… ifadesi”, “… yazan mesaj”: tırnağın ya da “geçen”in yanında aranacak sözün adıdır, kendisi aranmaz. */
const CAPTION = /^(?:ifade|soz(?:u|un|leri|cu[gk]|cukler)|kelime|cumle|metin|metn|ibare)\p{L}*$/u, SAYS = /^(?:gecen|geciyor|gecer|gecsin|iceren|gecmey|icermey)/;

const SUFFIX = /^(\p{L}{4,}?)(?:(?:l[ae]r)?(?:[iu]n[iu]n|[iu]nd[ae]n|[iu]nd[ae]|[iu]n[iu]|s[iu]n[iu]|[iu]n|n[iu]n|d[ae]n|t[ae]n|d[ae]|t[ae]|y[iu]|[iu]|(?:[dt][ae]|[iu]n)ki(?:l[ae]r)?(?:[iu]n?)?)|l[ae]r)$/u;
/** Eki olabilecek sözcüğün kökü, kullanıcının yazdığı harflerle. Arama parça eşleştirdiği için fazla kısalan kök yalnız sonucu genişletir. */
export const stemOf = (word: string) => (/\d/.test(word) || word.length < 7 ? word : word.slice(0, SUFFIX.exec(fold(word))?.[1]!.length));

// Sözcük, bağlaç, sınır

type Kind = 'word' | 'quote' | 'filler' | 'hole' | 'stop' | 'comma' | 'and' | 'or' | 'ya' | 'mi' | 'ne' | 'only' | 'contrast' | 'except' | 'outside' | 'lacking' | 'sans';
interface Token { kind: Kind; t: string; raw: string }
const END = '(?=[\\s,;:()!?….]|$)', op = (kind: Kind, body: string) => `${W}(?<${kind}>${body})${END}`;
const TOKEN = new RegExp([
  `(?<quote>${QUOTE}+)`, `(?<hole>${HOLE}+)`, '(?<comma>(?<!\\d),|,(?!\\d))', `(?<stop>[;:()\\[\\]!?…]|(?<!\\d)\\.(?=\\s|$)|${W}${BUT}${END})`,
  op('filler', '(?:ile )?(?:ilgili|alakali)\\p{L}*'), op('or', OR), op('and', '(?:ve|ile|hem(?: de)?|&|\\+)'), op('ya', 'ya'), op('mi', 'm[iu](?:,? yoksa)?'), op('ne', 'ne(?: de)?'), op('only', 'sadece|yalniz(?:ca)?'),
  // “Değil mi?” soru ekidir. “Olmasın” ve “istemiyorum” dışlar; “olmayan” ile “olmadan” yanlarındaki söze göre okunur.
  op('contrast', 'degil(?! ?m[iu])'), op('outside', 'disinda(?:ki\\p{L}*)?'),
  op('except', 'haric(?: tut\\p{L}*| ol(?:sun|acak|arak|mak))?|haricinde(?:ki\\p{L}*)?|(?:ol|icer|gec|bulun)m[ae](?:s[iu]n(?:l[ae]r)?|m[ae](?:l[iu]|k|s[iu])(?: (?:sart|kosul|kayd)\\p{L}*| uzere)?)|istem(?:iyoruz|iyorum|em|eyiz)'),
  op('lacking', '(?:ol|icer|gec|bulun|yaz)m[ae]y[ae]n\\p{L}*'), op('sans', '(?:ol|icer|gec|bulun)m[ae]d[ae]n'),
  // “3,3” ile “3.3” bölünmez.
  `(?<word>(?:[^\\s.,;:()\\[\\]!?…"“”${QUOTE}${HOLE}]|\\.(?=[^\\s])|(?<=\\d),(?=\\d))+)`,
].join('|'), 'gu');

const holds = (x: Token | undefined): x is Token => x?.kind === 'word' || x?.kind === 'quote';
const DIGIT = /\d/, coded = (x: Token) => x.kind === 'word' && DIGIT.test(x.t);
/** Ardındaki adla tamlama kuran sözcük: “testi”, “kablosu”. */
const owned = (x: Token) => x.kind === 'word' && x.t.length > 3 && !DIGIT.test(x.t) && OWNED.test(x.t);
/** “Sürücü”, “alıcı”: iyelik eki değildir, ardından gelen adı niteler. */
const AGENT = /[iu]c[iu]$/;
/** “Sahada”, “motordan”: yer söyler, ardındaki öbeğe girmez. */
const PLACED = /^\p{L}{3,}[dt][ae]n?$/u;
/** “Kartın fren testi”: tamlayan. “Yakın”, “benzin” gibi ek almamış adlar değildir. */
const GENITIVE = /^(?!(?:altin|yakin|metin|zemin|benzin|derin|serin|uzun|yogun|olgun|durgun|kadin|yayin|basin|akin|salgin|yangin|gergin|kesin|temin|tahmin|uygun|vitamin|butun|ekin|satin|gelin|odun|sabun|kanun|burun|boyun|oyun|koyun|toplam)$)\p{L}{3,}[iu]n$/u;
/** Yan yana iki sözcüğün arasında öbek biter mi? “motor kartı | batarya”, “sahada | fren”. “Kumanda kartı” ve “sürücü modülü” bölünmez. `led`: ilk sözcüğün de önünde niteleyeni var. */
const breaks = (a: Token, b: Token, led: boolean) => a.kind === 'quote' || b.kind === 'quote' || (!owned(b) && ((led && owned(a) && !AGENT.test(a.t)) || PLACED.test(a.t) || GENITIVE.test(a.t)));

/** `at` yerinde biten söz öbeğinin başı. */
function startOf(ts: readonly Token[], at: number): number {
  let from = at;
  while (holds(ts[from - 1]) && !breaks(ts[from - 1]!, ts[from]!, holds(ts[from - 2]))) from--;
  return from;
}
/** `at` yerinde başlayan söz öbeğinin sonu. */
function endOf(ts: readonly Token[], at: number): number {
  let to = at;
  while (holds(ts[to + 1]) && !breaks(ts[to]!, ts[to + 1]!, to > at)) to++;
  return to;
}
/** Aranan sözün ardında durabilen, anlamını değiştirmeyen sözler: “batarya raporu hariç”, “fren geçen mesajlar ya da …”. */
const LIGHT = /^(?:rapor|dosya|belge|dokuman|mesaj|ileti|yanit|cevap|cevab|yorum|sohbet|konusma|yazisma|kay[iu]?[dt]|pdf|excel|fotograf|resi?m|gorsel|goruntu|surum|versiyon|ek(?:i|ler|li)|gecen|iceren|olan|yazan|gelen|konu|(?:ile )?ilgili|hakkinda|ifade|soz|kelime|cumle|metin|metn|da$|de$)/;
const back = (ts: readonly Token[], i: number) => { let k = i; while (ts[k]?.kind === 'filler' && LIGHT.test(ts[k]!.t)) k--; return holds(ts[k]) ? k : -1; };
const ahead = (ts: readonly Token[], i: number) => { let k = i; while (ts[k]?.kind === 'filler' || ts[k]?.kind === 'hole' || ts[k]?.kind === 'only') k++; return holds(ts[k]) ? k : -1; };

// Hariç tutulanlar

/** “Bunun dışında”, “onlar hariç”: önceki cümleye bakar, bir söz dışlamaz. */
const PRONOUN = /^(?:o|bu|su)(?:n\p{L}*)?$/u;
/** “Hazır değil”, “test edilmiş değil”: dışlamaz, durum bildirir. */
const PREDICATE = /^(?:hazir|uygun|dogru|belli|kesin|net|gerekli|mumkun|tamam|iyi|kotu|normal|ayni|yeterli|onemli|acik|kapali|musait|sorun|problem|sorunlu|guncel|aktif|bagli|takili|saglam|stabil|kararli|temiz|dolu|bos|tam|dogal|calisir|sabit|esit|olasi|\p{L}+(?:m[iu]s|yor|[ae]c[ae]k|m[ae]li))$/u;
/** “Mesai dışında”, “limit dışındaki”: yer ya da sınır söyler. */
const BOUND = /^(?:mesai|saha|ofis|bina|garanti|limit|sinir|aralik|tolerans|sehir|yurt|kapsam|hat|plan|program|normal|standart|menzil|kabin|fabrika|servis|sistem|kontrol|is|okul|oda|kutu|panel|spec|spek|beklenen)(?:l[ae]r)?(?:[iu]n)?$/;
/** “Limit dışında kalan”, “aracın dışında çekilen”. Göndermek ve yazmak yer söylemez: “batarya dışında gönderilen”. */
const SPATIAL = /^(?!gonder|paylas|yaz|at[ai]|ilet|yukle|konus|gec|icer)\p{L}+[ae]n(?:l[ae]r\p{L}*)?$/u;
/** “Batarya içermeyen motor raporları”: ardından yalnız yalın sözcükler ve mesaj anlatan bir ad gelir ya da cümle biter. “Testi geçmeyen kartın raporu” bir kartı anlatır. */
const DOCUMENT = /^(?:rapor|dosya|belge|dokuman|mesaj|ileti|yanit|cevap|cevab|yorum|sohbet|konusma|yazisma|kay[iu]?[dt]|pdf|excel|fotograf|resi?m|gorsel|goruntu|surum|paket|her sey|olan)/;
function describesFile(ts: readonly Token[], i: number): boolean {
  if (/y[ae]nl[ae]r/.test(ts[i]!.t) || !ts[i + 1] || ts[i + 1]!.kind === 'comma') return true;
  let k = i + 1;
  while (ts[k]?.kind === 'word' && !owned(ts[k]!) && !GENITIVE.test(ts[k]!.t) && !PLACED.test(ts[k]!.t)) k++;
  return ts[k]?.kind === 'filler' && DOCUMENT.test(ts[k]!.t);
}
/** `i` yerindeki söz, önündeki öbeği gerçekten dışlıyor mu? Emin olunamayan söz aranır. */
function excludes(ts: readonly Token[], i: number, at: number): boolean {
  const { kind, t } = ts[i]!, last = ts[at]!, next = ts[i + 1], lone = owned(last) && startOf(ts, at) === at;
  switch (kind) {
    case 'except': return true;
    case 'contrast': return !PREDICATE.test(last.t) && !ts.slice(0, at).some((x) => x.kind === 'only');
    case 'outside': return !BOUND.test(last.t) && !(next && next.kind !== 'quote' && SPATIAL.test(next.t));
    // “Testi geçmeyen”, “sensörü olmayan” ve “onaylı olmayan” bir nesneyi anlatır.
    case 'lacking': return !(lone && /^(?:gec|ol)/.test(t)) && !(t.startsWith('ol') && (PREDICATE.test(last.t) || /l[iu]$|[dt][ae]$/.test(last.t))) && describesFile(ts, i);
    case 'sans': return !next || next.kind === 'comma' || (next.kind === 'filler' && /^(?:t?ara|bul|getir|goster|bak)/.test(next.t));
    default: return false;
  }
}
/** Dışlanan öbekleri bulur, yerlerini kapatır. “Fren ve batarya hariç” ikisini de dışlar. */
function takeExcluded(ts: Token[]): string[] {
  const out: { at: number; words: Token[] }[] = [], take = (from: number, to: number) => { out.push({ at: from, words: ts.slice(from, to + 1) }); for (let k = from; k <= to; k++) ts[k] = { ...ts[k]!, kind: 'hole' }; };
  // “Ne motor ne de batarya”
  const none = ts.flatMap((x, i) => (x.kind === 'ne' && holds(ts[i + 1]) ? [i + 1] : []));
  if (none.length > 1) for (const from of none) take(from, endOf(ts, from));
  for (const [i, x] of ts.entries()) {
    if (!/^(?:except|contrast|outside|lacking|sans)$/.test(x.kind) || (ts[i - 1] && PRONOUN.test(ts[i - 1]!.t))) continue;
    let at = back(ts, i - 1);
    if (at < 0 || !excludes(ts, i, at)) continue;
    const group: [number, number][] = [];
    const repeated = /^d[ae]$/.test(ts[at + 1]?.t ?? '');
    for (let k = at; k >= 0; ) {
      const from = startOf(ts, k);
      group.push([from, k]);
      const link = ts[from - 1]?.kind;
      k = link === 'and' || link === 'or' || (link === 'comma' && group.length > 1 && !repeated) ? (holds(ts[from - 2]) ? from - 2 : -1) : -1;
    }
    // “Fren ve batarya değil” yalnız bataryayı dışlar, aranacak başka söz varsa ikisini de.
    const others = ts.some((y, k) => holds(y) && !group.some(([a, b]) => k >= a && k <= b));
    for (const [a, b] of x.kind === 'contrast' && !others && !repeated ? group.slice(0, 1) : group) take(a, b);
  }
  return out.sort((a, b) => a.at - b.at).map((x) => x.words.map((w) => (w.kind === 'quote' ? w.raw : stemOf(w.raw))).join(' '));
}

// Seçenekler

/** İki yanın ortak sözleri: “fren veya batarya testi”, “batarya kartı veya kablosu”, “T-38 fren veya balata”, “T-38 veya T-40 fren”. Ortak söz her sonuçta aranır. */
function shareOf(items: Token[][]): Token[] {
  const last = items.at(-1)!, first = items[0]!, others = items.slice(0, -1), shared: Token[] = [];
  if (last.length > 1 && owned(last.at(-1)!) && others.every((x) => !owned(x.at(-1)!))) while (last.length > 1 && owned(last.at(-1)!)) shared.push(last.pop()!);
  else if (first.length > 1 && items.every((x) => owned(x.at(-1)!)) && items.slice(1).every((x) => x.length === 1)) shared.push(...first.splice(0, first.length - 1));
  if (first.length > 1 && coded(first[0]!) && items.slice(1).every((x) => !x.some(coded) && x.length < first.length)) shared.push(first.shift()!);
  else if (last.length > 1 && coded(last[0]!) && others.every((x) => x.length === 1 && coded(x[0]!))) shared.push(...last.splice(1));
  else if (last.length > 1 && coded(last.at(-1)!) && !others.some((x) => x.some(coded))) shared.push(last.pop()!);
  return shared;
}
/** “Veya” ile bağlanan öbekleri bulur, yerlerini kapatır. Bir yanı boş kalan bağlaç koşul kurmaz. */
function takeChoices(ts: Token[]): Token[][][] {
  const out: Token[][][] = [];
  // “Fren ve balata veya batarya”: “ve” daha sıkı bağlar.
  const left = (at: number) => { let from = startOf(ts, at); while (ts[from - 1]?.kind === 'and' && holds(ts[from - 2])) from = startOf(ts, from - 2); return from; };
  const right = (at: number) => { let to = endOf(ts, at); while (ts[to + 1]?.kind === 'and' && holds(ts[to + 2])) to = endOf(ts, to + 2); return to; };
  for (let i = 0; i < ts.length; i++) {
    if (ts[i]!.kind !== 'or') continue;
    const a = back(ts, i - 1), b = ahead(ts, i + 1);
    if (a < 0 || b < 0) continue;
    const spans: [number, number][] = [[left(a), a], [b, right(b)]];
    // “Fren, balata veya batarya”: virgülden önceki öbek de aynı türdense seçenektir.
    for (let from = spans[0]![0]; ts[from - 1]?.kind === 'comma' && holds(ts[from - 2]) && coded(ts[from - 2]!) === coded(ts[from]!); from = spans[0]![0]) spans.unshift([left(from - 2), from - 2]);
    for (let k = spans.at(-1)![1] + 1; ; k = spans.at(-1)![1] + 1) {
      while (ts[k]?.kind === 'filler' && LIGHT.test(ts[k]!.t)) k++;
      const next = ts[k]?.kind === 'or' ? ahead(ts, k + 1) : -1;
      if (next < 0) break;
      spans.push([next, right(next)]);
    }
    const items = spans.map(([x, y]) => ts.slice(x, y + 1).filter(holds)), shared = new Set(shareOf(items));
    for (let k = spans[0]![0]; k <= spans.at(-1)![1]; k++) if (!shared.has(ts[k]!)) ts[k] = { ...ts[k]!, kind: 'hole' };
    out.push(items);
    i = spans.at(-1)![1];
  }
  return out;
}

const unique = (words: readonly string[]) => [...new Map(words.map((w) => [fold(w), w])).values()];
/** `t` örtülmüş metindir, `raw` ile harf harf aynı uzunluktadır. */
export function termsIn(t: string, raw: string): Terms {
  const tokens = [...t.matchAll(TOKEN)].map((m): Token => {
    const kind = Object.entries(m.groups!).find(([, v]) => v !== undefined)![0] as Kind, said = raw.slice(m.index, m.index + m[0].length);
    if (kind === 'quote') return { kind, t: m[0], raw: `"${said.slice(1, -1).trim()}"` };
    if (kind !== 'word') return { kind, t: m[0], raw: said };
    const cut = m[0].search(new RegExp(`${AP}|\\.+$`)), bare = cut < 0 ? m[0] : m[0].slice(0, cut), skip = /^\.+/.exec(bare)?.[0].length ?? 0, word = bare.slice(skip);
    return { kind: word.length < 2 || COMMON.test(word) ? 'filler' : 'word', t: word, raw: said.slice(skip, skip + word.length) };
  });
  for (const [i, x] of tokens.entries()) {
    // “Motorla ilgili”: ek bağlaca aittir, aranan söz “motor”dur.
    const tail = x.kind === 'word' && /^(?:ilgili|alakali)/.test(tokens[i + 1]?.t ?? '') ? (/^\p{L}{3,}?(y?l[ae])$/u.exec(x.t)?.[1]!.length ?? 0) : 0;
    if (tail) { x.t = x.t.slice(0, -tail); x.raw = x.raw.slice(0, -tail); }
    const near = (k: number) => tokens[k]?.kind === 'quote' || (k > i && tokens[k]?.kind === 'filler' && SAYS.test(tokens[k]!.t)) || tokens[k]?.kind === 'lacking';
    if (x.kind === 'word' && CAPTION.test(x.t) && (near(i - 1) || near(i + 1))) x.kind = 'filler';
  }
  const all: Token[] = [], any: string[][] = [], not: string[] = [];
  for (let from = 0, i = 0; i <= tokens.length; i++) {
    if (i < tokens.length && tokens[i]!.kind !== 'stop') continue;
    const ts = tokens.slice(from, i);
    from = i + 1;
    // “Ya fren ya batarya” ve “fren mi batarya mı”: ikinci “ya” ile ilk “mi”, “ya da” yerine geçer. Tek başlarına bağlamazlar.
    for (const [k, x] of ts.entries()) {
      // “Fren de batarya da olmasın”: ilk bağlaç “ve” gibi iki sözü birleştirir.
      if (x.kind === 'filler' && /^d[ae]$/.test(x.t) && holds(ts[k - 1]) && holds(ts[k + 1])) {
        const tail = ts[endOf(ts, k + 1) + 1];
        if (tail?.kind === 'filler' && /^d[ae]$/.test(tail.t)) ts[k] = { ...x, kind: 'and' };
      }
      if (x.kind === 'ya') ts[k] = { ...x, kind: ts.slice(0, k).some((y) => y.t === 'ya') && holds(ts[k - 1]) ? 'or' : 'filler' };
      if (x.kind === 'mi') ts[k] = { ...x, kind: holds(ts[k - 1]) && (x.t.endsWith('yoksa') || ts[endOf(ts, k + 1) + 1]?.kind === 'mi') ? 'or' : 'filler' };
    }
    not.push(...takeExcluded(ts));
    for (const items of takeChoices(ts)) {
      const words = unique(items.map((x) => x.map((w) => w.raw).join(' ')));
      if (words.length > 1) any.push(words.slice(0, 6));
      else all.push(...items[0]!);
    }
    all.push(...ts.filter(holds));
  }
  // Sözcükler cümledeki sırayla durur.
  const order = new Map(tokens.map((x, i) => [x, i]));
  return { all: unique(all.sort((a, b) => order.get(a)! - order.get(b)!).map((x) => x.raw)).slice(0, 6), any: any.slice(0, 3), not: unique(not).slice(0, 6) };
}
