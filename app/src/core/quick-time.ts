// Hızlı ekle cümlesindeki günlerden ve saatlerden kaydın kendi zamanını seçer.
// Reddedilen (“yarın değil cuma”) ya da seçenek olan (“yarın veya cuma”) zaman kaydın zamanı değildir. Başka bir şeyi anlatan (“yarınki toplantının notlarını yaz”) başlıkta kalır, saati alınmaz.
import { addDays, diffDays, weekOf, type Day } from './dates.ts';
import { beside, besideMeeting, clocksIn, datesIn, dayOfNumber, DUE_WORD, EVENT, isDue, isNamed, joined, labelAt, MEETING, refusalOf, refusedIn, TO, weeksIn, type Clock, type NumberDate, type SaidWeek } from './spoken.ts';
import { blank, E, overlaps, W, type Span } from './turkish.ts';

/** Cümleden çıkarılacak parça. `stays` yalnız renklenir, başlıkta da kalır. */
export interface Cut extends Span { kind: 'day' | 'time'; stays?: true }
export interface QuickTime { day: Day | null; week: Day | null; due: Day | null; start: number | null; duration: number | null; cuts: Cut[] }

interface DayHit extends Span { type: 'day'; day: Day; ki: boolean; every?: boolean; part?: boolean; market?: boolean; toward?: boolean }
type ClockHit = Clock & { type: 'clock' };
/** “Bu hafta” yalnız “haftaya” ile birlikte yazıldıysa anlam taşır. */
type WeekHit = SaidWeek & { type: 'week'; ki: false };
type Hit = DayHit | ClockHit | WeekHit;

const MEETS = new RegExp(`${W}${MEETING}`, 'u'), NEXT_MEETING = new RegExp(`^ ${MEETING}`, 'u');
/** “Yarınki toplantı” o toplantıdır, “yarınki toplantıya hazırlan” değildir: ardındaki ad, cümlenin sonunda ya da süresinin ve yerinin önünde duran bir toplantı olmalı. */
const OWN_MEETING = new RegExp(`^\\s*(?:(?!(?:icin|ile|ve) )\\S+ +){0,4}?${MEETING}(?:s?[iu](?:m[iu]z)?|m[iu]z)?\\s*(?:$|[\\d@\\u0000,;([–—-]|(?:yer|konum)[iu]? ?:|(?:var|olacak)\\s*$)`, 'u');
/** “Cuma toplantısı”, “14:00 toplantısı”: gün ya da saat bir adın parçası. */
const inName = (t: string, x: Hit, hits: readonly Hit[]) => x.type !== 'week' && isNamed(t, x, hits);
const SUNDAY_EVENT = new RegExp(`^ (?:${EVENT})(?:l[ae]r)?(?:s?[iu](?:m[iu]z)?|m[iu]z)?${E}`, 'u');
/** Zaman çıkarılınca tek başına anlamsız kalan söz: “pazar günü de ölçüm yap”, “yarın için rapor hazırla”, “cuma olsun”. */
const HANGING = new RegExp(`^(?: (?:d[ae]|ki|icin|ise|gibi|civari(?:nda)?|olsun|icinde|icerisinde|itibar(?:iyla|iyle|en))${E})+`, 'u'), EARLIEST = /en erken $/;
/** Günün ya da haftanın bölümü: “cuma akşamına kadar”, “gelecek hafta sonu”. Zaman çıkarsa yarım kalır, birlikte başlıkta dururlar. */
const PART_OF = {
  day: new RegExp(`^ (?:(?:(?:sabah|aksam|oglen)[iu]|gecesi)(?:n[ae]|nd[ae]n?)?(?: ${TO})?|boyunca|${MEETING}(?:y?[ae]|s?[iu]n[ae]) ${TO})${E}`, 'u'),
  week: new RegExp(`^ (?:(?:son|bas|ortas)[iu](?:n[ae]|nd[ae]n?)?(?: ${TO})?|ici|boyunca)${E}`, 'u'),
};

const byPlace = (a: Span, b: Span) => a.from - b.from;
/** Aralık en açık yazımdır, sonra “14:00” ile “saat 14” gelir. */
const rank = (c: Clock) => (c.end !== null ? 0 : { sure: 1, dotted: 2, bare: 3, noon: 4 }[c.form]);

