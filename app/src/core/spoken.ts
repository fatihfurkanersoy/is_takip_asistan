// Cümlede söylenen gün ve saat. Hızlı ekle, Chat ve “AI ile bul” aynı kuralları kullanır, hangisini alacağına kendi bağlamına göre karar verir.
// Saat ya da tarih gibi görünen ölçü, sürüm, adres ve oran burada elenir. Desenler fold() sonrası metne göredir.
import { addDays, diffDays, isDay, makeDay, weekday, weekOf, yearOf, type Day } from './dates.ts';
import { AP, blank, E, OR, overlaps, W, type Span } from './turkish.ts';

/** Sayının ve gün adının başladığı yer. “v2.10”, “10.20.30.40”, “T-38”, “%3.5” ve “#31” içinden sayı alınmaz. */
const EDGE = '(?<![\\p{L}\\p{N}.:/#%_-]|\\d,)';
/** Sürenin sonunu söyleyen söz: “cumaya kadar”, “cumaya dek”. */
export const TO = `(?:kadar|dek|degin)${E}`;

// Ölçü ve sürüm

const SIGNS = '[mk]?v|m?a|m?ah|[kmg]?w|k?wh|[cdkmnu]?m|m[23]|[mk]?g|gr|sn|[mun]s|[kmg]?hz|[kmgt]b|[kmg]bps|k?ohm|[pnu]f|[num]h|dbm?|rpm|psi|[km]?pa|lt|ml|dk|dak|sa';
const MEASURES = '(?:mili|kilo|mega|mikro)?(?:volt|amper|watt|vat|metre|gram|hertz|bit)|santimetre|derece|bar|ohm|inc|(?:mili)?saniye|dakika|saat(?! ?:? ?\\d)|gun|hafta|ay|yil|litre|ton|kat|kez|kere|adet|tane';
/** Ardından ölçü birimi ya da yüzde gelen sayı saat ve tarih değildir: “12.50 V”, “12.50 voltluk”, “1.5 saat”, “1/2 inç”. “14.00 A blokta” ile “14.00 a kadar” ölçü değildir. */
const UNIT = `(?! ?(?:%(?! ?\\d)|°|(?:${SIGNS})(?! (?:${TO}|blo[kg]|salon|oda|kap[iu]))${E}|(?:${MEASURES})(?:l[iu]k|[dt][ae]n?)?${E}))`;

const RELEASE = '(?:surum|versiyon)';
/** Toplantı anlatan adlar. */
export const MEETING = '(?:toplanti|gorusme|bulusma|sunum|egitim|seminer|demo|mulakat|webinar|calistay|konferans)';
const RELEASED = new RegExp(`^ ?${RELEASE}(\\p{L}*)`, 'u'), RELEASING = new RegExp(`${RELEASE}(?: \\d{1,2}(?:\\.\\d{1,2})+(?:${AP}?\\p{L}{1,3})?|[iu] \\d{1,2}(?:\\.\\d{1,2})+)$`, 'u');
/** Mesai saatine benzeyen yazım: “14.00”, “9.30”. */
export const WORKTIME = /^(?:0?[7-9]|1\d)\.(?:00|15|30|45)$/;
/** “2.10 sürümünü” ve “sürüm 2.10” saat ya da tarih değildir. İş saatine benzeyen sayı yalın “sürüm” sözünün yanında da saattir: “14.00 sürüm toplantısı”. `to` sayıya bitişik ekin sonudur. */
function isRelease(t: string, from: number, to: number) {
  const said = t.slice(from, to), next = /^\d{1,2}(?:\.\d{1,2})+$/.test(said) ? RELEASED.exec(t.slice(to)) : null;
  return !!next?.[1] || (!WORKTIME.test(said.slice(0, 5)) && !WORKTIME.test(said.slice(0, 4)) && (!!next || RELEASING.test(t.slice(0, to))));
}

// Gün

