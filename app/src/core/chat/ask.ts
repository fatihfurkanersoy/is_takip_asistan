// “AI ile bul”: kullanıcının cümlesinden görünür koşullar. Kişi, tarih ve dosya türü kurallarla okunur; model yalnız ad ve sözcük ayırmaya yardım eder.
// Rocket.Chat geçmişine gitme izni yalnız kullanıcının o anda yazdığı sözden çıkar. Modelin yanıtı, mesajların içeriği ya da boş sonuç bu izni veremez.
import { addDays, daysInMonth, fmtRange, instant, makeDay, monthDays, monthOf, MONTHS, weekday, weekOf, yearOf, type Day } from '../dates.ts';
import { dayOfNumber, DAY_STEMS, MARKET, numberDates, WEEKDAY } from '../spoken.ts';
import { clean, escapeRegExp, fold } from '../text.ts';
import { blank, capsIn, E, OR, quotesIn, W, type Span } from '../turkish.ts';
import type { Find } from './ai.ts';
import { plain } from './heads.ts';
import { isCommon, termsIn } from './terms.ts';
import { noQuery, type ChatQuery, type Person, type Room } from './types.ts';
import { HOLE, QUOTE, wishOf } from './wish.ts';

export { stemOf } from './terms.ts';

export interface AskWorld { today: Day; me: string; people: readonly Person[]; rooms: readonly (Room & { alias?: string })[] }
export interface Asked {
  query: ChatQuery;
  /** Soru yalnız yerelde çözülecek ya da açıkça yazılan koşullar aynen korunacak. */
  rulesOnly?: boolean;
  /** Aynı ada uyan kişiler. Birden çoksa kullanıcı seçer. */
  choices: string[];
  /** Eski mesajlara sunucuda bakılabilir: kullanıcı bunu ya da bir dönemin mesajını bulmasını istedi. */
  past: boolean;
  /** Bakılması sözle istendi: “eski mesajları da tara”. Yalnız dönem yazıldıysa ancak arşivde eksik bölüm varsa taranır. */
  told: boolean;
  /** Daha önce bakılmış olsa da sunucudaki son hâli sorulsun. */
  again: boolean;
  /** “En güncel”, “son hâli”: sürümler karşılaştırılır. */
  latest: boolean;
  /** Kullanıcının yazdığı dönem, kendi sözüyle: “Geçen hafta”. Yazmadıysa boştur. */
  period: string | null;
}
type Range = { since: Day; until: Day | null; period: string; from: number; to: number };

