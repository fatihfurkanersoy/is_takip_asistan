// “AI ile bul”: kullanıcının cümlesinden görünür koşullar. Kişi, tarih ve dosya türü kurallarla okunur; model yalnız ad ve sözcük ayırmaya yardım eder.
// Rocket.Chat geçmişine gitme izni yalnız kullanıcının o anda yazdığı sözden çıkar. Modelin yanıtı, mesajların içeriği ya da boş sonuç bu izni veremez.
import { addDays, DAYS, daysInMonth, fmtRange, instant, makeDay, monthDays, monthOf, MONTHS, weekday, weekOf, yearOf, type Day } from '../dates.ts';
import { clean, escapeRegExp, fold } from '../text.ts';
import type { Find } from './ai.ts';
import { fileParts } from './group.ts';
import { plain } from './heads.ts';
import { noQuery, type ChatQuery, type Person, type Post, type Room } from './types.ts';

export interface AskWorld { today: Day; me: string; people: readonly Person[]; rooms: readonly (Room & { alias?: string })[] }
export interface Asked {
  query: ChatQuery;
  /** Aynı ada uyan kişiler. Birden çoksa kullanıcı seçer. */
  choices: string[];
  /** Kullanıcı açıkça eski mesajların sunucuda taranmasını istedi. */
  past: boolean;
  /** Daha önce bakılmış olsa da sunucudaki son hâli sorulsun. */
  again: boolean;
  /** “En güncel”, “son hâli”: sürümler karşılaştırılır. */
  latest: boolean;
  /** Kullanıcının yazdığı dönem, kendi sözüyle: “Geçen hafta”. Yazmadıysa boştur. */
  period: string | null;
}
type Range = { since: Day; until: Day | null; period: string; from: number; to: number };