/** “14.00” ek alınca, mesai saatine benzeyince ya da toplantının yanında saattir. “3.12’de” sürüm de olabilir. */
function isTime(t: string, c: Clock, dates: readonly Span[], meets: boolean) {
  const nearDay = dates.some((d) => beside(t, d, c)), likely = c.start % 5 === 0 && c.start >= 6 * 60;
  switch (c.form) {
    case 'sure': return true;
    case 'noon': return nearDay && meets;
    // “3-4 arası parça getir” adet de olabilir.
    case 'bare': return besideMeeting(t, c) || (nearDay && (c.end === null || meets));
    case 'dotted': return c.end !== null ? c.office : (likely && (c.cased || besideMeeting(t, c))) || (c.office && (nearDay || meets));
  }
}
/** “Yarınki 14:00 toplantısının notlarını yaz”: yan yana duran gün ve saat birlikte başka bir şeyi anlatır. “Yarınki toplantıya kadar” ise işin son günüdür. */
function aboutOther(t: string, hits: readonly Hit[]): Set<Hit> {
  const out = new Set<Hit>(), bare = blank(t, hits);
  for (const x of hits) {
    if (out.has(x) || !(x.ki || (inName(t, x, hits) && NEXT_MEETING.test(t.slice(x.to))))) continue;
    const chain: Hit[] = [x];
    for (const y of hits) if (!chain.includes(y) && chain.some((c) => c.type !== y.type && beside(t, c, y))) chain.push(y);
    if (!chain.some((c) => isDue(t, c)) && !OWN_MEETING.test(bare.slice(Math.max(...chain.map((c) => c.to))))) for (const c of chain) out.add(c);
  }
  return out;
}
/** İki ayrı gün ya da iki ayrı saat birbirine bağlanmış. “Yarın, salı” aynı gündür, “yarın, 14:00” bir gün ve saatidir. */
const clash = (t: string, a: Hit, b: Hit) => {
  if (!joined(t, a, b)) return false;
  if (a.type === 'clock' && b.type === 'clock') return true;
  if (a.type === 'clock' || b.type === 'clock') return !/^\s*[,–—-]\s*$/.test(t.slice(a.to, b.from));
  return a.type !== b.type || a.day !== b.day;
};
/** Yılsız “24.12” yalnız toplantıda tarihtir, görevde “24.12 mm” ölçü olabilir. Tek haneli “3.8” ancak “3.8’de” diye ya da saatin yanında yazılınca tarihtir. */
const isMeetingDate = (t: string, n: NumberDate, start: Clock | undefined) =>
  !n.slash && n.year === null && (n.full || n.cased || n.named || (!!start && beside(t, n, start) && (n.to <= start.from || !/[\p{L}\p{N}]/u.test(t.slice(n.to)))));

