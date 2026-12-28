// Cümle ne söylüyor: oldu mu, olmadı mı, yoksa soruluyor ya da bir koşula mı bağlanıyor? Toplantının iptali, yeniden yapılması ve ertelenmesi burada anlaşılır.
// Cümle “ama”, virgül ve noktadan bölünür, her yargı ayrı okunur. Desenler fold() sonrası metne göredir.
import { isTimeWord, MEETING, WORK } from '../spoken.ts';
import { AP, BUT, clauseSpans, E, isConditional, isDenied, isQuestion, W, type Span } from '../turkish.ts';

const TAG = /^(?:degil|di|oyle|dogru) ?m[iu]/;
// “Ne toplantı ne de eğitim iptal edildi.” İki özne ya da iki fiil aynı olumsuz yargıya aittir.
const NEITHER = new RegExp(`${W}ne .+? ne de \\S`, 'u');
const MAYBE = new RegExp(`${W}(?:belki|sanirim|saniyorum|galiba|herhalde|muhtemelen|tahminimce|zannedersem|zannediyorum|olabilir(?:mis)?|(?:ihtimal|olasili[gk])(?:la|le|[iu](?: (?:var|yuksek|buyuk|cok|fazla))*)|gibi (?:gorun|duruyor)\\p{L}*|olsa gerek)${E}`, 'gu');
/** Yargı yalnız bir olasılık mı? “Belki” önündeyse ya da cümle onunla bitiyorsa bu yargıyı anlatır: “iptal oldu galiba”. “İptal ettik belki haftaya yaparız” derken sonraki sözündür. */
const isMaybe = (c: string, from: number, to: number) => [...c.matchAll(MAYBE)].some((m) => m.index < from || !/[\p{L}\p{N}]/u.test(c.slice(Math.max(to, m.index + m[0].length))));
/** Bir şey bildiren yargılar. “Hava kötüyse, toplantı iptal” ile “toplantı iptal, değil mi?” bir şeyin olduğunu bildirmez. */
function statementSpans(t: string): (Span & { text: string })[] {
  const all = clauseSpans(t).map((x) => ({ ...x, text: t.slice(x.from, x.to).trim() }));
  return all.filter(({ text }, i) => {
    const before = all[i - 1]?.text, after = all[i + 1]?.text;
    return !NEITHER.test(text) && !isQuestion(text) && !isConditional(text) && !(before && isConditional(before) && !/[.!?…]$/.test(before)) && !(after && TAG.test(after));
  });
}
export const statements = (t: string) => statementSpans(t).map((x) => x.text);
/** Sözün ardından gelip onu tersine çeviren: “uygun değil”, “uygun olmaz”, “bende yok”. */
const TURNED = /^\p{L}*(?: (?:degil|yok|olma|gelm|gorunm)\p{L}*)?/u;
/** Söylenen gerçekten olmuş ya da kararlaştırılmış mı? “Çözüldü mü?”, “çözülmedi”, “çözülürse” ve “uygun değil” sayılmaz. */
export const says = (rx: RegExp, t: string) => statements(t).some((c) => {
  const m = rx.exec(c), whole = m && m[0] + TURNED.exec(c.slice(m.index + m[0].length))![0];
  return !!whole && !isDenied(whole) && !/ yok\p{L}*$/u.test(whole);
});

/** `says` gibi, ama olasılık da yetmez: “belki toplantı yaparız”, “çözüldü galiba”. */
export const decides = (rx: RegExp, t: string) => statements(t).some((c) => { const m = rx.exec(c); return !!m && says(rx, c) && !isMaybe(c, m.index, m.index + m[0].length); });

// Yargı toplantının kendisini mi anlatıyor? “Testi yapmıyoruz” ve “siparişi iptal ettik” toplantı için söylenmemiştir.