export const DAY_STEMS = ['pazartesi', 'sali', 'carsamba', 'persembe', 'cuma', 'cumartesi', 'pazar'];
/** Uzun ad önce aranır: “cumartesi” yazan “cuma” dememiştir. */
export const WEEKDAY = [...DAY_STEMS].sort((a, b) => b.length - a.length).join('|');
/** Sondaki sert ünsüz ek alınca yumuşar: “Aralık”, “aralığa”. */
const MONTH_STEMS = ['oca[kg]', 'subat', 'mart', 'nisan', 'mayis', 'haziran', 'temmuz', 'agustos', 'eylul', 'ekim', 'kasim', 'arali[kg]'];
const MONTHS_SHORT = ['oca', 'sub', 'mar', 'nis', 'may', 'haz', 'tem', 'agu', 'eyl', 'eki', 'kas', 'ara'];
/** “Haftaya”, “gelecek hafta”. “İki haftaya” ve “bu haftaya” gelecek hafta değildir. */
const NEXT_WEEK = `(?:(?<!(?:\\d|${W}(?:bir|iki|uc|dort|bes|alti|yedi|sekiz|birkac|kac|yarim|bu|her)) )haftaya|(?:gelecek|onumuzdeki) hafta(?:ya)?)`;
const DAY_PART = 'sabah|ogleden once|ogleden sonra|ogle(?:n|yin)?|ikindi|aksamustu|aksam|gece';

/** Yılı yazılmamış tarih. Plan yazarken ileriye, eski mesajı ararken geriye bakılır, konuşmada en yakın olan alınır. */
export function dateNear(base: Day, month: number, date: number, lean: 'ahead' | 'near' | 'back'): Day | null {
  const year = yearOf(base), at = (y: number) => { const day = makeDay(y, month, date); return isDay(day) ? day : null; }, day = at(year);
  if (!day) return null;
  const gap = diffDays(base, day);
  if (lean === 'back') return gap > 0 ? at(year - 1) : day;
  return gap < (lean === 'ahead' ? -60 : -180) ? at(year + 1) : lean === 'near' && gap > 180 ? at(year - 1) : day;
}

