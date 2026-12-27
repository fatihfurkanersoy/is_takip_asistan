// Mesajda geçen günler ve saatler. “Yarın” ve “cuma”, mesajın gönderildiği güne göre çözülür. Saat gibi görünen ölçü, sürüm ve numara alınmaz.
import { addDays, diffDays, isDay, makeDay, weekday, weekOf, yearOf, type Day } from '../dates.ts';
import { fold } from '../text.ts';

export interface Said {
  /** Yalnız saat yazıyorsa boştur, günü konuşmanın önceki mesajından gelir. */
  day: Day | null; start: number | null; end: number | null;
  /** “… kadar”, “son gün …”. */
  until: boolean;
  from: number; to: number;
}
const START = '(?<![\\p{L}\\p{N}.,:/#_-])', END = '(?![\\p{L}\\p{N}])', AP = "['’`´]?";
const NAMES = ['pazartesi', 'sali', 'carsamba', 'persembe', 'cuma', 'cumartesi', 'pazar'];
const MONTHS = ['oca[kg]', 'subat', 'mart', 'nisan', 'mayis', 'haziran', 'temmuz', 'agustos', 'eylul', 'ekim', 'kasim', 'arali[kg]'];
const SHORT = ['oca', 'sub', 'mar', 'nis', 'may', 'haz', 'tem', 'agu', 'eyl', 'eki', 'kas', 'ara'];
const TAIL = `(?:${AP}(?:[yn]?[aeiu]|[dt][ae]n?|n?[iu]n|l[iu]k|ki))?`;
const DAY = new RegExp(`${START}(?:${[
  '(?<rel>bugun(?:ku)?|bu (?:sabah|aksam|gece|ogleden sonra)|yarin(?:ki)?|obur ?gun|dun(?:ku)?)',
  `(?:(?<turn>haftaya|(?:gelecek|onumuzdeki) hafta|gelecek|onumuzdeki|gecen(?: hafta)?|bu) )?(?<name>pazartesi|sali|carsamba|persembe|cumartesi|cuma|pazar)(?: gunu)?`,
  `(?<date>\\d{1,2}) (?<month>${MONTHS.join('|')}|${SHORT.join('|')})(?: (?<year>\\d{4}))?`,
  '(?<d>\\d{1,2})[./](?<m>\\d{1,2})[./](?<y>\\d{4})',
].join('|')})${TAIL}${END}`, 'gu');
/** Ardından ölçü birimi ya da yüzde gelen sayı saat ve tarih değildir: “12.50 V”, “12.50 voltluk”. */
export const UNIT = '(?! ?(?:%|°|mv|v|ma|a|mm|cm|m|km|nm|kg|gr?|sn|ms|hz|khz|mhz|ghz|gb|mb|kb|w|kw|(?:derece|bar|volt|amper|watt|metre|saniye|inc)(?:l[iu]k)?)(?![\\p{L}]))';
export const RELEASE = '(?:surum|versiyon)';
const RELEASED = new RegExp(`^ ?${RELEASE}(\\p{L}*)`, 'u'), RELEASING = new RegExp(`${RELEASE}(?: \\d{1,2}\\.\\d\\d${TAIL}|[iu] \\d{1,2}\\.\\d\\d)$`, 'u'), WORKTIME = /^(?:0?[7-9]|1\d)\.(?:00|15|30|45)/;
/** “2.10 sürümünü” ve “sürüm 2.10” saat değildir. İş saatine benzeyen sayı yalın “sürüm” sözünün yanında da saattir: “14.00 sürüm toplantısı”. */
function isRelease(t: string, from: number, to: number) {
  const said = t.slice(from, to), next = /^\d{1,2}\.\d\d$/.test(said) ? RELEASED.exec(t.slice(to)) : null;
  return !!next?.[1] || (!WORKTIME.test(said) && (!!next || RELEASING.test(t.slice(0, to))));
}
const HOUR = '([01]?\\d|2[0-3])[.:]([0-5]\\d)';
const TIME = new RegExp(`${START}(?:saat )?(?:${HOUR}(?: ?[-–—] ?${HOUR})?|(?<noon>ogle(?:n|ne|ye|den once)?)|(?<spoken>(?<=saat )(?:[01]?\\d|2[0-3])))(?![.:]?\\d)${TAIL}${END}${UNIT}`, 'gu');
const BETWEEN = /^[\s,]*(?:gunu|saat|sabahi?|aksami?|ogleden sonra|icin)?[\s,]*$/;
const TILL = new RegExp(`^ ?(?:mesai (?:bitimine|sonuna) |gun sonuna |aksama )?kadar${END}|^ ?(?:\\p{L}+ )?yetis`, 'u');
const DUE = /(?:son (?:gun|tarih|teslim)|teslim(?: tarihi| gunu)?|termin|deadline)\p{L}* ?:? ?$/u;

