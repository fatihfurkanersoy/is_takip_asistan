// Mesajda geçen günler ve saatler. “Yarın” ve “cuma”, mesajın gönderildiği güne göre çözülür. Kurallar `spoken.ts` içindedir, burada konuşma diline göre seçilir.
import type { Day } from '../dates.ts';
import { beside, besideMeeting, clocksIn, datesIn, dayOfNumber, isDue, isNamed, joined, labelAt, MEETING, refusalOf, refusedIn, type Clock, type NumberDate } from '../spoken.ts';
import { fold } from '../text.ts';
import { blank, capsIn, clauseSpans, overlaps, type Span } from '../turkish.ts';

export interface Said {
  /** Yalnız saat yazıyorsa boştur, günü konuşmanın önceki mesajından gelir. */
  day: Day | null; start: number | null; end: number | null;
  /** “… kadar”, “son gün …”. */
  until: boolean;
  /** “14.00 ya da 15.00”, “yarın ve cuma”: tek bir zaman söylenmemiş. */
  option: boolean;
  from: number; to: number;
}
/** Kod parçaları ve bağlantılar saat taşımaz. Uzunluk korunur. */
const masked = (text: string) => blank(fold(text).replace(/```[\s\S]*?(?:```|$)|`[^`\n]*`|https?:\/\/\S+/g, (x) => '\u0000'.repeat(x.length)).replace(/[^\S\n]/g, ' '), capsIn(text), '\u0001');
/** “16.20” saat gibi yazılmıştır, “12.47” ölçülen bir değer de olabilir. */
const isTidy = (c: Clock) => c.start % 5 === 0 && c.start >= 6 * 60;

/** “24.12” tarihtir. “15.10” saat, “3.8” sürüm de olabilir: onlarda ek ya da ardından gelen saat aranır. */
function isDate(t: string, n: NumberDate, clocks: readonly Clock[]) {
  if (n.year !== null || n.named || clocks.some((c) => /^ $/.test(t.slice(n.to, c.from)))) return true;
  return n.ratio ? n.cased : (n.full || n.cased) && (n.slash || !clocks.some((c) => overlaps(c, n) && c.start % 5 === 0 && (!n.full || isTidy(c))));
}
/** Saat olduğu yazımından ya da yanındaki günden belli olanlar. Hiçbiri yoksa “16.20 olsun” gibi yalın yazılanlar da sayılır. */
function timesOf(t: string, clocks: readonly Clock[], days: readonly Span[]): Clock[] {
  const near = (c: Clock) => days.some((d) => beside(t, d, c));
  const clear = clocks.filter((c) => c.form === 'sure' || (c.form === 'noon' ? near(c) : near(c) || besideMeeting(t, c) || (c.form === 'dotted' && (c.office || (c.cased && c.end === null)))));
  return clear.length ? clear : clocks.filter((c) => c.form === 'dotted' && c.end === null && isTidy(c));
}
const inside = (x: Span, y: Span) => x.from >= y.from && x.to <= y.to;

/** Mesajdaki günler ve saatler, reddedilenler ayrılmış olarak. */
function heardIn(text: string, said: Day) {
  const t = masked(text), heard = clocksIn(t).filter((c) => !c.away), { days: words, numbers: written } = datesIn(t, said, 'near', true), numbers = written.filter((n) => !n.away && isDate(t, n, heard));
  const spoken: (Span & { day: Day })[] = [...words.filter((d) => !d.away), ...numbers.flatMap((n) => { const day = dayOfNumber(n, said, 'near'); return day ? [{ from: n.from, to: n.to, day }] : []; })].sort((a, b) => a.from - b.from);
  const no = refusedIn(t, spoken, heard), days = spoken.filter((d) => !no.has(d));
  return { t, no, days, clocks: timesOf(t, heard.filter((c) => !no.has(c) && !numbers.some((n) => !no.has(n) && overlaps(n, c))), days) };
}
/** Toplantının başlığında durmayacak sözler: söylenen gün ve saatler, reddedilenler (“yarın değil”, “cumaya kalmasın”). Bir adın parçası olan durur: “cuma toplantısı”. */
export function timeWords(text: string, said: Day): Span[] {
  const { t, no, days, clocks } = heardIn(text, said), times = [...days, ...clocks];
  return [...times.filter((x) => !isNamed(t, x, times)).map((x) => ({ from: labelAt(t, x.from), to: x.to })), ...[...no].map((x) => ({ from: x.from, to: x.to + refusalOf(t, x).length }))];
}
/** `said` mesajın gönderildiği gün. Metindeki sırayla döner. */
export function whens(text: string, said: Day): Said[] {
  const { t, clocks, days } = heardIn(text, said);
  const out: Said[] = days.map(({ day, from, to }) => ({ day, start: null, end: null, until: false, option: false, from, to }));
  for (const c of clocks) {
    const near = out.find((x) => x.start === null && (overlaps(x, c) || x.to <= c.from) && beside(t, x, c)) ?? out.find((x) => x.start === null && x.from >= c.to && /^\s*$/.test(t.slice(c.to, x.from)));
    if (near) Object.assign(near, { start: c.start, end: c.end, until: c.until, from: Math.min(near.from, c.from), to: Math.max(near.to, c.to) });
    else out.push({ day: null, start: c.start, end: c.end, until: c.until, option: false, from: c.from, to: c.to });
  }
  out.sort((a, b) => a.from - b.from);
  for (const x of out) x.until ||= isDue(t, x);
  for (const [i, b] of out.entries()) {
    const a = out[i - 1];
    if (!a || !joined(t, a, b)) continue;
    b.day ??= a.day;
    if (a.day !== b.day || (a.start !== null && b.start !== null && a.start !== b.start)) a.option = b.option = true;
  }
  // “Yarın toplantı 14.00’te” ve “Yarın toplantı var, saat 14.00”: gün ile saat ayrı yazılmış. “Yarınki 14.00 toplantısı 15.00’e alındı”: yeni saat de o günündür.
  const clauses = clauseSpans(t);
  for (const x of out) {
    if (x.day) continue;
    const i = clauses.findIndex((c) => inside(x, c)), at = clauses[i], before = clauses[i - 1];
    const dayIn = (c: Span, timed = false) => { const all = new Set(out.filter((d) => d.day && (d.start !== null) === timed && d.day >= said && inside(d, c)).map((d) => d.day!)); return all.size === 1 ? [...all][0]! : null; };
    x.day = (at && (dayIn(at) || dayIn(at, true))) || (at && before && !x.until && !t.slice(at.from, x.from).trim() && new RegExp(MEETING).test(t.slice(before.from, before.to)) ? dayIn(before) : null);
  }
  return out;
}