export interface SaidDay extends Span {
  day: Day;
  /** Haftanın kaçıncı günü olduğu, yalnız gün adıyla yazıldıysa. */
  name: number | null;
  /** “dün”, “geçen cuma”. */
  past: boolean;
  /** “yarınki”, “cuma günkü”, “24 Aralık’taki”: ardındaki adı anlatır. */
  ki: boolean;
  /** “cumadan sonra”, “cumadan itibaren”: o gün değil. */
  away: boolean;
  /** “cumaya”, “yarına”: o güne. */
  toward: boolean;
  /** “cumanın raporu”, “cumalık iş”, “cuma ile ilgili”: güne ait bir şey. */
  about: boolean;
  /** “her cuma”, “cuma günleri”. */
  every: boolean;
  /** Yalnız “pazar”: çarşı da olabilir. */
  market: boolean;
  /** “bu akşam”: yanında saat yazmıyorsa yalnız günün bölümünü söyler. */
  part: boolean;
}
const DAY_CASE = `(?:(?<ki> ?${AP}?(?:n?[dt][ae])?k[iu](?:n\\p{L}{0,3})?)|(?<away>${AP}?n?[dt][ae]n)|(?<about>${AP}?(?:n?[iu]n|l[iu]k\\p{L}*))|(?<toward>${AP}?[yn]?[ae])|${AP}?(?:[yn]?[iu]|n?[dt][ae]))?`;
const dayPattern = (months: string[]) => new RegExp(`${EDGE}(?<every>her )?(?:${[
  `(?:(?<next>${NEXT_WEEK}) )?(?<rel>bugun|yarin|(?<=hafta(?:ya)? )ayni gun)|(?<far>obur ?gun|evvelsi gun|dun)`,
  `(?<part>bu (?:${DAY_PART}))`,
  `(?:(?<turn>${NEXT_WEEK}|gelecek|onumuzdeki|gecen(?: hafta)?|bu(?: hafta)?) )?(?<name>${WEEKDAY})(?<named> gunu?(?! sonu))?`,
  `(?<!\\d ?(?:[-–]|ile|ve|${OR}) ?)(?<date>\\d{1,2}) (?<month>${months.join('|')})(?: (?<year>\\d{4}))?`,
].join('|')})${DAY_CASE}${E}(?<again> gunleri${E})?`, 'gu');
const DAY_WORDS = dayPattern(MONTH_STEMS), DAY_WORDS_SHORT = dayPattern([...MONTH_STEMS, ...MONTHS_SHORT]);
const ABOUT_IT = /^ (?:ile )?(?:ilgili|alakali|hakkinda)/;
/** Tarihin ardından onu adlandıran söz: “24 Aralık günü”, “24.12.2026 tarihine kadar”. “Tarihli” ve “tarihindeki” ardındaki adı anlatır. */
const CALLED = new RegExp(`^ (?:(?:tarihi|gunu)(?:(?<toward>n[ae])|(?<away>nd[ae]n)|nd[ae](?<ki>ki(?:n\\p{L}{0,3})?)?)?|(?<kind>tarihli|gunku))${E}`, 'u');
function calledAt(t: string, to: number) {
  const m = CALLED.exec(t.slice(to)), g = m?.groups ?? {};
  return { to: to + (m?.[0].length ?? 0), named: !!m, toward: !!g.toward, away: !!g.away, ki: !!(g.ki || g.kind) };
}
/** “Pazar araştırması” gün değildir. */
export const MARKET = /^ (?:arastirma|analiz|pay[iu]|fiyat|yeri|alani|buyuklu|deger|kosul|lider|trend|strateji|ekonomi|talebi|talepleri)/;
/** Sözle ve ay adıyla yazılan günler. `short` “24 Ara” gibi kısa ay adlarını da okur; “2 ara kablo” yazılabilen yerde kullanılmaz. */
export function daysIn(t: string, base: Day, lean: 'ahead' | 'near', short = false): SaidDay[] {
  return [...t.matchAll(short ? DAY_WORDS_SHORT : DAY_WORDS)].flatMap((m) => {
    const g = m.groups!, from = m.index, called = calledAt(t, g.month && !(g.ki || g.away || g.about || g.toward) ? from + m[0].length : t.length), to = called.named ? called.to : from + m[0].length, rest = t.slice(to), market = m[0] === 'pazar', day = market && MARKET.test(rest) ? null : resolveDay(g, base, lean);
    return day ? [{ from, to, day, name: g.name ? DAY_STEMS.indexOf(g.name) : null, past: /^(?:dun|evvelsi)/.test(g.far ?? '') || (g.turn ?? '').startsWith('gecen'), ki: !!g.ki || called.ki, away: !!g.away || called.away, toward: !!g.toward || called.toward, about: !!g.about || ABOUT_IT.test(rest), every: !!(g.every || g.again), market, part: !!g.part }] : [];
  });
}
function resolveDay(g: Record<string, string | undefined>, base: Day, lean: 'ahead' | 'near'): Day | null {
  if (g.part) return base;
  if (g.rel) return addDays(base, (g.rel === 'yarin' ? 1 : 0) + (g.next ? 7 : 0));
  if (g.far) return addDays(base, g.far.startsWith('obur') ? 2 : g.far === 'dun' ? -1 : -2);
  if (g.name) {
    const i = DAY_STEMS.indexOf(g.name), ahead = addDays(base, (i - weekday(base) + 7) % 7), turn = g.turn ?? '';
    if (turn.startsWith('gecen')) return turn === 'gecen' ? addDays(ahead, -7) : addDays(weekOf(base), i - 7);
    return /^(?:haftaya|(?:gelecek|onumuzdeki) hafta)/.test(turn) ? addDays(weekOf(base), 7 + i) : ahead;
  }
  const month = MONTH_STEMS.findIndex((x) => new RegExp(`^${x}$`).test(g.month!)) + 1 || MONTHS_SHORT.indexOf(g.month!) + 1, date = Number(g.date);
  if (!g.year) return dateNear(base, month, date, lean);
  const day = makeDay(Number(g.year), month, date);
  return isDay(day) ? day : null;
}