function dayOf(g: Record<string, string | undefined>, said: Day): Day | null {
  if (g.rel) return addDays(said, /^dun/.test(g.rel) ? -1 : /^(?:bugun|bu )/.test(g.rel) ? 0 : /^yarin/.test(g.rel) ? 1 : 2);
  if (g.name) {
    const i = NAMES.indexOf(g.name), ahead = addDays(said, (i - weekday(said) + 7) % 7), turn = g.turn ?? '';
    if (turn.startsWith('gecen')) return turn === 'gecen' ? addDays(ahead, -7) : addDays(weekOf(said), i - 7);
    return turn.includes('hafta') ? addDays(weekOf(said), 7 + i) : ahead;
  }
  const month = g.month ? Math.max(MONTHS.findIndex((x) => new RegExp(`^${x}$`).test(g.month!)), SHORT.indexOf(g.month)) + 1 : Number(g.m);
  const date = Number(g.date ?? g.d), year = Number(g.year ?? g.y ?? yearOf(said));
  let day = makeDay(year, month, date);
  if (!isDay(day)) return null;
  // Yıl yazılmadıysa aralıkta söylenen “6 Ocak” gelecek yılındır, ocakta söylenen “28 Aralık” geçen yılın.
  if (!g.year && !g.y) {
    const gap = diffDays(said, day);
    if (gap < -180) day = makeDay(year + 1, month, date);
    else if (gap > 180) day = makeDay(year - 1, month, date);
  }
  return isDay(day) ? day : null;
}
/** Kod parçaları ve bağlantılar saat taşımaz. Uzunluk korunur. */
const masked = (text: string) => fold(text).replace(/```[\s\S]*?(?:```|$)|`[^`\n]*`|https?:\/\/\S+/g, (x) => '\u0000'.repeat(x.length)).replace(/\s/g, ' ');

/** `said` mesajın gönderildiği gün. Metindeki sırayla döner. */
export function whens(text: string, said: Day): Said[] {
  const t = masked(text), out: Said[] = [];
  for (const m of t.matchAll(DAY)) {
    const day = dayOf(m.groups!, said);
    if (day) out.push({ day, start: null, end: null, until: false, from: m.index, to: m.index + m[0].length });
  }
  for (const m of t.matchAll(TIME)) {
    const from = m.index, to = from + m[0].length, noon = m.groups!.noon !== undefined;
    if (isRelease(t, from, to)) continue;
    const start = noon ? 720 : m.groups!.spoken ? Number(m.groups!.spoken) * 60 : Number(m[1]) * 60 + Number(m[2]);
    let end = m[3] === undefined ? null : Number(m[3]) * 60 + Number(m[4]);
    if (end !== null && end <= start) end = null;
    const near = out.find((x) => x.start === null && x.day && ((x.to <= from && BETWEEN.test(t.slice(x.to, from))) || (to <= x.from && /^\s*$/.test(t.slice(to, x.from)))));
    if (near) Object.assign(near, { start, end, from: Math.min(near.from, from), to: Math.max(near.to, to) });
    // Günü yanında yazmayan “öğlen” tek başına bir saat söylemez.
    else if (!noon) out.push({ day: null, start, end, until: false, from, to });
  }
  for (const x of out) x.until = TILL.test(t.slice(x.to)) || DUE.test(t.slice(0, x.from));
  return out.sort((a, b) => a.from - b.from);
}