const CASES = '(?:lar|ler)?(?:y?[iu]|n?[iu]n|[iu]?m[iu]z(?:[iu]n?)?|n[iu]z(?:[iu]n?)?|s[iu](?:n(?:[iu]n?)?)?)?';
const SELF = `(?:${MEETING}|konusma|davet|randevu|etkinli[kg]|program|organizasyon|plan|call)`, ITSELF = new RegExp(`^${SELF}${CASES}$`, 'u');
/** Toplantı cümlenin öznesidir: “toplantı Selin’in isteğiyle …”. “Toplantı için”, “toplantı öncesi” değildir. */
const LEADS = new RegExp(`${W}${SELF}(?:lar|ler)?(?:[iu]?m[iu]z|n[iu]z)?(?= )(?! (?:icin|once|sonra|hakkinda|ile|ilgili|sirasinda|boyunca))`, 'u');
/** Adı yazınca toplantı sayılmayan işler ve nesneler. */
const THING = new RegExp(`^(?:${WORK}|bilet|ucus|rezervasyon|abonelik|uyelik|kargo|tale[pb]|izin|izn|ihale|sozlesme|teklif|butce|fiyat|surum|versiyon|uretim|servis|kurulum|guncelleme|yukleme|numune|malzeme|parca|kart|cihaz|arac|unite|modul|yazilim|donanim|oda|salon|paket|otel|gezi|fuar|ziyaret|proje|gorev|ozellik)${CASES}$`, 'u');
/** Belirtme ya da iyelik eki almış söz: “kablajı”, “müşteri ziyareti”. “Veli” ve “müşteri” de böyle biter, kimin ne yaptığını fiil söyler. */
const MARKED = /^\p{L}{3,}(?<![dt])[iu]$/u, OWNER = /^\p{L}{2,}[iu]n$/u;
/** Fiilden önce durup başka bir nesne göstermeyen sözler. */
const SPARE = new RegExp(`^(?:${[
  `${BUT}|ve|cunku|yani|hem|d[ae]|ki`,
  'bu(?:nu)?|onu?|su|biz(?:im)?|hep(?:si(?:ni)?)?|her(?:kes)?|arkadaslar|ne yazik|baska|diger|ayni|yeni|eski|uygun|musait|planlanan|planlandigi|konusulan',
  'ma+lesef|ne|yazik|artik|simdilik|simdi|hala|halen|henuz|daha|yine|gene|tekrar|yeniden|kesin(?:likle)?|galiba|sanirim|herhalde|muhtemelen|zaten|aslinda|tam|pek|hic|cok|az|biraz|belki|pardon|evet|hayir|tamam|selam|merhaba|gunaydin|gibi|kadar|sekilde|olarak|birlikte|online|uzaktan|cevrimici|yuz|yuze|kisa|uzun|suresiz|gecici|mecburen|nihayet|hemen|acilen|acil|resmen|aniden|y?[ae]',
  '\\p{L}+(?:[dt][ae]n?|yl[ae])', // “sahada”, “müşteriyle”
].join('|')})$`, 'u');
/** “Müşteri gelmediği için yapmıyoruz”, “talebi üzerine”: neden ya da aracı, sözün nesnesi değildir. */
const REASON = /^(?:icin|diye|nedeniyle|sebebiyle|yuzunden|dolayi|oturu|uzerine|uzere|gore|geregi|ragmen|karsin|tarafindan)$/;
const PLAIN = new RegExp(AP, 'gu');
/** Fiili kim yapıyor? “Aldık” (biz) ve “aldı” (biri) başka bir özne ister, “alındı” ile “yarına kaldı” yanındaki sözü anlatır. */
type Voice = 'we' | 'they' | 'it';
const PASSIVE = /^(?:(?:erte|ote)len|al[iu]n|cekil|tasin|kaydiril|birakil|atil|sark|kal|onaylan|sabitlen|kesin|netles(?!tir)|ed[iu]l|ol)|degis(?!tir)/, FIRST = /(?:[dt][iu][mk]|yor(?:um|uz)|g[iu][mz]|m[iu]s[iu][mz])$/;
const voiceOf = (verb: string): Voice => (!verb || PASSIVE.test(verb) ? 'it' : FIRST.test(verb) ? 'we' : 'they');
/** Önündeki yalın söz nesnesidir: “cumaya uçak aldım”, “otel ayarladım”. */
const TAKES = /^(?:al(?![iu]n)|ayarla)/;
/** “Rapor hastalık nedeniyle …” raporu anlatır. “Araç gelmediği için …” ile “test arızası nedeniyle …” derken baştaki ad nedenin parçasıdır. */
const opensWithThing = (words: readonly string[]) => THING.test(words[0]!) && words.length !== 2 && !words.some((w) => /(?:[dt][iu]g|[ae]c[ae]g|m[ae]s)[iu]$/.test(w));
/** Fiilden geriye doğru ilk anlamlı söz neyi gösteriyor? Yoksa sözün konusu toplantıdır, çünkü konuşma onun hakkındadır. */
function subjectOf(before: string, verb: string, voice = voiceOf(verb)): 'meeting' | 'thing' | 'other' {
  const words = before.trim().split(/\s+/).map((w) => w.replace(PLAIN, '').replace(/^[^\p{L}\p{N}#]+|[^\p{L}\p{N}]+$/gu, '')).filter((w) => w);
  let phrase = false; // az önce atlanan “ofisinde” ya da “isteğiyle”, önündeki “Selin’in” ile birlikte okunur
  for (let i = words.length - 1; i >= 0; i--) {
    const word = words[i]!;
    if (word.startsWith('#')) return 'thing';
    if (REASON.test(word) || (phrase && OWNER.test(word))) return opensWithThing(words.slice(0, i)) ? 'thing' : 'meeting';
    if (ITSELF.test(word)) return 'meeting';
    if (isTimeWord(word) || (word === 'is' && words[i - 1] === 'ilk')) { // “yarın sabah ilk iş”
      phrase = false;
      continue;
    }
    if (THING.test(word)) return 'thing';
    if (word === 'ile') {
      i--; // “müşteri ile” birlikte atlanır
      continue;
    }
    if (SPARE.test(word)) {
      phrase = true;
      continue;
    }
    // “Kablajı iptal ettik” nesnedir. “Veli iptal etti” ise yapandır.
    if (voice !== 'they' && MARKED.test(word)) return 'thing';
    if (i === words.length - 1 && TAKES.test(verb)) return 'other';
    if (LEADS.test(`${words.slice(0, i).join(' ')} `)) return 'meeting';
    return voice === 'they' || (voice === 'we' && !OWNER.test(word)) ? 'meeting' : 'other';
  }
  return 'meeting';
}

/** Toplantı hakkında söylenen. `off` iptal, `on` iptal edilmedi, `again` yapılıyor, `moved` ertelendi ya da başka zamana alındı, `open` saati kesin değil, `firm` kesinleşti. */
export type Verdict = 'off' | 'on' | 'again' | 'moved' | 'open' | 'firm';

const HELD = [
  `(?<=${W}(?:tekrar|yeniden|yine|gene) (?:\\S+ ){0,3})(?:yap|gorus|bulus|toplan|konus|duzenle|planla)(?!m[iae])\\p{L}*`,
  `(?:yapiyoruz|yapacagiz|yapilacak|yapiliyor|gorusuyoruz|gorusecegiz|bulusuyoruz|bulusacagiz|toplaniyoruz|toplanacagiz|gecerli|yapilmasina karar|devam ed(?:iyor|ecek)\\p{L}*|olacak)${E}`,
];
const HOLDS = new RegExp(`${W}(?:${HELD.join('|')})`, 'u'), STANDS = new RegExp(`${W}${MEETING}${CASES} var${E}`, 'u');
const DROPS = new RegExp(`${W}(?:(?:yap(?:il)?|gerceklestir(?:il)?|gerceklesi?|toplan|gorus|bulus)(?:m[iu]yor(?:uz)?|m[ae]y[ae]c[ae](?:k|g[iu]z))|ol(?:muyor|mayacak))${E}`, 'u');
const GONE = new RegExp(`${W}${MEETING}${CASES} yok${E}|${W}${MEETING}${CASES.replace('y?[iu]', 'y?[aeiu]')} gerek (?:yok|kalmadi)`, 'u');
const PASSED = '(?:[dt][iu]|m[iu]s|[iu]?yor|y?[ae]c[ae][kg])\\p{L}*';
/** “Ertelendi”, “erteliyoruz”, “erteleyeceğiz”. “Ertelenmedi” ile “ertelemiyoruz” uymaz. */
export const POSTPONED = new RegExp(`${W}(?:(?:erte|ote)le?n?${PASSED}|ileri bir tarihe)`, 'u');
/** Bir zamana doğru: “cumaya”, “15.00’e”, “saate”, “ileri”. “16.00’da” öyle değildir. */
const TOWARD = '(?:(?<![dt])[ae]|(?:saat|subat|mart|vakt|dord)[ae]|ileri|geri|\\d)';
const SHIFT = `(?:al|cek|tasi|kal|birak|at|sark)(?:[iu]?[nl])?${PASSED}`;
/** “15.00’e aldık”, “cumaya bırakıldı”, “saat değişti”. “16.00’da aldım” zamanı değiştirmez. */
const MOVED = new RegExp(`${POSTPONED.source}|${W}(?:kaydir(?:il)?${PASSED}|(?<=${TOWARD} (?:\\p{L}+ )?)${SHIFT}|(?:saat|tarih|gun)\\p{L}{0,4} (?:(?:\\d\\S*|olarak) )*degis(?:ti|mis|ecek|iyor)\\p{L}*)`, 'u');
const SHIFTED = new RegExp(`${W}${SHIFT}`, 'u'), IS_TOWARD = new RegExp(`${TOWARD}$`, 'u');
/** Yalın hâli de “a” ya da “e” ile bitenler: “az önce aldım”, “10 dakika kaldı”. */
const BARE = /^(?:once|sonra|gece|ogle|sure|sene|hafta|orta|ara|dakika|saniye)$/;
/** Yeni bir zamana mı alındı? “Oda 2’ye alındı” ve “Teams’e taşındı” yeri değiştirir, “cumaya kadar süre aldık” hiçbirini. */
function isRetimed(c: string) {
  const m = POSTPONED.test(c) ? null : SHIFTED.exec(c), words = c.slice(0, m?.index).replace(PLAIN, '').trim().split(/\s+/).slice(-4);
  // “15.00 aldık” saattir, “10 dakika kaldı” süredir.
  return !m || words.some((word, i) => IS_TOWARD.test(word) && isTimeWord(word) && !BARE.test(word) && words[i + 1] !== 'kadar' && (!/\d$/.test(word) || /^(?:y?[ae])?$/.test(words[i + 1] ?? '')));
}
const FIRM = new RegExp(`${W}(?:kesinles(?:ti|mistir)|kesin(?:dir)?(?=[\\s.!]*$| (?:saat |olarak )?\\d)|netles(?:ti|tirdik)|onaylan(?:di|mistir)|sabitle(?:dik|dim|ndi)|anlastik|ayarladim)${E}`, 'u');
const OPEN = new RegExp(`${W}(?:(?:kesin|net|belli|sabit) degil|(?:kesinles|netles|belirlen|onaylan|kararlas|belli ol)m[ae]\\p{L}*|degisebil\\p{L}*|belirsiz)`, 'u');

const CANCEL = new RegExp(`${W}iptal(?<tail>\\p{L}*)(?: (?:henuz |daha |su an(?:da)? )?(?<verb>(?:ed|et|ol)\\p{L}*))?(?<rest>.*)$`, 'u');
/** “İptal” sözünün geçtiği yargı. “İptal edilmedi”, “iptal olabilir” ve “iptal edelim” iptal değildir. */
function cancelled(c: string, anything = false): Verdict | null {
  const m = CANCEL.exec(c);
  if (!m) return null;
  const { tail, verb = '', rest } = m.groups! as { tail: string; verb?: string; rest: string };
  if (!anything && subjectOf(c.slice(0, m.index), verb) === 'thing') return null;
  // Bir ihtimal, koşul veya olumsuz emir, önceden kesinleşmiş kararı değiştirmez.
  if (isMaybe(c, m.index, c.length - rest.length) || /^(?:edil|et|ol)(?:m[ae])?s[ae]/.test(verb) || /^(?:etme|olma)$/.test(verb) || /^ uzere/.test(rest)) return null;
  if (isDenied(verb) || /^ (?:degil|istemi|gerek (?:yok|kalm)|gerekm|luzum|vazgec|niyetim)/.test(rest)) return 'on';
  if (tail && !/^(?:dir|mis|di)$/.test(tail)) return null; // “iptali”, “iptaller”
  if (/^(?:(?:ed|edil|ol)[ae]bil|(?:et|edil|ol)m[ae](?:d[ae]n|y[ae]n)|olur|ed(?:il)?er|edilir)/.test(verb)) return null;
  if (/^(?:ed(?:il)?elim|etsek|ed(?:il)?sin|etme[ky])/.test(verb) && !/^ (?:zorunda|durumunda)/.test(rest)) return 'open';
  if (/^(?:edil|ol)[ae]n$/.test(verb)) return HOLDS.test(rest) ? 'again' : new RegExp(`^ (?:\\S+ )?${MEETING}`, 'u').test(rest) ? 'off' : null;
  return 'off';
}
function verdictOf(c: string): Verdict | null {
  if (/(?<!\p{L})iptal/u.test(c)) return cancelled(c);
  const about = (rx: RegExp, voice?: Voice) => { const m = rx.exec(c); return m && subjectOf(c.slice(0, m.index), m[0], voice) === 'meeting' ? m : null; };
  // “Belki cumaya alınır” yalnız saati belirsizleştirir, başka bir karar bildirmez.
  const told = (m: RegExpExecArray, v: Verdict) => (!isMaybe(c, m.index, m.index + m[0].length) ? v : v === 'moved' ? 'open' : null);
  // “Test yapacağız” derken fiilin önündeki söz yapan değil, yapılan şeydir.
  const dropped = GONE.exec(c) ?? about(DROPS, 'it');
  if (dropped) return told(dropped, 'off');
  if (about(OPEN, 'it')) return 'open';
  const moved = about(MOVED);
  if (moved && isRetimed(c)) return told(moved, 'moved');
  const held = STANDS.exec(c) ?? about(HOLDS, 'it');
  if (held) return told(held, 'again');
  const firm = about(FIRM);
  return firm && told(firm, 'firm');
}
/** Mesajdaki yargılar ve yerleri, söylendikleri sırayla. */
export interface Ruling extends Span { verdict: Verdict; text: string }
export const rulingsIn = (t: string): Ruling[] => statementSpans(t).flatMap((x) => { const verdict = verdictOf(x.text); return verdict ? [{ ...x, verdict }] : []; });
export const verdictsIn = (t: string): Verdict[] => rulingsIn(t).map((r) => r.verdict);
/** Ne olduğuna bakılmadan bir şeyin iptal edildiği ya da yapılmayacağı söyleniyor. */
export const isDropped = (t: string) => statements(t).some((c) => { const m = DROPS.exec(c); return cancelled(c, true) === 'off' || (!!m && !isMaybe(c, m.index, m.index + m[0].length)); });