export interface NumberDate extends Span {
  date: number; month: number; year: number | null;
  /** Günü ve ayı iki haneli ya da yılı yazılı: “24.12”, “3.8.2026”. Tek haneli “3.8” çoğu kez sürümdür. */
  full: boolean;
  slash: boolean;
  /** Ek almış: “3.8’de”, “3.8’e kadar”. */
  cased: boolean;
  /** Tarih olduğu söylenmiş: “3.8 günü”, “3.8 tarihli”. */
  named: boolean;
  /** “24/7”, “1/2” ve “3/4” tarih de oran da olabilir. */
  ratio: boolean;
  ki: boolean;
  away: boolean;
  toward: boolean;
}
const DM = '\\d{1,2}[./](?:0?[1-9]|1[0-2])(?!\\d)';
const NUMBER_DATE = new RegExp(`${EDGE}(?<!\\d[./]\\d{1,2} ?[-–] ?)(\\d{1,2})([./])(\\d{1,2})(?:\\2(20\\d\\d|\\d\\d))?(?:(?<at>${AP}?n?[dt][ae](?<ki>k[iu])?|${AP}?y?[ae](?= ${TO}))|${AP}(?:[yn]?[aeiu]|n?[dt][ae]n|n?[iu]n|l[iu]k))?${E}(?![.,:/]\\d| ?[-–] ?${DM})${UNIT}`, 'gu');
/** Rakamla yazılan tarihler. Ölçü, sürüm, adres ve tarih aralığı alınmaz. İki haneli yıl `base` yılına yakın olmalı: “5/10/15” tarih değildir. */
export function numberDates(t: string, base: Day): NumberDate[] {
  return [...t.matchAll(NUMBER_DATE)].flatMap((m) => {
    const from = m.index, end = from + m[0].length, called = calledAt(t, end), date = Number(m[1]), month = Number(m[3]), year = m[4] ? (m[4].length === 4 ? Number(m[4]) : 2000 + Number(m[4])) : null, digits = m[1]!.length + m[3]!.length;
    if (!isDay(makeDay(year ?? 2024, month, date)) || (m[4]?.length === 2 && Math.abs(year! - yearOf(base)) > 3)) return [];
    // “24.12 sürüm toplantısı” o günün toplantısıdır, “3.8 sürüm toplantısı” o sürümün.
    if (isRelease(t, from, end) && !(digits === 4 && new RegExp(`^ ${RELEASE} ${MEETING}`, 'u').test(t.slice(end)))) return [];
    const slash = m[2] === '/';
    return [{ from, to: called.to, date, month, year, full: digits === 4 || year !== null, slash, cased: !!m.groups!.at, named: called.named, away: called.away, toward: called.toward, ratio: slash && year === null && ((date === 24 && month === 7) || (date < month && [2, 3, 4, 8].includes(month))), ki: !!m.groups!.ki || called.ki }];
  });
}
export const dayOfNumber = (d: NumberDate, base: Day, lean: 'ahead' | 'near' | 'back'): Day | null => (d.year ? makeDay(d.year, d.month, d.date) : dateNear(base, d.month, d.date, lean));