const NUMBERS: Record<string, number> = { bir: 1, iki: 2, uc: 3, dort: 4, bes: 5, alti: 6, yedi: 7, sekiz: 8, dokuz: 9, on: 10, yarim: 0.5 };
const N = `(\\d{1,3}|${Object.keys(NUMBERS).join('|')})`, MONTH = MONTHS.map(fold).join('|');
const number = (x: string) => NUMBERS[x] ?? Number(x);
export function monthsBack(day: Day, n: number): Day {
  const at = yearOf(day) * 12 + monthOf(day) - 1 - n, y = Math.floor(at / 12), m = (at % 12) + 1;
  return makeDay(y, m, Math.min(Number(day.slice(8)), daysInMonth(y, m)));
}
/** Geçmişe bakan tarih sözü. “Cuma” burada geçen cumadır. */
export function periodIn(text: string, today: Day): Range | null {
  const t = fold(text), on = (pattern: string, make: (m: RegExpExecArray) => [Day, Day | null] | null): Range | null => {
    for (const m of t.matchAll(new RegExp(`${W}(?:${pattern})`, 'gu'))) {
      const days = make(m);
      if (days) return found(days, m.index, m.index + m[0].length);
    }
    return null;
  };
  const found = (days: [Day, Day | null], from: number, to: number): Range => ({ since: days[0], until: days[1], period: clean(text.slice(from, to).replace(/['’]\p{L}*$/u, '')), from, to });
  /** Tek haneli “3.8” çoğu kez sürümdür. Ancak “3.8’de”, “3.8 tarihli” ya da “3/8” diye yazılınca tarihtir. */
  const inNumbers = (): Range | null => {
    for (const n of numberDates(t, today)) {
      const day = (n.full || n.cased || n.named || (n.slash && !(n.date === 24 && n.month === 7))) && dayOfNumber(n, today, 'back');
      if (day) return found(one(day), n.from, n.to);
    }
    return null;
  };
  const monday = weekOf(today), one = (d: Day): [Day, Day] => [d, d], year = yearOf(today), past = (m: number, d: number) => { const y = makeDay(year, m, d); return y > today ? makeDay(year - 1, m, d) : y; };
  return on(`son ${N} (gun|hafta|ay(?!ar|na|ri|ak)|yil)\\p{L}*`, (m) => { const n = Math.ceil(number(m[1]!)); return [m[2] === 'gun' ? addDays(today, 1 - n) : m[2] === 'hafta' ? addDays(today, -7 * n) : monthsBack(today, m[2] === 'ay' ? n : 12 * n), today]; })
    ?? on(`(?:yaklasik )?${N} (gun|hafta|ay|yil) (?:once|evvel)\\p{L}*`, (m) => {
      const n = number(m[1]!), unit = m[2]!, at = unit === 'gun' ? addDays(today, -Math.round(n)) : unit === 'hafta' ? addDays(today, -Math.round(7 * n)) : n < 1 ? addDays(today, unit === 'ay' ? -15 : -182) : monthsBack(today, unit === 'ay' ? n : 12 * n);
      // “Üç ay önce” tam o günü anlatmaz, iki yanındaki yarımşar aya bakılır.
      const around = unit === 'gun' ? 0 : unit === 'hafta' ? 3 : unit === 'ay' ? 15 : 45;
      return [addDays(at, -around), addDays(at, around)];
    })
    ?? on(`gecen hafta (${WEEKDAY})(?: gun(?:u|ku))?${E}`, (m) => one(addDays(monday, DAY_STEMS.indexOf(m[1]!) - 7)))
    ?? on(`(?:gecen|onceki) hafta\\p{L}*`, () => [addDays(monday, -7), addDays(monday, -1)])
    ?? on(`bu hafta\\p{L}*`, () => [monday, today])
    ?? on(`(?:gecen|onceki) ay${E}|(?:gecen|onceki) ay(?:in|ki|da|dan)${E}`, () => monthDays(today, -1))
    ?? on(`bu ay${E}|bu ay(?:in|ki)${E}`, () => [monthDays(today)[0], today])
    ?? on(`(?:gecen|onceki) (?:yil|sene)\\p{L}*`, () => [makeDay(year - 1, 1, 1), makeDay(year - 1, 12, 31)])
    ?? on(`(\\d{1,2}) ?(?:-|–|ile) ?(\\d{1,2}) (${MONTH})(?: (20\\d\\d))?(?:['’]?\\p{L}{1,4})?${E}`, (m) => { const k = MONTHS.map(fold).indexOf(m[3]!) + 1, a = Number(m[1]), b = Number(m[2]); if (a < 1 || b > 31 || a > b) return null; const s = m[4] ? makeDay(Number(m[4]), k, a) : past(k, a); return [s, makeDay(yearOf(s), k, Math.min(b, daysInMonth(yearOf(s), k)))]; })
    ?? on(`(\\d{1,2}) (${MONTH})(?: (20\\d\\d))?(?:['’]?\\p{L}{1,4})?${E}`, (m) => { const k = MONTHS.map(fold).indexOf(m[2]!) + 1, d = Number(m[1]); if (d < 1 || d > 31) return null; return one(m[3] ? makeDay(Number(m[3]), k, Math.min(d, daysInMonth(Number(m[3]), k))) : past(k, d)); })
    ?? inNumbers()
    ?? on(`(?:gecen )?(${MONTH})(?: (20\\d\\d))?(?: ay\\p{L}*|(?:['’]?(?:da|de|ta|te|dan|den|tan|ten|in|un|daki|deki|taki|teki)))${E}`, (m) => { const k = MONTHS.map(fold).indexOf(m[1]!) + 1, s = m[2] ? makeDay(Number(m[2]), k, 1) : past(k, 1); return [s, makeDay(yearOf(s), k, daysInMonth(yearOf(s), k))]; })
    // “Her cuma” ve “cuma günleri” tek bir günü, “pazar araştırması” hiçbir günü anlatmaz.
    ?? on(`(?<!her )(?:gecen )?(${WEEKDAY})(?: gun(?!ler)\\p{L}*)?${E}(?! gunler)`, (m) => { const back = (weekday(today) - DAY_STEMS.indexOf(m[1]!) + 7) % 7; return m[0] === 'pazar' && MARKET.test(t.slice(m.index + 5)) ? null : one(addDays(today, -(back || (m[0].startsWith('gecen') ? 7 : 0)))); })
    ?? on(`bugun\\p{L}*`, () => one(today)) ?? on(`evvelsi gun\\p{L}*`, () => one(addDays(today, -2))) ?? on(`dun(?:ku|den)?${E}`, () => one(addDays(today, -1)));
}

const MINE = new RegExp(`${W}(?:benim|kendi|ben)${E}(?=.*(?:gonderdigim|yazdigim|paylastigim|attigim))|${W}(?:gonderdigim|yazdigim|paylastigim|attigim)${E}`, 'u');
/** “Beni etiketlemeyen” etiket koşulu değildir. */
const TAGGED = new RegExp(`${W}(?:beni etiketle(?!m[ae])|bana (?:yaz(?:an|d[iu]|mis|il(?:an|mis))|etiket)|@ben${E})`, 'u');
/** Birlikte anlam taşıyan sözler. Tek başına “ekran”, “kontrol”, “arama” ve “özel” aranabilir. */
const PHRASES = new RegExp(`${W}(?:ekran goruntu\\p{L}*|kontrol (?:et|ed)\\p{L}*|(?:t?ara|arastir)ma(?:[sy][iu])? yap\\p{L}*|(?:t?ara|bak|sor)may[iu] (?:da |de )?unutma\\p{L}*|ne zaman${E}|ozel(?= (?:mesaj|konus|yazis|sohbet))|cek(?:ilen|ilmis|tig\\p{L}*)(?= (?:fotograf|resi?m|gorsel|goruntu|video)))`, 'gu');

const named = (name: string) => `${escapeRegExp(fold(name))}(?:['’]\\p{L}{1,6}|(?:n?[iu]n|n?d[ae]n?|t[ae]n?|y?[ae]|y?[iu]|y?l[ae]))?${E}`;
/** Adı ya da kullanıcı adı geçen kişiler. Tam ad geçiyorsa yalnız o. `raw` verilirse cümle küçük harfle sürerken büyük yazılan “CAN kaydı” Can’ın adı sayılmaz. */
export function peopleIn(t: string, people: readonly Person[], raw = ''): { ids: string[]; found: RegExpExecArray } | null {
  const code = (m: RegExpExecArray) => { const said = raw.slice(m.index, m.index + m[0].length).replace(/['’].*$/, ''); return said.length > 1 && /\p{Ll}/u.test(raw) && !/\p{Ll}/u.test(said) && /\p{Lu}/u.test(said); };
  for (const names of [(p: Person) => [p.name], (p: Person) => [p.username, `@${p.username}`], (p: Person) => (p.name.includes(' ') ? [p.name.split(' ')[0]!] : [])]) {
    const hits = people.flatMap((p) => names(p).filter((n) => n.length > 1).map((n) => ({ p, m: new RegExp(`(?<![\\p{L}\\p{N}])${named(n)}`, 'u').exec(t) })).filter((x) => x.m && !code(x.m)));
    if (hits.length) { const first = hits.sort((a, b) => a.m!.index - b.m!.index)[0]!.m!; return { ids: [...new Set(hits.filter((h) => h.m!.index === first.index).map((h) => h.p.id))], found: first }; }
  }
  return null;
}
const PLACE = '(?:kanal|grub|grup|oda)\\p{L}*';
function roomIn(t: string, rooms: AskWorld['rooms']): Named | null {
  for (const r of rooms) {
    if (r.kind === 'dm') continue;
    for (const name of [r.name, r.alias ?? ''].map(plain).filter((n) => n.length > 2)) {
      // Tek sözcüklük kanal adı ürün adı da olabilir. Ancak kanal olduğu yazıyorsa koşul olur.
      const body = name.split(' ').map(escapeRegExp).join('[ _.-]'), m = new RegExp(name.includes(' ') ? `${W}#?${body}(?:['’]?\\p{L}{1,6})?(?: ${PLACE})?${E}` : `#${body}(?![\\p{L}\\p{N}-])(?:['’]\\p{L}{1,6})?(?: ${PLACE})?|${W}${body} ${PLACE}`, 'u').exec(t);
      if (m) return { ids: [r.id], from: m.index, to: m.index + m[0].length, sure: new RegExp(`^#| ${PLACE}|[dt][ae](?:n|ki\\p{L}*)?$`, 'u').test(m[0]) };
    }
  }
  return null;
}
interface Named extends Span {
  ids: string[];
  /** Kanal olduğu yazımından belli: “#motor”, “motor kanalı”, “araç testlerinde”. */
  sure?: boolean;
}
interface Group extends Span { list: Named[]; out: boolean }
/** İki adı birbirine bağlayan söz: “Ece ve Mert”, “ne Ece ne Mert”, “Ece mi yoksa Mert mi”. */
const LINK = new RegExp(`^\\s*(?:,|(?:, ?)?(?:ve|ile|hem(?: de)?|ne(?: de)?|${OR})|m[iu],?(?: yoksa)?)\\s*$`, 'u');
/** Bir kanalın adı aranan söz de olabilir: “fren veya batarya testi” deyince “batarya-testi” kanalı istenmemiştir. */
const JOINED = [new RegExp(`${W}(?:ve|ile|hem(?: de)?|ne(?: de)?|m[iu](?:,? yoksa)?|${OR}) $`, 'u'), new RegExp(`^,? (?:ve|hem|ne|m[iu]|${OR})${E}`, 'u')] as const;
const isPlace = (t: string, g: Group) => g.list.some((x) => x.sure) || !(JOINED[0].test(t.slice(0, g.from)) || JOINED[1].test(t.slice(g.to)));
/** Adı koşuldan çıkaran söz: “Ece hariç”, “#motor dışında”, “Ece değil Mert”. */
const LEFT_OUT = new RegExp(`^ (?:haric(?: tut\\p{L}*)?|haricinde(?:ki\\p{L}*)?|disinda(?:ki\\p{L}*)?|degil(?! ?m[iu])|olmasin|olmayan\\p{L}*)${E}`, 'u');
/** Cümledeki adlar. Bağlaçla anılanlar bir aradadır, hepsi aynı koşula girer. */
function groupsIn(t: string, find: (t: string) => Named | null): Group[] {
  const all: Named[] = [], out: Group[] = [];
  for (let rest = t, x = find(t); x && all.length < 8; rest = blank(rest, [x], HOLE), x = find(rest)) all.push(x);
  for (const x of all.sort((a, b) => a.from - b.from)) {
    const last = out.at(-1);
    if (last && LINK.test(t.slice(last.to, x.from))) { last.list.push(x); last.to = x.to; }
    else out.push({ list: [x], from: x.from, to: x.to, out: false });
  }
  for (const g of out) {
    const cut = LEFT_OUT.exec(t.slice(g.to)), none = g.list.length > 1 && /(?<!\p{L})ne $/u.test(t.slice(0, g.from));
    g.out = !!cut || none;
    g.to += cut?.[0].length ?? 0;
    if (none) g.from -= 3;
  }
  return out;
}
/** “Pdf hariç”, “pdf dosyaları olmasın”. */
const NOT_KIND = new RegExp(`^(?: (?:rapor|dosya|belge|kay[iu]?[dt])\\p{L}*)?${LEFT_OUT.source.slice(1)}`, 'u');
/** “Eki olmayan mesajlar”. “Batarya raporu olmayan” ise bir sözü dışlar, dosyayı değil. */
const NO_FILE = new RegExp(`${W}(?:ek(?:i|ler\\p{L}*)|dosyasi) (?:olmayan\\p{L}*|olmasin)${E}`, 'u');
/** Dosya türü. Tek tür seçilebildiği için “pdf veya excel” ve “pdf olmayan dosyalar” bütün ekleri gösterir. */
const KINDS: [file: string, said: string][] = [['pdf', 'pdf'], ['xlsx', 'excel'], ['image', '(?:fotograf|resim|resm|gorsel|ekran goruntu)']], ANY_FILE = /(?<!\p{L})(?:rapor|dosya|belge|dokuman|ek(?:i|ini|teki)(?!\p{L}))/u;
function filesIn(t: string): { file: string | null; cuts: Span[] } {
  const none = NO_FILE.exec(t), cuts: Span[] = none ? [{ from: none.index, to: none.index + none[0].length }] : [], said = new Set<string>();
  let others = false;
  const note = (file: string, m: RegExpExecArray, hide: boolean) => {
    const to = m.index + m[0].length, out = NOT_KIND.exec(t.slice(to));
    if (out || hide) cuts.push({ from: m.index, to: to + (out?.[0].length ?? 0) });
    if (out) others = true;
    else said.add(file);
  };
  for (const m of t.matchAll(/(?<![\p{L}\p{N}])\.([a-z0-9]{2,5})(?![\p{L}\p{N}])/gu)) note(m[1]!, m, true);
  for (const [file, name] of KINDS) for (const m of t.matchAll(new RegExp(`(?<!\\p{L})${name}\\p{L}*`, 'gu'))) note(file, m, false);
  return { file: said.size === 1 ? [...said][0]! : said.size || others || ANY_FILE.test(blank(t, cuts)) ? 'any' : null, cuts };
}
export function readAsk(text: string, w: AskWorld, before: Asked | null): Asked {
  const raw = clean(text, 500), quotes = quotesIn(raw);
  // Tırnak içi yalnız aranır: ne istek, ne tarih, ne de kişi koşulu olur. Yerler kaymaz, koşula dönüşen sözler örtülür.
  let t = blank(blank(fold(raw), capsIn(raw), '\u0003'), quotes, QUOTE);
  const hide = (...spans: Span[]) => { t = blank(t, spans, HOLE); };
  const period = periodIn(blank(raw, quotes), w.today);
  if (period) hide(period);
  const idsOf = (g: Group | undefined) => [...new Set(g?.list.flatMap((x) => x.ids) ?? [])];
  const wish = wishOf(t), local = wish.stay.length > 0;
  // Yalnız “sunucuya bağlanma” yazıldıysa istek değil, aranan sözdür.
  if (before || /[^\s\p{P}]/u.test(blank(t, wish.stay))) hide(...wish.stay);
  const rooms = groupsIn(t, (x) => roomIn(x, w.rooms)).filter((g) => isPlace(t, g)), notRooms = rooms.filter((g) => g.out).flatMap(idsOf), room = rooms.find((g) => !g.out && !idsOf(g).some((id) => notRooms.includes(id)));
  hide(...rooms.filter((g) => g.out || g === room));
  const people = groupsIn(t, (x) => { const p = peopleIn(x, w.people.filter((p) => p.id !== w.me), raw); return p && { ids: p.ids, from: p.found.index, to: p.found.index + p.found[0].length }; }), who = people.find((g) => !g.out);
  const mine = MINE.test(t), tagged = TAGGED.test(t);
  // “Ece ile konuştuğumuz” özel konuşmanın iki yönüdür, “Ece’nin gönderdiği” yalnız yazdıklarıdır.
  const both = !!who && (/(?:l[ae]| ile)$/u.test(t.slice(who.from, who.to)) || /^ ile(?!\p{L})/u.test(t.slice(who.to)));
  hide(...people.filter((g) => g.out || g === who));
  const { file, cuts } = filesIn(t);
  hide(...cuts);
  for (const m of [...t.matchAll(PHRASES)]) t = blank(t, [{ from: m.index, to: m.index + m[0].length }]);
  // Sözcükler kullanıcının yazdığı gibi durur: sunucuya “fren” diye, “olcum” değil “ölçüm” diye gider.
  const { all, any, not } = termsIn(t, raw), notFrom = people.filter((g) => g.out).flatMap(idsOf);
  const structured = [any, not, notFrom, notRooms].some((x) => x.length);
  const rulesOnly = local || !!quotes.length || structured || (all.length > 1 && /(?<!\p{L})(?:ve|ile|hem|da|de)(?!\p{L})/u.test(t));
  const own = who || room || mine || tagged || all.length || structured, told = wish.past || wish.again;
  // Yalnız kapsamı genişleten söz: önceki sorunun kişisi, sözcükleri ve dosyası durur.
  if (!own && before && (told || period || local)) {
    return { ...before, rulesOnly: true, past: told, told, again: wish.again, latest: wish.latest || before.latest, period: period?.period ?? (wish.past ? null : before.period), query: { ...before.query, ...(period ? { since: period.since, until: period.until } : wish.past ? { since: null, until: null } : {}) } };
  }
  const query: ChatQuery = {
    ...noQuery, text: all.join(' '), any, not, notFrom, notRooms, quick: tagged ? 'me' : null, from: mine ? [w.me] : who && !both ? idsOf(who) : [], with: who && both ? idsOf(who) : [], rooms: idsOf(room), file, since: period?.since ?? null, until: period?.until ?? null,
  };
  return { query, rulesOnly, choices: who?.list.length === 1 && idsOf(who).length > 1 ? idsOf(who) : [], past: told || (!!period && wish.finds), told, again: wish.again, latest: wish.latest, period: period?.period ?? null };
}
/** Modelin ayırdıkları yalnız kuralların boş bıraktığı yere girer. Kullanıcının cümlesinde geçmeyen ad ve sözcük kullanılmaz; tarih ve geçmiş izni modelden hiç alınmaz. */
export function mergeAsk(a: Asked, f: Find | null, text: string, w: AskWorld): Asked {
  if (!f || a.rulesOnly) return a;
  const t = fold(text), said = (x: string | null) => (x && t.includes(fold(x).slice(0, Math.max(3, fold(x).length - 2))) ? x : null), q = { ...a.query };
  let { choices } = a;
  if (!q.from.length && !q.with.length) {
    const from = said(f.from), both = said(f.with), ids = (x: string | null) => (x ? (peopleIn(fold(x), w.people)?.ids ?? []) : []).filter((id) => !q.notFrom.includes(id));
    q.from = ids(from);
    q.with = q.from.length ? [] : ids(both);
    choices = [...q.from, ...q.with].length > 1 ? [...q.from, ...q.with] : choices;
  }
  if (!q.rooms.length && f.room && said(f.room)) q.rooms = w.rooms.filter((r) => r.kind !== 'dm' && [r.name, r.alias ?? ''].some((n) => plain(n) === plain(f.room!)) && !q.notRooms.includes(r.id)).map((r) => r.id);
  const known = [...[...q.from, ...q.with, ...q.notFrom].flatMap((id) => { const p = w.people.find((x) => x.id === id); return p ? [p.name, p.username] : []; }), a.period ?? ''].flatMap((x) => fold(x).split(' '));
  const words = f.words.flatMap((x) => x.split(' ')).map(said).filter((x): x is string => x !== null && !isCommon(fold(x)) && !known.includes(fold(x)));
  // Bağlaçla kurulan koşulu model bilmez: “fren ya da batarya” ikisi birden geçsin diye daraltılmaz.
  if (words.length && !q.text.includes('"') && !q.any.length && !q.not.length) q.text = [...new Map(words.map((x) => [fold(x), x])).values()].join(' ');
  if (!q.file && f.file && /^(?:any|image|[a-z0-9]{2,5})$/.test(f.file)) q.file = f.file;
  return { ...a, query: q, choices };
}
/** Tarih yazılmadıysa kaç ay geriye bakılacağı kullanıcının tercihidir. */
export const pastRange = (q: ChatQuery, today: Day, months: number): { from: number; to: number; since: Day; until: Day } => {
  const since = q.since ?? monthsBack(today, months), until = q.until ?? today;
  return { since, until, from: instant(since), to: instant(until, 24 * 60) - 1 };
};
export const rangeText = (since: Day, until: Day) => (since === until ? fmtOne(since) : since === weekOf(since) && until === addDays(since, 6) ? fmtRange(since) : `${fmtOne(since)} – ${fmtOne(until)}`);
const fmtOne = (d: Day) => `${Number(d.slice(8))} ${MONTHS[monthOf(d) - 1]!.slice(0, 3)}`;
