// “AI ile bul”: kullanıcının cümlesinden görünür koşullar. Kişi, tarih ve dosya türü kurallarla okunur; model yalnız ad ve sözcük ayırmaya yardım eder.
// Rocket.Chat geçmişine gitme izni yalnız kullanıcının o anda yazdığı sözden çıkar. Modelin yanıtı, mesajların içeriği ya da boş sonuç bu izni veremez.
import { addDays, DAYS, daysInMonth, fmtRange, instant, isDay, makeDay, monthDays, monthOf, MONTHS, weekday, weekOf, yearOf, type Day } from '../dates.ts';
import { clean, escapeRegExp, fold } from '../text.ts';
import type { Find } from './ai.ts';
import { fileParts } from './group.ts';
import { plain } from './heads.ts';
import { noQuery, type ChatQuery, type Person, type Post, type Room } from './types.ts';
import { RELEASE, UNIT } from './when.ts';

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
/** “3.8.2026”, “24.12”, “3/8”. Ardından sürüm sözü ya da ölçü geliyorsa tarih değildir: “10.12 sürümü”, “12.10 volt”. “1.12.1” de sürümdür. */
const DOTTED = `(?<!(?:[.,:/#_-]|${RELEASE}[iu]? ))(\\d{1,2})([./])(\\d{1,2})(?:[./](20\\d\\d)${E}|${E}(?![./]\\d| ?${RELEASE})${UNIT})`;
/** Tek haneli “3.8” çoğu kez sürümdür. Ancak “3.8’de”, “3.8 tarihli” ya da “3.8 günü” diye yazılınca tarihtir. */
const DATED = /^(?:['’][dt][ae]| tarih(?:li|inde)| gunu)/u;
/** Geçmişe bakan tarih sözü. “Cuma” burada geçen cumadır. */
export function periodIn(text: string, today: Day): Range | null {
  const t = fold(text), on = (pattern: string, make: (m: RegExpExecArray) => [Day, Day | null] | null): Range | null => {
    for (const m of t.matchAll(new RegExp(`${W}(?:${pattern})`, 'gu'))) {
      const days = make(m), to = m.index + m[0].length;
      if (days) return { since: days[0], until: days[1], period: clean(text.slice(m.index, to).replace(/['’]\p{L}*$/u, '')), from: m.index, to };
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
    ?? on(`(?:gecen|onceki) hafta\\p{L}*`, () => [addDays(monday, -7), addDays(monday, -1)])
    ?? on(`bu hafta\\p{L}*`, () => [monday, today])
    ?? on(`(?:gecen|onceki) ay${E}|(?:gecen|onceki) ay(?:in|ki|da|dan)${E}`, () => monthDays(today, -1))
    ?? on(`bu ay${E}|bu ay(?:in|ki)${E}`, () => [monthDays(today)[0], today])
    ?? on(`(?:gecen|onceki) (?:yil|sene)\\p{L}*`, () => [makeDay(year - 1, 1, 1), makeDay(year - 1, 12, 31)])
    ?? on(`(\\d{1,2}) ?(?:-|–|ile) ?(\\d{1,2}) (${MONTH})(?: (20\\d\\d))?(?:['’]?\\p{L}{1,4})?${E}`, (m) => { const k = MONTHS.map(fold).indexOf(m[3]!) + 1, a = Number(m[1]), b = Number(m[2]); if (a < 1 || b > 31 || a > b) return null; const s = m[4] ? makeDay(Number(m[4]), k, a) : past(k, a); return [s, makeDay(yearOf(s), k, Math.min(b, daysInMonth(yearOf(s), k)))]; })
    ?? on(`(\\d{1,2}) (${MONTH})(?: (20\\d\\d))?(?:['’]?\\p{L}{1,4})?${E}`, (m) => { const k = MONTHS.map(fold).indexOf(m[2]!) + 1, d = Number(m[1]); if (d < 1 || d > 31) return null; return one(m[3] ? makeDay(Number(m[3]), k, Math.min(d, daysInMonth(Number(m[3]), k))) : past(k, d)); })
    ?? on(DOTTED, (m) => {
      const [, d = '', sign, k = '', y] = m, day = y ? makeDay(Number(y), Number(k), Number(d)) : past(Number(k), Number(d));
      return isDay(day) && (y || sign === '/' || d.length + k.length === 4 || DATED.test(t.slice(m.index + m[0].length))) ? one(day) : null;
    })
    ?? on(`(?:gecen )?(${MONTH})(?: (20\\d\\d))?(?: ay\\p{L}*|(?:['’]?(?:da|de|ta|te|dan|den|tan|ten|in|un|daki|deki|taki|teki)))${E}`, (m) => { const k = MONTHS.map(fold).indexOf(m[1]!) + 1, s = m[2] ? makeDay(Number(m[2]), k, 1) : past(k, 1); return [s, makeDay(yearOf(s), k, daysInMonth(yearOf(s), k))]; })
    ?? on(`(?:gecen )?(${WEEK})(?: gun\\p{L}*)?${E}`, (m) => { const back = (weekday(today) - DAYS.map(fold).indexOf(m[1]!) + 7) % 7; return one(addDays(today, -(back || (m[0].startsWith('gecen') ? 7 : 0)))); })
    ?? on(`bugun\\p{L}*`, () => one(today)) ?? on(`evvelsi gun\\p{L}*`, () => one(addDays(today, -2))) ?? on(`dun(?:ku|den)?${E}`, () => one(addDays(today, -1)));
}

/** Fiilin istek biçimleri: “bak”, “bakar mısın”, “bakabilir misin”, “baksana”, “bakmam lazım”, “arama yap”. “Bakım”, “bulgu”, “aralık” ve “gösterge” istek değildir. */
const ask = (verbs: string) => `(?:${verbs})(?:[aeiu]?r|t(?:[iu]r)?|y?[ae]bil\\p{L}*|y?[ae]l[iu]m|s[ae]n[ae]|(?:[iu]?[ln])?s[iu]n|y?[iu]n(?:[iu]z)?|y?[iu]p|y?[iu]ver\\p{L}*|m[ae]k|m[ae]m(?:[iu]z)?|m[ae](?= yap))?${E}`;
const BAK = 'bak(?!ir)', LOOK = ask(`${BAK}|bul|t?ara|arastir|getir|goster|indir`);
/** Kullanıcı sunucudaki geçmişe bakılmasını açıkça istiyor. */
const PAST = new RegExp(`${W}(?:(?:daha )?(?:eski(?:ye|de|den|s[iu]\\p{L}*|ler\\p{L}*)?|gecmis\\p{L}*|onceki\\p{L}*)(?: \\p{L}+){0,3}? (?:da |de |bir |icin )?(?:${LOOK}|in(?:sin)?${E})|(?:sunucu|rocket)\\p{L}*(?:[ .]?chat\\p{L}*)?(?: \\p{L}+){0,3}? ${LOOK}|(?:daha )?geri(?:ye)? ${ask(`gi[td]|${BAK}|tara`)})`, 'u');
const AGAIN = new RegExp(`${W}(?:sunucu\\p{L}* (?:son|guncel)\\p{L}*(?: \\p{L}+){0,3}? kontrol|(?:tekrar|yeniden|bir daha) (?:kontrol${E}|${ask(`sor(?!un)|sorgula|${BAK}|tara|indir`)}))`, 'u');
const FINDS = new RegExp(`${W}(?:${LOOK}|${ask('cikar')}|hangi\\p{L}*|nerede\\p{L}*)`, 'u');
const LATEST = new RegExp(`${W}(?:en (?:guncel|yeni|son)|son (?:hal|surum|versiyon|rapor|dosya|gonder|paylas)\\p{L}*|guncel(?:i|ini)?${E}|gecerli (?:olan|surum|dosya|rapor)\\p{L}*|son${E})`, 'u');
const MINE = new RegExp(`${W}(?:benim|kendi|ben)${E}(?=.*(?:gonderdigim|yazdigim|paylastigim|attigim))|${W}(?:gonderdigim|yazdigim|paylastigim|attigim)${E}`, 'u'), TAGGED = new RegExp(`${W}(?:beni etiketle|bana (?:yaz(?:an|d[iu]|mis|il(?:an|mis))|etiket)|@ben${E})`, 'u');

/** Birlikte anlam taşıyan sözler. Tek başına “ekran”, “kontrol”, “arama” ve “özel” aranabilir. */
const PHRASES = new RegExp(`${W}(?:ekran goruntu\\p{L}*|kontrol (?:et|ed)\\p{L}*|(?:t?ara|arastir)ma(?:[sy][iu])? yap\\p{L}*|ne zaman${E}|ozel(?= (?:mesaj|konus|yazis|sohbet)))`, 'gu');
/** Koşula dönüşen ya da aramada işe yaramayan sözcüklerin kökleri. Ardından her ek gelebilir. */
const STEMS = [
  'rapor|dosya|belge|dokuman|mesaj|ileti(?!m|sim)|ilett|yanit|cevap|cevab|yorum|sohbet|kayit|kaydi(?!r)|kanal|gru[pb]|oda(?!k)|chat|rocket|sunucu|pdf|excel|fotograf|resi?m|gorsel|goruntu|surum(?!leme|lu)|versiyon|etiket',
  'gonder|paylas|yolla|soyle|konus|bahse[td]|dedi|demis|diyen|yaz(?:an|ar|d[iu](?!r)|mis|i(?!l[iu]m|c[iu]))|at(?:t[iu]|an|mis|il(?:an|mis))|ist(?:iyor|ed[iu]|e[yn]en|emis)|geld[iu]|gelmis|ver(?:d[iu]|en|mis|il(?:en|d[iu]|mis))',
  '(?:yukle|ekle|guncelle)(?:d[iu]|yen|nen|nd[iu]|n?mis)|hazirla(?:d[iu]|yan|nan|mis)|yap(?:t[iu]|ar|ab|mis|iyor)|ett[iu]|ed(?:en|er|eb|il|iyor)|ol(?:du|mus|mayan|acak)',
  'getir|goster(?!ge|im)|indir(?!im|ge)|cikar(?!im)|(?:t?ara)(?:d[iu]|nan|yan)|t?ariyor|bakt[iu]|bakiyor|bul(?:d[iu]|un(?:an|d[iu]|mus)|am[aiu]|uyor)|sor(?:d[iu]|an|mus|ul(?:an|d[iu]|mus)|uyor)|hangi|nere|once(?!l)|sonra|ilgili|ilgilen|hakkinda|gecmis|gecerli(?!l)',
].join('|');
/** Kısa sözler yalnız kendi ekleriyle atılır: “o” ile “ölçüm”, “ve” ile “veri”, “geri” ile “gerilim” karışmaz. */
const KI = '(?:ki\\p{L}*|n)?', SHORT = [
  `(?:o|bu|su)(?:n(?:un?|a|da${KI}|lar\\p{L}*)|ra(?:da${KI}|ya|si\\p{L}*))?|(?:ben|sen|[bs]iz)(?:[ei]|de${KI}|[iu][mn](?:ki\\p{L}*|le)?)?|[bs]ana|b?oyle|ayni(?:si\\p{L}*)?`,
  `ne(?:y[ei]|yin|yle|si|ler\\p{L}*|den|dir|yd[iu])?|nasil|niye|nicin|kim(?:in|[ei]|den?|deyd[iu]|dir|d[iu]|ler\\p{L}*|se\\p{L}*)?|kac(?:[ai]|in|ta|t[iu]|inci)?|m[iu](?:s[iu]n(?:[iu]z)?|y[iu][mz]|yd[iu]\\p{L}*|d[iu]r)?`,
  `bir(?:i(?:n[iu]n?|s[iu]\\p{L}*)?|kac|az|den|likte)?|icin(?:de${KI})?|ile|ve|veya|ya|yada|yani|da|de|ki|gibi|diye|ama|dahil|dair|degil|kadar|the|en|hal(?:i(?:n[iu]|nde(?:ki)?)?|ler\\p{L}*)?|son(?:u(?:n(?:u|da${KI}|cu\\p{L}*))?)?`,
  `(?:yeni|eski)(?:si(?:n[iu])?|ler\\p{L}*|den|ye)?|guncel(?:i|ini|ler\\p{L}*)?|ol(?:an(?:i|in|lar\\p{L}*)?|arak|ur|sun|up)|yap(?:(?:an|ilan)(?:lar\\p{L}*)?)?|yaz|et|yalniz(?:ca)?|yarin(?:ki)?|tekrar|daha|geri(?:ye|de|den)?|lazim|gerek(?:iyor|ir)?`,
  `var(?:d[iu]r?|sa|mis)?|yok(?:tu|sa|mus)?|hep(?:si\\p{L}*)?|(?:tum|butun)(?:u(?:n[iu]n?)?)?|gelen(?:ler\\p{L}*)?|soru(?:su(?:n[iu]n?)?|yu|lar\\p{L}*)?|konu(?:yu|nun|da(?:ki)?|lar\\p{L}*)?|sey(?:i|ler\\p{L}*)?|ek(?:i(?:n[iu]|nde(?:ki)?)?|te(?:ki|dir)?|li|ler\\p{L}*)?`,
  `tarafindan|tarih(?:li|inde(?:ki)?)|aras(?:i|inda(?:ki)?)|(?:hafta|ay|gun|yil)(?:[yns]?[iu](?:n(?:[aeiu]|d[ae]${KI})?)?|d[ae]${KI}|y?[ae]|k[iu])?|acaba|lutfen|merhaba|selam|${ask(`${BAK}|bul|t?ara|arastir|gi[td]|sor(?!un)`)}`,
].join('|');
const COMMON = new RegExp(`^(?:${STEMS}|(?:${SHORT})$)`, 'u');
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
  for (const m of [...t.matchAll(PHRASES)]) cut(m.index, m.index + m[0].length);
  // Sözcükler kullanıcının yazdığı gibi durur: sunucuya “fren” diye, “olcum” değil “ölçüm” diye gider.
  const left = [...t.matchAll(/[^\s?!,;:()"“”]+/g)].map((m) => ({ t: m[0].replace(/['’].*$/, '').replace(/[.]+$/, ''), at: m.index })).map((x) => ({ t: x.t.replace(/^[.]+/, ''), at: x.at + (/^[.]+/.exec(x.t)?.[0].length ?? 0) }));
  const words = [...quotes.map((q) => `"${q}"`), ...left.filter((x) => x.t.length > 1 && !COMMON.test(x.t)).map((x) => raw.slice(x.at, x.at + x.t.length))];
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
  const known = [...[...q.from, ...q.with].flatMap((id) => { const p = w.people.find((x) => x.id === id); return p ? [p.name, p.username] : []; }), a.period ?? ''].flatMap((x) => fold(x).split(' '));
  const words = f.words.flatMap((x) => x.split(' ')).map(said).filter((x): x is string => x !== null && !COMMON.test(fold(x)) && !known.includes(fold(x)));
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