const APPOSED = /^(?:,? ?| \()$/;
/**
 * Metindeki bütün günler. Gün adı yanındaki tarihi açıklar, ikisi tek gündür: “15 Ocak Cuma günü”, “salı, 29.12”, “yarın (salı)”. Tarihe uymayan gün adı ayrı durur.
 * Yoksa “15 Ocak Cuma 14.00” bu haftanın cuması sanılırdı.
 */
export function datesIn(t: string, base: Day, lean: 'ahead' | 'near', short = false): { days: SaidDay[]; numbers: NumberDate[] } {
  const all = daysIn(t, base, lean, short), names = all.filter((d) => d.name !== null && !d.every), used = new Set<Span>();
  const join = <T extends Span & { ki: boolean; away: boolean; toward: boolean }>(x: T, day: Day | null): T => {
    const n = day && names.find((n) => !overlaps(n, x) && !used.has(n) && n.name === weekday(day) && APPOSED.test(between(t, x, n)));
    if (!n) return x;
    used.add(n);
    const shut = Number(t[n.from - 1] === '(' && t[n.to] === ')');
    return { ...x, from: Math.min(x.from, n.from), to: Math.max(x.to, n.to + shut), ki: x.ki || n.ki, away: x.away || n.away, toward: x.toward || n.toward };
  };
  const numbers = numberDates(t, base).map((n) => { const whole = join(n, dayOfNumber(n, base, lean)); return whole === n ? n : { ...whole, named: true }; });
  const days = all.map((d) => (d.name === null ? join(d, d.day) : d));
  return { days: days.filter((d) => !used.has(d)), numbers };
}

/** Gün söylemeyen hafta: “haftaya”, “bu hafta”. `day` haftanın ilk günüdür. */
export interface SaidWeek extends Span { day: Day; toward: boolean }
const WEEKS = new RegExp(`${W}(?<now>bu hafta(?:ya)?)${E}|${W}${NEXT_WEEK}${E}`, 'gu');
export const weeksIn = (t: string, base: Day): SaidWeek[] =>
  [...t.matchAll(WEEKS)].map((m) => ({ from: m.index, to: m.index + m[0].length, day: addDays(weekOf(base), m.groups!.now ? 0 : 7), toward: m[0].endsWith('ya') }));

// Saat

export interface Clock extends Span {
  start: number; end: number | null;
  /** “14:00” ve “saat 14” saattir. “14.00” sürüm ya da ölçü de olabilir, “14’te” ancak bir günün ya da toplantının yanında saattir, “öğlen” ancak bir günün yanında 12.00’dir. */
  form: 'sure' | 'dotted' | 'bare' | 'noon';
  /** Mesai saati gibi yazılmış: “14.00”. */
  office: boolean;
  /** Ek almış: “14.00’te”. */
  cased: boolean;
  /** “14.00’teki”: ardındaki adı anlatır. */
  ki: boolean;
  /** “14.00’e kadar”: başlangıç değil, son saattir. */
  until: boolean;
  /** “14.00’ten sonra”, “14.00’ten 15.30’a aldık”: o saat değil. */
  away: boolean;
}
const HOUR = '[01]?\\d|2[0-3]', MIN = '[0-5]\\d', PART = `(?:(?<part>${DAY_PART})(?:leyin|[iu])?,? )?`;
/** “1 saat 15 dakika” süredir, oradaki “saat 15” saat değildir. “24.12 saat 14:00” ve “24 Aralık 2026 saat 14:00” tarihten sonraki saattir. */
const SAAT = '(?<saat>(?<!(?:(?<![./]\\d|\\d{3})\\d|yarim|bucuk|bir|iki|uc|dort|bes|kac) )saat ?:? ?(?=\\d))?';
const ABOUT = `(?: (?:gibi|civari(?:nda)?|sularinda|suralarinda|saatlerinde|saatinde)${E})?`;
/** Saatin aldığı ek. Boşlukla yazılan “16 da” ile “14.00 a kadar” da okunur. */
const CASE = `(?<case> ?${AP}?[dt][ae](?:(?<away>n)|(?<ki>ki(?:n\\p{L}{0,3})?))?|${AP}?y?[ae]| y?[ae](?= ${TO})|${AP}\\p{L}{1,6})?${E}(?<till> ${TO})?${ABOUT}`;
const END = `(?![.,:]?\\d| yon)${UNIT}`;
const CLOCK = new RegExp(`${EDGE}${PART}${SAAT}(?<h>${HOUR})(?:(?<sep>[.:])(?<m>${MIN})|(?<half> bucu(?:k|g(?=a))))?${CASE}${END}`, 'dgu');
const RANGE = new RegExp(`${EDGE}${PART}${SAAT}(?<h>${HOUR})(?:(?<sep>[.:])(?<m>${MIN}))?(?:(?<dash> ?[-–—] ?)|(?<ile> ile )|(?<den> ?${AP}?[dt][ae]n ))(?:saat )?(?<h2>${HOUR})(?:[.:](?<m2>${MIN}))?(?:(?<ara> aras[iu]\\p{L}*)|(?<kadar> ?${AP}?y?[ae] ${TO})| ?${AP}?[dt][ae](?<ki>ki)?)?${E}${ABOUT}${END}`, 'gu');
/** “Öğle yemeği”, “öğle arası” ve “öğleden sonra” bir saat söylemez. */
const NOON = new RegExp(`${W}ogle(?:n|ne|ye|yin)?${E}(?! (?:yeme|ara|tatil|mola|paydos|namaz|saat|sonra|once))`, 'gu');
/** “3’te 1”, “10’da 9’u” ve “3’te 1 oranında” orandır. “14’te 3 parça getir” ile “14’te 3. katta” saattir. */
const RATIO = new RegExp(`^ (\\d{1,3})(?: ?${AP}?s?[iu](?:n\\p{L}{1,3})?${E}|(?= ?(?:$|[,;!?)\\n]|\\.\\s*$|oran|kadar|civar)))`, 'u');
const NEXT_MEETING = new RegExp(`^[\\s,]*${MEETING}`, 'u'), LAST_MEETING = new RegExp(`${W}${MEETING}\\p{L}{0,4}[\\s,:]*$`, 'u');

/** “Akşam 8” 20.00’dir, “sabah 6” 06.00. Bölüm yazmıyorsa “saat 3” günlük dilde öğleden sonradır, “03.00” değildir. */
function hourOf(written: string, part: string | undefined, minutes: boolean): number {
  const hour = Number(written);
  if (!part) return !minutes && !written.startsWith('0') && hour >= 1 && hour <= 6 ? hour + 12 : hour;
  const late = /^(?:ogleden sonra|ikindi|aksam)/.test(part) ? hour >= 1 && hour < 12 : part === 'gece' ? hour >= 7 && hour < 12 : /^ogle(?!den)/.test(part) && hour >= 1 && hour < 6;
  return late ? hour + 12 : hour;
}
/** Metindeki saatler, yazıldıkları sırayla. Hangisinin alınacağına `form` alanına ve çevresine bakan karar verir. */
export function clocksIn(t: string): Clock[] {
  const out: Clock[] = [];
  for (const m of t.matchAll(RANGE)) {
    const { part, saat, h, sep, m: min, h2, m2, dash, ile, den, ara, kadar, ki } = m.groups! as Record<string, string | undefined> & { h: string; h2: string };
    // Dakikasız “14-15” yalnız “saat 14-15” ya da “14-15 arası” yazınca saattir. “14.00 ile 15.00” iki ayrı saat de olabilir, “arası” gerekir.
    if ((ile && !ara) || (den && !kadar) || (!ara && (!!min !== !!m2 || (!min && !(saat && dash))))) continue;
    const start = hourOf(h, part, !!min) * 60 + Number(min ?? 0), end = hourOf(h2, part, !!m2) * 60 + Number(m2 ?? 0), clear = sep === ':' || saat || part;
    if (end > start) out.push({ from: m.index, to: m.index + m[0].length, start, end, form: clear ? 'sure' : sep ? 'dotted' : 'bare', office: start % 5 === 0 && end % 5 === 0, cased: !!(ara || kadar), ki: !!ki || /ki/.test(ara ?? ''), until: false, away: false });
  }
  for (const m of blank(t, out, '\u0000').matchAll(CLOCK)) {
    const { part, saat, h, sep, m: min, half, case: ek, till, ki, away } = m.groups! as Record<string, string | undefined> & { h: string }, from = m.indices!.groups!.h![0], number = sep ? `${h}${sep}${min}` : h, rest = t.slice(m.index + m[0].length);
    // Boşlukla yazılan “14 te” iki haneliyse ektir, “3 de” bağlaç da olabilir.
    const placed = !!till || (new RegExp(h.length > 1 ? `^ ?${AP}?[dt][ae]` : `^${AP}?[dt][ae]`).test(ek ?? '') && !(Number(RATIO.exec(rest)?.[1] ?? 24) < Number(h)));
    if (!sep && !saat && !half && !placed && !(part && NEXT_MEETING.test(rest))) continue;
    if (part === 'gece' && Number(h) === 12) continue; // hangi günün gecesi olduğu belli değil
    if (sep === '.' && isRelease(t, from, from + number.length + (ek && !ek.startsWith(' ') ? ek.length : 0))) continue;
    out.push({ from: m.index, to: m.index + m[0].length, start: hourOf(h, part, !!min) * 60 + (half ? 30 : Number(min ?? 0)), end: null, form: sep === ':' || saat || half || part ? 'sure' : sep ? 'dotted' : 'bare', office: WORKTIME.test(number), cased: !!ek, ki: !!ki, until: !!till, away: !!away });
  }
  for (const m of t.matchAll(NOON)) {
    const span = { from: m.index, to: m.index + m[0].length };
    if (!out.some((c) => overlaps(c, span))) out.push({ ...span, start: 720, end: null, form: 'noon', office: false, cased: false, ki: false, until: false, away: false });
  }
  return out.sort((a, b) => a.from - b.from);
}

// Zaman sözcükleri

/** Zamanı söyleyen adların aldığı ekler: “günü”, “haftanın”, “sonrasına”, “arasındaki”, “üç günlüğüne”. */
const NOUN_END = '(?:l[iu][kg])?(?:l[ae]r)?(?:s?[iu])?(?:n|[yn]?[ae]|n?[iu]n?|y[iu]|n?[dt][ae]n?)?(?:k[iu](?:n\\p{L}{0,3})?)?';
const TIME_STEMS = [
  `bugun|yarin|dun|evvelsi|ertesi|obur|gelecek|onumuz|gecen|${WEEKDAY}|${MONTH_STEMS.join('|')}`,
  'saniye|dakika|dk|saat|gun|hafta|ay|yil|mesai|zaman|tarih|vaki?t|sure|donem|bayram|yilbasi|tatil',
  'sabah|ogle(?:n|den)?|ikindi|aksam(?:ustu)?|gece|gunduz',
  'once|sonra|bas|son|orta|ara|civar|sular|itibar|bitim|ileri|geri|one|erken|gec|ilk',
  'yarim|bucu[kg]|ceyre[kg]|birkac|bir|iki|uc|dor[td]|bes|alti|yedi|sekiz|dokuz|on|yirmi|otuz|kirk|elli',
].join('|');
const TIME_NUMBER = '\\d{1,2}(?:[.:]\\d{2}|[./]\\d{1,2}[./](?:20)?\\d{2}|/\\d{1,2}|\\.\\d(?=\\p{L}))?';
const TIME_WORD = new RegExp(`^(?:${TIME_NUMBER}(?:[–—-]${TIME_NUMBER})?\\p{L}{0,6}|20\\d\\d\\p{L}{0,3}|(?:${TIME_STEMS})${NOUN_END})$`, 'u');
/** Sözcük tek başına zamandan mı söz ediyor? “6”, “17.00–17.30”, “ocağa”, “sonrasına”, “beşe”. Kesme işareti atılmış hâlini alır. Ek almamış “3.8” sürüm de olabilir, “#431” iş numarasıdır. */
export const isTimeWord = (word: string) => TIME_WORD.test(word);

// Komşuluk

const between = (t: string, a: Span, b: Span) => (a.to <= b.from ? t.slice(a.to, b.from) : t.slice(b.to, a.from));
/** Yan yana mı duruyorlar? Aralarında yalnız “günü”, “için” ya da virgül olabilir. */
export const beside = (t: string, a: Span, b: Span) => overlaps(a, b) || /^[\s,]*(?:gun(?:u|ku)|icin)?[\s,]*$/.test(between(t, a, b));
/** İki zamanı ya da iki günü birbirine bağlayan söz: “yarın ve cuma”, “14.00 ya da 15.00”, “yarın olmazsa cuma”, “yarın mı cuma mı”. */
const JOINED = new RegExp(`^\\s*(?:ve|ile|d[ae]|${OR}|olmazsa|m[iu],?(?: yoksa)?|,|[-–—])\\s*$`, 'u');
export const joined = (t: string, a: Span, b: Span) => !overlaps(a, b) && JOINED.test(between(t, a, b));
/** “Toplantı 14’te”, “14’te toplantı”. */
export const besideMeeting = (t: string, x: Span) => NEXT_MEETING.test(t.slice(x.to)) || LAST_MEETING.test(t.slice(0, x.from));

/** Belli bir zamanda yapılan işler. */
const JOB = 'test|olcum|deneme|kontrol|bakim|montaj|mesai|vardiya|nobet|teslimat|sevkiyat|sinav|ders|mac|yeme[kg]|kahvalti|namaz';
export const EVENT = `${MEETING}|${JOB}`;
const PAPER = 'rapor|analiz|plan|program|cizelge|liste|tablo|dosya|ozet|not|tutana[kg]|kay(?:it|d)|veri|cizim|tasarim|odeme|fatura|siparis|bulten|yayin|mail|e-?posta|mesaj|odev|gundem|is';
/** Toplantıdan başka işler ve belgeler. */
export const WORK = `${JOB}|${PAPER}`;
/** Bir günün ya da saatin adını alabilen her şey. */
const ITEM = `(?:${EVENT}|${PAPER})(?:l[ae]r)?`;
/** Ek ve “günü” almamış zaman: “cuma”, “24 Aralık”, “14:00”. */
const PLAIN = new RegExp(`(?:${WEEKDAY}|${MONTH_STEMS.join('|')}|\\d|bucuk|ogle)$`, 'u');
const NAMES = new RegExp(`^ ${ITEM}(?:s[iu](?:n\\p{L}{1,4}|yl[ae])?|[iu]n(?:[iu]|[ae]|d[ae]n?|[iu]n))${E}`, 'u'), NAMES_LAST = new RegExp(`^ ${ITEM}[iu]\\s*(?:$|[@\\u0000,;(–—-]|(?:var|olacak)\\s*$)`, 'u');
/**
 * Zaman, ardındaki adın parçası mı? “Cuma toplantısı”, “pazartesi raporunu”: çıkarılırsa geride “toplantısı” kalır. “Cuma raporu gönder” cümlesinde ek zamana değil nesneye aittir.
 * `times` cümledeki bütün zamanlardır. Ad onlardan birinin önünde de biter: “cuma eğitimi 10:00”.
 */
export const isNamed = (t: string, x: Span, times: readonly Span[] = []) => PLAIN.test(t.slice(x.from, x.to)) && (NAMES.test(t.slice(x.to)) || NAMES_LAST.test(blank(t, times, '\u0000').slice(x.to)));

/** Zaman bir son teslim mi? “… kadar”, “mesai bitimine kadar”, “akşamına kadar”, “cuma toplantısına kadar”, “cumaya yetiştir”; “son gün …”, “teslim tarihi …”, “en geç …”. */
const TILL = new RegExp(`^ ?(?:(?:(?:mesai|gun) )?(?:bitimine|sonuna) |(?:sabah|aksam)(?:a|ina) |ogle(?:[ny]e|nine) |gece(?:ye|sine) |${MEETING}(?:y?[ae]|s?[iu]n[ae]) )?${TO}|^ ?(?:\\p{L}+ )?yetis(?!kin)`, 'u');
/** Son günün önündeki söz: “son gün perşembe”, “en geç cuma”. */
export const DUE_WORD = /(?:(?:son (?:gun|tarih|teslim)|teslim(?: tarihi| gunu)?|termin|deadline)\p{L}*|en gec) ?:? ?$/u;
export const isDue = (t: string, x: Span) => TILL.test(t.slice(x.to)) || DUE_WORD.test(t.slice(0, x.from));

/** Zamanın önüne yazılan etiket: “Tarih: 24.12.2026”, “Tarih ve saat: …”, “Saat: 14:00”. “Başlangıç tarihi:” bir adın parçasıdır, “son gün:” son günü söyler. */
const LABEL = new RegExp(`${W}(?<!${W}son )(?:(?:tarih|gun|zaman)(?: ?(?:ve|/|-) ?saat)?|saat) ?: ?$`, 'u');
/** Zaman başlıktan çıkarken etiketi de gider. Etiketin başladığı, yoksa zamanın kendi yeri. */
export const labelAt = (t: string, from: number) => from - (LABEL.exec(t.slice(0, from))?.[0].length ?? 0);

/** “Yarın değil cuma”, “yarın olmaz”: zamanın ardından gelen ret. “Değil mi?” ret değildir. */
const REFUSAL = new RegExp(`^,? (?:degil${E}(?! ?m[iu]${E})|olma(?:z|s[iu]n)${E}),?`, 'u');
/** “Yarına bırakma”, “haftaya kalmasın”: o güne ertelenmesi istenmiyor. “Yarın bırakma testi yap” öyle değildir, gün yönelme eki almamıştır. */
const NOT_LATER = new RegExp(`^ (?:birak|kal|sark|(?:erte|ote)le(?:n)?)m[ae](?:d[ae]n|s[iu]n(?:l[ae]r)?|y[iu]n(?:[iu]z)?|y[ae]l[iu]m)?${E},?`, 'u');
export const refusalOf = (t: string, x: Span & { toward?: boolean }) => (REFUSAL.exec(t.slice(x.to)) ?? (x.toward ? NOT_LATER.exec(t.slice(x.to)) : null))?.[0] ?? '';
/** Reddedilen günler ve saatler. “Yarın 14.00 değil, cuma 10.00”: başka bir gün de söylendiyse reddedilen saatin günü onunla gider. */
export function refusedIn(t: string, days: readonly (Span & { toward?: boolean })[], clocks: readonly Span[]): Set<Span> {
  const out = new Set<Span>([...days, ...clocks].filter((x) => refusalOf(t, x)));
  for (const c of clocks) {
    const own = out.has(c) && days.find((d) => d.to <= c.from && beside(t, d, c));
    if (own && days.some((d) => d !== own && !out.has(d))) out.add(own);
  }
  return out;
}