const NUMBERS: Record<string, number> = { bir: 1, iki: 2, uc: 3, dort: 4, bes: 5, alti: 6, yedi: 7, sekiz: 8, dokuz: 9, on: 10, yarim: 0.5 };
const N = `(\\d{1,3}|${Object.keys(NUMBERS).join('|')})`, W = '(?<![\\p{L}\\p{N}])', E = '(?![\\p{L}\\p{N}])', MONTH = MONTHS.map(fold).join('|'), WEEK = [...DAYS].sort((a, b) => b.length - a.length).map(fold).join('|');
const number = (x: string) => NUMBERS[x] ?? Number(x);
export function monthsBack(day: Day, n: number): Day {
  const at = yearOf(day) * 12 + monthOf(day) - 1 - n, y = Math.floor(at / 12), m = (at % 12) + 1;
  return makeDay(y, m, Math.min(Number(day.slice(8)), daysInMonth(y, m)));
}
/** Geçmişe bakan tarih sözü. “Cuma” burada geçen cumadır. */
export function periodIn(text: string, today: Day): Range | null {
  const t = fold(text), on = (pattern: string, make: (m: RegExpExecArray) => [Day, Day | null] | null): Range | null => {
    const m = new RegExp(`${W}(?:${pattern})`, 'u').exec(t), days = m && make(m);
    return m && days ? { since: days[0], until: days[1], period: clean(text.slice(m.index, m.index + m[0].length).replace(/['’]\p{L}*$/u, '')), from: m.index, to: m.index + m[0].length } : null;
  };
  const monday = weekOf(today), one = (d: Day): [Day, Day] => [d, d], year = yearOf(today), past = (m: number, d: number) => { const y = makeDay(year, m, d); return y > today ? makeDay(year - 1, m, d) : y; };
  return on(`son ${N} (gun|hafta|ay|yil)\\p{L}*`, (m) => { const n = Math.ceil(number(m[1]!)); return [m[2] === 'gun' ? addDays(today, 1 - n) : m[2] === 'hafta' ? addDays(today, -7 * n) : monthsBack(today, m[2] === 'ay' ? n : 12 * n), today]; })
    ?? on(`(?:yaklasik )?${N} (gun|hafta|ay|yil) (?:once|evvel)\\p{L}*`, (m) => {
      const n = number(m[1]!), unit = m[2]!, at = unit === 'gun' ? addDays(today, -Math.round(n)) : unit === 'hafta' ? addDays(today, -Math.round(7 * n)) : n < 1 ? addDays(today, unit === 'ay' ? -15 : -182) : monthsBack(today, unit === 'ay' ? n : 12 * n);
      // “Üç ay önce” tam o günü anlatmaz, iki yanındaki yarımşar aya bakılır.
      const around = unit === 'gun' ? 0 : unit === 'hafta' ? 3 : unit === 'ay' ? 15 : 45;
      return [addDays(at, -around), addDays(at, around)];
    })
    ?? on(`(?:gecen|onceki) hafta\\p{L}*`, () => [addDays(monday, -7), addDays(monday, -1)])
    ?? on(`bu hafta\\p{L}*`, () => [monday, today])
    ?? on(`(?:gecen|onceki) ay${E}|(?:gecen|onceki) ay(?:in|ki|da|dan)${E}`, () => monthDays(today, -1))
    ?? on(`bu ay${E}|bu ay(?:in|ki)${E}`, () => [monthDays(today)[0], today])
    ?? on(`(?:gecen|onceki) (?:yil|sene)\\p{L}*`, () => [makeDay(year - 1, 1, 1), makeDay(year - 1, 12, 31)])
    ?? on(`(\\d{1,2}) ?(?:-|–|ile) ?(\\d{1,2}) (${MONTH})(?: (20\\d\\d))?(?:['’]?\\p{L}{1,4})?${E}`, (m) => { const k = MONTHS.map(fold).indexOf(m[3]!) + 1, a = Number(m[1]), b = Number(m[2]); if (a < 1 || b > 31 || a > b) return null; const s = m[4] ? makeDay(Number(m[4]), k, a) : past(k, a); return [s, makeDay(yearOf(s), k, Math.min(b, daysInMonth(yearOf(s), k)))]; })
    ?? on(`(\\d{1,2}) (${MONTH})(?: (20\\d\\d))?(?:['’]?\\p{L}{1,4})?${E}`, (m) => { const k = MONTHS.map(fold).indexOf(m[2]!) + 1, d = Number(m[1]); if (d < 1 || d > 31) return null; return one(m[3] ? makeDay(Number(m[3]), k, Math.min(d, daysInMonth(Number(m[3]), k))) : past(k, d)); })
    ?? on(`(\\d{1,2})[./](\\d{1,2})(?:[./](20\\d\\d))?${E}(?!\\.\\d)`, (m) => { const d = Number(m[1]), k = Number(m[2]); if (d < 1 || d > 31 || k < 1 || k > 12) return null; return one(m[3] ? makeDay(Number(m[3]), k, d) : past(k, d)); })
    ?? on(`(?:gecen )?(${MONTH})(?: (20\\d\\d))?(?: ay\\p{L}*|(?:['’]?(?:da|de|ta|te|dan|den|tan|ten|in|un|daki|deki|taki|teki)))${E}`, (m) => { const k = MONTHS.map(fold).indexOf(m[1]!) + 1, s = m[2] ? makeDay(Number(m[2]), k, 1) : past(k, 1); return [s, makeDay(yearOf(s), k, daysInMonth(yearOf(s), k))]; })
    ?? on(`(?:gecen )?(${WEEK})(?: gun\\p{L}*)?${E}`, (m) => { const back = (weekday(today) - DAYS.map(fold).indexOf(m[1]!) + 7) % 7; return one(addDays(today, -(back || (m[0].startsWith('gecen') ? 7 : 0)))); })
    ?? on(`bugun\\p{L}*`, () => one(today)) ?? on(`evvelsi gun\\p{L}*`, () => one(addDays(today, -2))) ?? on(`dun(?:ku|den)?${E}`, () => one(addDays(today, -1)));
}

/** Kullanıcı sunucudaki geçmişe bakılmasını açıkça istiyor. */
const PAST = new RegExp(`${W}(?:(?:daha )?(?:eski|gecmis|onceki)\\p{L}*(?: \\p{L}+){0,3}? (?:da |de |bir |icin )?(?:tara|ara(?!c)|bak|getir|bul|in(?:dir|sin)?${E})\\p{L}*|(?:sunucu|rocket)\\p{L}*(?:[ .]?chat\\p{L}*)?(?: \\p{L}+){0,3}? (?:tara|ara(?!c)|bak|getir|bul)\\p{L}*|(?:daha )?geri(?:ye)? (?:git|bak|tara)\\p{L}*)`, 'u');
const AGAIN = new RegExp(`${W}(?:sunucu\\p{L}* (?:son|guncel)\\p{L}*(?: \\p{L}+){0,3}? kontrol|(?:tekrar|yeniden|bir daha) (?:kontrol|sor|bak|tara|indir))\\p{L}*`, 'u');
const FINDS = new RegExp(`${W}(?:bul(?:ur|abilir|una)?${E}|bul(?:ur|abilir) m\\p{L}*|getir\\p{L}*|ara(?:r misin|yip bul)?${E}|tara\\p{L}*|goster\\p{L}*|cikar(?:ir)?${E}|hangi(?:si)?\\p{L}*|nerede\\p{L}*)`, 'u');
const LATEST = new RegExp(`${W}(?:en (?:guncel|yeni|son)|son (?:hal|surum|versiyon|rapor|dosya|gonder|paylas)\\p{L}*|guncel(?:i|ini)?${E}|gecerli (?:olan|surum|dosya|rapor)\\p{L}*|son${E})`, 'u');
const MINE = new RegExp(`${W}(?:benim|kendi|ben)${E}(?=.*(?:gonderdigim|yazdigim|paylastigim|attigim))|${W}(?:gonderdigim|yazdigim|paylastigim|attigim)${E}`, 'u'), TAGGED = new RegExp(`${W}(?:beni etiketle|bana (?:yaz|etiket)|@ben${E})\\p{L}*`, 'u');
/** Koşula dönüşen ya da aramada işe yaramayan sözcükler, kökleriyle. */
const COMMON = new RegExp(`^(?:rapor|dosya|belge|dokuman|mesaj|yazi|yazdi|ileti|kayit|kaydi|ek(?:i|te|tedir|ler\\p{L}*)?$|pdf|excel|fotograf|resim|gorsel|goruntu|konus|yazis|yorum|sohbet|kanal|grup|oda|chat|rocket|sunucu|gonder|paylas|yolla|at(?:ti|tigi|an|mis)|soyle|bahset|iste(?:di|digi|yen)|hangi|nerede|ne|nedir|neydi|kim|kac|icin|ile|ve|veya|ya|da|de|mi|mu|bir|bu|su|o|olan|olarak|hal(?:i|ini)?$|son|en|guncel|yeni|eski|gecmis|onceki|gecerli|surum(?:u|unu)?$|versiyon|bul|getir|ara$|ara(?:r|n|yip)|tara|goster|bak|kontrol|tekrar|yeniden|daha|geri|lazim|misin|musun|bana|beni|benim|ben|sen|onu|onun|var|yok|hepsi|tum|butun|ilgili|hakkinda|kadar|sonra|once|the|git|sor|indir|cikar|acaba|lutfen|etiket)`, 'u');
const SUFFIX = /^(\p{L}{4,}?)(?:l[ae]r)?(?:[iu]n[iu]n|[iu]nd[ae]n|[iu]nd[ae]|[iu]n[iu]|s[iu]n[iu]|[iu]n|n[iu]n|d[ae]n|t[ae]n|d[ae]|t[ae]|y[iu]|[iu])$/u;
/** Eki olabilecek sözcüğün kökü. Arama parça eşleştirdiği için fazla kısalan kök yalnız sonucu genişletir. */
export const stemOf = (word: string) => (/\d/.test(word) || word.length < 7 ? word : (SUFFIX.exec(word)?.[1] ?? word));

const named = (name: string) => `${escapeRegExp(fold(name))}(?:['’]\\p{L}{1,6}|(?:n?[iu]n|n?d[ae]n?|t[ae]n?|y?[ae]|y?[iu]|y?l[ae]))?${E}`;
/** Adı ya da kullanıcı adı geçen kişiler. Tam ad geçiyorsa yalnız o. */
export function peopleIn(t: string, people: readonly Person[]): { ids: string[]; found: RegExpExecArray } | null {
  for (const names of [(p: Person) => [p.name], (p: Person) => [p.username, `@${p.username}`], (p: Person) => (p.name.includes(' ') ? [p.name.split(' ')[0]!] : [])]) {
    const hits = people.flatMap((p) => names(p).filter((n) => n.length > 1).map((n) => ({ p, m: new RegExp(`(?<![\\p{L}\\p{N}])${named(n)}`, 'u').exec(t) })).filter((x) => x.m));
    if (hits.length) { const first = hits.sort((a, b) => a.m!.index - b.m!.index)[0]!.m!; return { ids: [...new Set(hits.filter((h) => h.m!.index === first.index).map((h) => h.p.id))], found: first }; }
  }
  return null;
}
function roomsIn(t: string, rooms: AskWorld['rooms']): { ids: string[]; cut: [number, number] } | null {
  for (const r of rooms) {
    if (r.kind === 'dm') continue;
    for (const name of [r.name, r.alias ?? ''].map(plain).filter((n) => n.length > 2)) {
      // Tek sözcüklük kanal adı ürün adı da olabilir. Ancak kanal olduğu yazıyorsa koşul olur.
      const body = name.split(' ').map(escapeRegExp).join('[ _.-]'), m = new RegExp(name.includes(' ') ? `(?<![\\p{L}\\p{N}])#?${body}(?:['’]?\\p{L}{1,6})?(?: (?:kanal|grub|grup|oda)\\p{L}*)?${E}` : `#${body}(?![\\p{L}\\p{N}-])(?:['’]\\p{L}{1,6})?|(?<![\\p{L}\\p{N}])${body} (?:kanal|grub|grup|oda)\\p{L}*`, 'u').exec(t);
      if (m) return { ids: [r.id], cut: [m.index, m.index + m[0].length] };
    }
  }
  return null;
}
export function readAsk(text: string, w: AskWorld, before: Asked | null): Asked {
  const raw = clean(text, 500);
  let t = fold(raw);
  const cut = (from: number, to: number) => { t = t.slice(0, from) + ' '.repeat(to - from) + t.slice(to); };
  const again = AGAIN.test(t), latest = LATEST.test(t), asksPast = PAST.test(t), finds = FINDS.test(t), quotes: string[] = [];
  for (const m of [...t.matchAll(/["“”]([^"“”]+)["“”]/g)]) {
    quotes.push(raw.slice(m.index + 1, m.index + m[0].length - 1));
    cut(m.index, m.index + m[0].length);
  }
  const period = periodIn(raw, w.today);
  if (period) cut(period.from, period.to);
  const room = roomsIn(t, w.rooms);
  if (room) cut(...room.cut);
  const who = peopleIn(t, w.people.filter((p) => p.id !== w.me)), mine = MINE.test(t), tagged = TAGGED.test(t);
  // “Ece ile konuştuğumuz” özel konuşmanın iki yönüdür, “Ece’nin gönderdiği” yalnız yazdıklarıdır.
  const both = !!who && (/(?:l[ae]| ile)$/u.test(who.found[0]) || /^ ile(?!\p{L})/u.test(t.slice(who.found.index + who.found[0].length)));
  if (who) cut(who.found.index, who.found.index + who.found[0].length);
  const ext = /(?<![\p{L}\p{N}])\.([a-z0-9]{2,5})(?![\p{L}\p{N}])/u.exec(t), file = ext ? ext[1]! : /(?<!\p{L})pdf/u.test(t) ? 'pdf' : /(?<!\p{L})excel/u.test(t) ? 'xlsx' : /(?<!\p{L})(?:fotograf|resim|resm|gorsel|ekran goruntu)/u.test(t) ? 'image' : /(?<!\p{L})(?:rapor|dosya|belge|dokuman|ek(?:i|ini|teki)(?!\p{L}))/u.test(t) ? 'any' : null;
  if (ext) cut(ext.index, ext.index + ext[0].length);
  // Sözcükler kullanıcının yazdığı gibi durur: sunucuya “fren” diye, “olcum” değil “ölçüm” diye gider.
  const left = [...t.matchAll(/[^\s?!,;:()"“”]+/g)].map((m) => ({ t: m[0].replace(/['’].*$/, '').replace(/[.]+$/, ''), at: m.index })).map((x) => ({ t: x.t.replace(/^[.]+/, ''), at: x.at + (/^[.]+/.exec(x.t)?.[0].length ?? 0) }));
  const words = [...quotes.map((q) => `"${q}"`), ...left.filter((x) => x.t.length > 1 && !COMMON.test(x.t) && !/^(?:hafta|ay|gun|yil)\p{L}{0,3}$/u.test(x.t)).map((x) => raw.slice(x.at, x.at + x.t.length))];
  const own = who || room || words.length || mine || tagged;
  // Yalnız kapsamı genişleten söz: önceki sorunun kişisi, sözcükleri ve dosyası durur.
  if (!own && before && (asksPast || again || period)) {
    return { ...before, past: asksPast || again, again, latest: latest || before.latest, period: period?.period ?? (asksPast ? null : before.period), query: { ...before.query, ...(period ? { since: period.since, until: period.until } : asksPast ? { since: null, until: null } : {}) } };
  }
  const query: ChatQuery = {
    ...noQuery, text: words.slice(0, 6).join(' '), quick: tagged ? 'me' : null, from: mine ? [w.me] : who && !both ? who.ids : [], with: who && both ? who.ids : [], rooms: room?.ids ?? [], file, since: period?.since ?? null, until: period?.until ?? null,
  };
  return { query, choices: who && who.ids.length > 1 ? who.ids : [], past: asksPast || again || (!!period && finds), again, latest, period: period?.period ?? null };
}
/** Modelin ayırdıkları yalnız kuralların boş bıraktığı yere girer. Kullanıcının cümlesinde geçmeyen ad ve sözcük kullanılmaz; tarih ve geçmiş izni modelden hiç alınmaz. */
export function mergeAsk(a: Asked, f: Find | null, text: string, w: AskWorld): Asked {
  if (!f) return a;
  const t = fold(text), said = (x: string | null) => (x && t.includes(fold(x).slice(0, Math.max(3, fold(x).length - 2))) ? x : null), q = { ...a.query };
  let { choices } = a;
  if (!q.from.length && !q.with.length) {
    const from = said(f.from), both = said(f.with), ids = (x: string | null) => (x ? (peopleIn(x, w.people)?.ids ?? []) : []);
    q.from = ids(from);
    q.with = q.from.length ? [] : ids(both);
    choices = [...q.from, ...q.with].length > 1 ? [...q.from, ...q.with] : choices;
  }
  if (!q.rooms.length && f.room && said(f.room)) q.rooms = w.rooms.filter((r) => r.kind !== 'dm' && [r.name, r.alias ?? ''].some((n) => plain(n) === plain(f.room!))).map((r) => r.id);
  const names = [...q.from, ...q.with].flatMap((id) => { const p = w.people.find((x) => x.id === id); return p ? [fold(p.name), fold(p.username)] : []; });
  const words = f.words.map(said).filter((x): x is string => x !== null && !COMMON.test(fold(x)) && !names.some((n) => n.split(' ').includes(fold(x))));
  if (words.length && !q.text.includes('"')) q.text = [...new Map(words.map((x) => [fold(x), x])).values()].join(' ');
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

export interface Best { post: Post; file: string; why: Post }
const OLD = new RegExp(`${W}(?:eski (?:kopya|surum|hal|dosya|versiyon)|gecersiz|geri cek|kullanmayin|yanlis (?:dosya|surum))\\p{L}*`, 'u'), FIXED = new RegExp(`${W}(?:duzelt|guncelle|bu(?:nu)? (?:kullan|surum|dosya)|baz al|yenisi|son hal|degistir)\\p{L}*`, 'u');
/** Bulunan dosyalardan geçerli görünen sürüm. Sonradan yeniden paylaşılan eski kopya seçilmez. `talk` mesajın konuşmasıdır, gerekçe oradan gelir. */
export function bestVersion(hits: readonly Post[], talk: (p: Post) => readonly Post[]): Best | null {
  const all = hits.flatMap((post) => post.files.map((f) => ({ post, name: f.name, ...fileParts(f.name) }))).filter((x) => !OLD.test(fold(x.post.text)));
  if (!all.length) return null;
  // En son konuşulan rapor: farklı raporların sürüm numaraları karşılaştırılmaz.
  const newest = all.reduce((a, b) => (b.post.at > a.post.at ? b : a)), same = all.filter((x) => x.stem === newest.stem && x.ext === newest.ext);
  const best = same.reduce((a, b) => ((b.version ?? -1) - (a.version ?? -1) || b.post.at - a.post.at) > 0 ? b : a);
  const near = talk(best.post), why = FIXED.test(fold(best.post.text)) ? best.post : (near.find((p) => p.at >= best.post.at && p.at - best.post.at < 86_400_000 && p.from === best.post.from && FIXED.test(fold(p.text))) ?? best.post);
  return { post: best.post, file: best.name, why };
}