/** `t` fold() sonrası metindir. `meeting` kullanıcı türü elle seçtiyse toplantı olup olmadığıdır. */
export function quickTime(t: string, today: Day, meeting?: boolean): QuickTime {
  const out: QuickTime = { day: null, week: null, due: null, start: null, duration: null, cuts: [] };
  const { days: said, numbers: written } = datesIn(t, today, 'ahead'), numbers = written.filter((n) => !n.away), dates = [...said.filter((d) => !d.away && !d.about), ...numbers];
  const numbered = (n: NumberDate): DayHit[] => { const day = dayOfNumber(n, today, 'ahead'); return day && diffDays(today, day) >= -60 ? [{ type: 'day', from: n.from, to: n.to, day, ki: n.ki, toward: n.toward }] : []; };
  const allDays: DayHit[] = [...said.filter((d) => !d.past && !d.away && !d.about).map((d) => ({ ...d, type: 'day' as const })), ...numbers.filter((n) => n.year !== null || n.named || (n.slash && (!n.ratio || n.cased))).flatMap(numbered)];
  const allClocks: ClockHit[] = clocksIn(t).filter((c) => !c.away && !said.some((d) => d.past && beside(t, d, c)) && isTime(t, c, dates, meeting ?? MEETS.test(t))).map((c) => ({ ...c, type: 'clock' }));
  const weeks: WeekHit[] = weeksIn(t, today).filter((w) => !allDays.some((d) => overlaps(d, w))).map((w) => ({ ...w, type: 'week', ki: false }));

  const all = [...allDays, ...allClocks, ...weeks].sort(byPlace), others = aboutOther(t, all), kept = all.filter((x) => !others.has(x));
  const no = refusedIn(t, kept.filter((x) => x.type !== 'clock'), kept.filter((x) => x.type === 'clock')), refused = kept.filter((x) => no.has(x)), hits = kept.filter((x) => !no.has(x));
  // “Yarın değil raporu gönder”: yerine başka bir zaman yazılmadıysa ne istendiği belli değildir.
  if (refused.some((x) => !hits.some((y) => (y.type === 'clock') === (x.type === 'clock')))) return out;

  // “14:00’e kadar”, “en geç 14:00”, “en geç yarın 14:00”.
  const inside = (x: Hit) => Number(inName(t, x, all)), isLast = (c: ClockHit) => c.until || isDue(t, c) || hits.some((d) => d.type === 'day' && d.to <= c.from && beside(t, d, c) && isDue(t, d));
  const clocks = hits.filter((x) => x.type === 'clock'), start = clocks.filter((c) => !isLast(c)).sort((a, b) => inside(a) - inside(b) || rank(a) - rank(b) || byPlace(a, b))[0], till = clocks.find(isLast);
  const days = hits.filter((x) => x.type === 'day').filter((d) => (!d.part || (!!start && overlaps(d, start))) && (!d.market || isSunday(d)));
  if (!days.length && (meeting ?? !!start)) days.push(...numbers.filter((n) => isMeetingDate(t, n, start)).slice(0, 1).flatMap(numbered));
  const found = [...days, ...clocks, ...hits.filter((x) => x.type === 'week')].sort(byPlace);
  // Birini alıp öbürünü düşürmek yerine cümle olduğu gibi kalır.
  if (found.some((x, i) => i > 0 && clash(t, found[i - 1]!, x))) return out;

  const week = found.find((x): x is WeekHit => x.type === 'week' && x.day !== weekOf(today)), due = days.find((d) => isDue(t, d)), day = days.sort((a, b) => inside(a) - inside(b) || byPlace(a, b)).find((d) => !isDue(t, d) && !(due && inside(d)))
    // “Cuma raporunu yarın gönder”: iş yarınındır. İşin kendi günü yazmıyorsa anlattığı şeyin günü onun da günüdür: “cuma toplantısının notlarını yaz”. “15 Ocak tarihli rapor” yalnız raporun tarihidir.
    ?? (days.length || week ? undefined : all.find((x): x is DayHit => x.type === 'day' && others.has(x) && !x.market && !/ tarihli$/.test(t.slice(x.from, x.to))));
  if (due) out.due = due.day;
  else if (week && isDue(t, week) && !partOf(week)) out.due = addDays(today, 7);
  // “14:00’e kadar” toplantı değil, işin son saatidir. Saat başlıkta kalır, son gün o gündür.
  if (till && !start) out.due ??= day?.day ?? today;
  else if (day) out.day = day.day;
  // “Gelecek hafta sonu 14:00” hangi gün olduğunu söylemez.
  else if (week && !out.due && !(start && partOf(week))) out.week = week.day;
  if (start) [out.start, out.duration] = [start.start, start.end === null ? null : start.end - start.start];

  for (const x of refused) out.cuts.push({ from: x.from, to: x.to + refusalOf(t, x).length, kind: x.type === 'clock' ? 'time' : 'day' });
  for (const x of [due, day, ...days.filter((d) => d !== day && d.day === day?.day && joined(t, day, d)), day ? undefined : week]) if (x) cut(x, 'day');
  if (start) cut(start, 'time');
  return out;

  /** “Pazar araştırması” gün değildir. Tek başına “pazar” ancak saati de yazılmış bir işin yanında gündür: “pazar toplantısı 11:00”. */
  function isSunday(d: DayHit) {
    const after = t.slice(d.to);
    return !!start && ((beside(t, d, start) && (d.to <= start.from || !/^ \p{L}/u.test(after))) || SUNDAY_EVENT.test(after));
  }
  /** Ardındaki bölüm sözü. “Cuma akşamı 7’de” saate aittir, bölüm sayılmaz. */
  function partOf(x: DayHit | WeekHit): string {
    const part = PART_OF[x.type].exec(t.slice(x.to))?.[0] ?? '';
    return start && overlaps(start, { from: x.to, to: x.to + part.length }) ? '' : part;
  }
  /** Zamanı, önündeki “son gün” ve ardındaki bağlı sözle birlikte çıkarır. “Her cuma”, “cuma akşamı” ve “cuma toplantısı” başlıkta da kalır. */
  function cut(x: DayHit | ClockHit | WeekHit, kind: Cut['kind']) {
    let { from, to } = x;
    const part = x.type === 'clock' ? '' : partOf(x);
    if (part || (x.type === 'day' && x.every) || others.has(x) || inName(t, x, all)) return void out.cuts.push({ from, to: to + part.length, kind, stays: true });
    if (kind === 'day') {
      if (start && overlaps(x, start)) to = from + t.slice(from, start.from).trimEnd().length;
      if (isDue(t, x)) from -= DUE_WORD.exec(t.slice(0, from))?.[0].length ?? 0;
      from -= EARLIEST.exec(t.slice(0, from))?.[0].length ?? 0;
      to += new RegExp(`^ ${TO}`, 'u').exec(t.slice(to))?.[0].length ?? 0;
    }
    to += HANGING.exec(t.slice(to))?.[0].length ?? 0;
    out.cuts.push({ from: labelAt(t, from), to, kind });
  }
}
