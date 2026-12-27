// Ekip planının kuralları: hangi iş kiminle ilgili, hangisi görünür, son tarihine kaç gün var.
// Buradaki hiçbir bilgi kişisel kayıtlara geçmez. Öneriler yalnız kişisel okumadan doğar (gitlab.ts, absorb).
import { dayAt, diffDays, fmtShort, isDay, yearOf, type Day } from './dates.ts';
import { DAYS_MAX, DAYS_MIN, START_SCALE } from './team-plan.ts';
import { clean, fold } from './text.ts';

/** GitLab kullanıcısı. Asıl kimliği numarasıdır, aynı adı taşıyan iki kişi birleşmez. */
export interface RawPerson { id: number; username: string; name: string; avatar: string | null }
/** Projenin bir işi, GitLab’dan geldiği gibi. Açıklaması ana süreçte kalır, arayüze ve önbelleğe geçmez. */
export interface RawTeamIssue {
  iid: number; title: string; description: string | null; state: string; labels: string[];
  created_at: string | null; updated_at: string | null; due_date: string | null;
  milestone: { id: number; due_date: string | null } | null;
  assignees: RawPerson[];
  /** Kullanıcı yorumlarının sayısı. Sunucu söylemiyorsa null. */
  notes: number | null;
}
/** Kişisel okumanın sonucundan (`Reading`) bilerek ayrıdır, `absorb` bunu kabul etmez. */
export interface TeamReading {
  /** Oturumdaki kullanıcı. Doğrulanamadıysa null. */
  me: RawPerson | null;
  /** Projenin üyeleri. Anahtar listeyi göremiyorsa null. */
  members: RawPerson[] | null;
  issues: RawTeamIssue[];
}

export interface Person { id: number; username: string; name: string }
export interface TeamIssue {
  iid: number; title: string; url: string; labels: string[];
  /** Açıldığı yerel gün. Gelmediyse ya da bozuksa null, yerine başka gün konmaz. */
  opened: Day | null;
  /** İşin kendi son tarihi, o boşsa milestone’unki (`issueDue`). */
  due: Day | null;
  assigned: number[];
  /** Atanmadan, yalnız `@` ile anılanlar. */
  mentioned: number[];
}
/** Bir projenin okunmuş hâli. Kapalı ve tamamlanmış iş içermez. */
export interface Team {
  /** Sunucu, proje ve hesap birlikte. Görünüm seçimleri de bununla ayrılır. */
  key: string;
  project: string;
  /** Oturumdaki kişi. Doğrulanamadıysa null, yerine kimse geçmez. */
  me: number | null;
  /** Önce ben, sonra GitLab’daki kayıt sırasıyla ekip. İşi olmayanlar da içindedir, metinde anılan kişi buradan tanınır. Ekrandaki sırayı `inOrder` kurar. */
  people: Person[];
  issues: TeamIssue[];
  /** Açık işlerin tamamının okunduğu an. */
  at: number;
  /** Eksik kalanlar: okunamayan üye listesi (yalnız ben ve atananlar biliniyor) ile yorumları okunamamış ya da henüz okunmamış işler. */
  gaps: { members: boolean; notes: number };
}

// Metinden kişi

const FENCE = /^[\s>]*(?:(?:[-*+]|\d{1,9}[.)])\s+)?(`{3,}|~{3,})(.*)$/;
/** Açıklamayı ayırır: düz metin, kod blokları ve ikisi birlikte. GitLab’ın sayfada göstermediği `<!-- -->` satırları hiçbirine girmez. */
function split(text: string) {
  const prose: string[] = [], shown: string[] = [], blocks: { lang: string; lines: string[] }[] = [];
  let mark = '', hidden = false;
  for (let line of text.split(/\r\n?|\n/)) {
    if (!mark && (hidden || /^\s*<!--/.test(line))) {
      const end = line.indexOf('-->');
      hidden = end < 0;
      if (hidden) continue;
      line = line.slice(end + 3);
    }
    shown.push(line);
    const [, fence = '', info = ''] = FENCE.exec(line) ?? [];
    if (mark) {
      if (fence.startsWith(mark) && !info.trim()) mark = '';
      else blocks.at(-1)!.lines.push(line);
    } else if (fence && !(fence[0] === '`' && info.includes('`'))) {
      mark = fence;
      blocks.push({ lang: info.trim().split(/\s/)[0]!.toLowerCase(), lines: [] });
      prose.push('');
    } else prose.push(line);
  }
  return { prose: prose.join('\n'), shown: shown.join('\n'), blocks };
}
/** Girintiyle yazılan kod: boş satırdan sonra dört boşluk ya da sekme. Listenin altındaki girinti kod değildir. */
function unindent(text: string) {
  let list = false, blank = true, code = false;
  return text.split('\n').filter((line) => {
    if (!line.trim()) return (blank = true);
    const indented = /^(?: {4}| {0,3}\t)/.test(line);
    code = indented && !list && (blank || code);
    if (!indented) list = /^ {0,3}(?:[-*+]|\d{1,9}[.)])\s/.test(line) || (list && !blank);
    blank = false;
    return !code;
  }).join('\n');
}
/** Satır içi kod: aynı sayıda ters tırnakla açılıp kapanır, paragrafın ya da maddenin dışına taşmaz. */
function uncode(text: string) {
  return text.split(/\n(?=[^\S\n]*(?:\n|[-*+>#|]|\d{1,9}[.)]))/).map((part) => {
    const runs = [...part.matchAll(/`+/g)], pair: number[] = [], next = new Map<number, number>();
    for (let i = runs.length - 1; i >= 0; i--) {
      const size = runs[i]![0].length;
      pair[i] = next.get(size) ?? -1;
      next.set(size, i);
    }
    let out = '', from = 0;
    for (let i = 0; i < runs.length; i++) {
      const close = part[runs[i]!.index - 1] === '\\' ? -1 : pair[i]!;
      if (close < 0) continue;
      out += `${part.slice(from, runs[i]!.index)} `;
      from = runs[close]!.index + runs[close]![0].length;
      i = close;
    }
    return out + part.slice(from);
  }).join('\n');
}
/** Açılışla kapanış arasını çıkarır. Kapanmamış olan olduğu gibi kalır. */
function without(text: string, open: string, close: string) {
  for (let out = '', from = 0; ;) {
    const start = text.indexOf(open, from), end = start < 0 ? -1 : text.indexOf(close, start + open.length);
    if (end < 0) return out + text.slice(from);
    out += `${text.slice(from, start)} `;
    from = end + close.length;
  }
}
const ADDRESSES = [/\b[a-z][a-z\d+.-]{0,20}:\/\/[^\s<>]+/gi, /\b(?:www\.|mailto:)[^\s<>]+/gi, /(?<![@\w.-])[\w-]+(?:\.[\w-]+)+\/[^\s<>]*/g];
/** Kişi etiketi aranacak metin: kod, adres ve görünmeyen açıklama olmadan. */
function plain(text: string) {
  let out = uncode(unindent(split(text).prose));
  for (const [open, close] of [['<!--', '-->'], ['<code>', '</code>'], ['<pre>', '</pre>']] as const) out = without(out, open, close);
  for (const address of ADDRESSES) out = out.replace(address, ' ');
  // “@ayse/@can” iki kişidir, “_@ayse_” eğik yazıdır.
  return out.replace(/(@[\w.-]+)\/(?=@)/g, '$1 ').replace(/(?<![\p{L}\p{N}_])_{1,3}(?=@)/gu, '');
}
/** Kullanıcı adı, küçük harfle → kişinin numarası. */
export type Names = ReadonlyMap<string, number>;
export const namesOf = (people: Pick<RawPerson, 'id' | 'username'>[]): Names => new Map(people.map((p) => [p.username.toLowerCase(), p.id]));

/**
 * Metinde `@` ile yazılan adlar, küçük harfle ve birer kez. Kimin olduğuna `peopleOf` bakar: ekibe sonradan katılan da eski metin yeniden okunmadan bulunur.
 * E-posta, adres, kod, grup yolu ve daha uzun bir adın başı ad sayılmaz.
 */
export function handlesIn(text: string | null): string[] {
  if (!text?.includes('@')) return [];
  return [...new Set([...plain(text).matchAll(/(?<![\p{L}\p{N}_.+\-/\\])@([A-Za-z0-9_][\w.-]*)(\/\w|[\p{L}\p{N}])?/gu)].flatMap(([, typed, more]) => (more ? [] : [typed!.toLowerCase()])))];
}
/** Yazılan adlardan bilinen kişiler. Her kişi bir kez döner. */
export function peopleOf(handles: Iterable<string>, names: Names): number[] {
  const found = new Set<number>();
  for (const typed of handles) {
    // Cümlenin noktası ve kapanan eğik yazı ada dahil değildir.
    for (let name = typed; name; name = name.slice(0, -1)) {
      const id = names.get(name);
      if (id !== undefined) found.add(id);
      if (id !== undefined || !/[._-]$/.test(name)) break;
    }
  }
  return [...found];
}
/** Metinde `@kullanıcıadı` ile anılan, bilinen kişiler. */
export const mentionsIn = (text: string | null, names: Names): number[] => peopleOf(handlesIn(text), names);

// Tamamlanma

const PART = /^(?:[^\S\n]|[>*_#|+-])*Tamamlanan[^\S\n]+K[ıiIİ]s[ıiIİ]m[^\S\n]*[*_]*[^\S\n]*:(.*)$/gimu;
function percentOf(rest: string): number | null {
  if (rest.length > 200) return null;
  const last = rest.replace(/^[\s*_]+|[\s,;|*_]+$/g, '').split(',').at(-1)!.trim();
  const n = Number(/^%?\s*(\d{1,3}(?:\.\d+)?)\s*%?$/.exec(last)?.[1] ?? NaN);
  return n <= 100 ? n : null;
}
const lastPercent = (text: string) => [...text.matchAll(PART)].map((m) => percentOf(m[1]!)).filter((n) => n !== null).at(-1) ?? null;
/**
 * İş şablonundaki “Tamamlanan Kısım: done, t1, 0, 75” satırının son yüzdesi. Önce Mermaid çizimine, sonra açıklamaya bakılır.
 * Satır yoksa ya da sayısı bozuksa null döner; tek başına “done” ya da başka yerdeki “%100” bir şey söylemez.
 */
export function donePercent(description: string | null): number | null {
  if (!description) return null;
  const { shown, blocks } = split(description);
  return lastPercent(blocks.filter((b) => b.lang === 'mermaid').flatMap((b) => b.lines).join('\n')) ?? lastPercent(shown);
}

// Okunan bilgi

/** Yalnız açık ve tamamlanmamış iş panele girer. Süzgeçler bunları geri getiremez. */
export const isActive = (i: RawTeamIssue) => i.state === 'opened' && donePercent(i.description) !== 100;

/** Ekip: üyeler, oturumdaki kişi ve gerçek atananlar. Numarası aynı olan bir kez girer. */
export function roster({ me, members, issues }: TeamReading): RawPerson[] {
  const all = new Map<number, RawPerson>();
  for (const p of [...(me ? [me] : []), ...(members ?? []), ...issues.flatMap((i) => i.assignees)]) if (!all.has(p.id)) all.set(p.id, p);
  return [...all.values()].sort((a, b) => Number(b.id === me?.id) - Number(a.id === me?.id) || a.id - b.id);
}
const localDay = (iso: string | null): Day | null => {
  const ms = Date.parse(iso ?? '');
  return Number.isNaN(ms) ? null : dayAt(ms);
};
/** Anılanlar ekip sırasıyla durur. Atanan kişi ayrıca anılmış sayılmaz, ekipte olmayan alınmaz. */
const others = (named: Iterable<number>, assigned: number[], names: Names) => {
  const all = new Set(named);
  return [...names.values()].filter((id) => all.has(id) && !assigned.includes(id));
};
/** İşin kendisinden bilinenler. Yorumlarda anılanlar okundukça `withSaid` ile eklenir. */
export function toTeamIssue(i: RawTeamIssue, url: string, names: Names): TeamIssue {
  const assigned = [...new Set(i.assignees.map((p) => p.id))];
  return {
    iid: i.iid, title: clean(i.title, 300), url, labels: i.labels, opened: localDay(i.created_at), due: issueDue(i),
    assigned, mentioned: others([...mentionsIn(i.title, names), ...mentionsIn(i.description, names)], assigned, names),
  };
}
export const withSaid = (i: TeamIssue, said: number[], names: Names): TeamIssue =>
  (said.length ? { ...i, mentioned: others([...i.mentioned, ...said], i.assigned, names) } : i);

// Son tarih

/** İşin son günü: önce kendi tarihi, o boşsa bağlı olduğu milestone’unki. Öneriler, Hızlı ekle, Issues, Takvim ve GitLab sekmesi bunu kullanır. */
export const issueDue = (i: { due_date: string | null; milestone: { due_date: string | null } | null }): Day | null => [i.due_date, i.milestone?.due_date].find(isDay) ?? null;

export interface Deadline {
  day: Day;
  /** Son tarihe kalan takvim günü. Geçtiyse eksidir. */
  left: number;
  tone: 'late' | 'today' | 'ahead';
  /** “20 Ara” ve “3 gün gecikti”. */
  short: string; text: string;
}
/** Son gün boyunca iş gecikmiş sayılmaz. */
export function deadline(due: Day | null, today: Day): Deadline | null {
  if (!due) return null;
  const left = diffDays(today, due), far = Math.abs(left) > 300;
  return {
    day: due, left, tone: left < 0 ? 'late' : left ? 'ahead' : 'today', short: far ? `${fmtShort(due)} ${yearOf(due)}` : fmtShort(due),
    text: left < 0 ? `${-left} gün gecikti` : left ? `${left} gün kaldı` : 'Bugün',
  };
}
export const isLate = (i: TeamIssue, today: Day) => i.due !== null && i.due < today;
/** En eski son tarih önce, tarihsizler sonda. Eşitlikte küçük numara önce gelir. */
export const byDue = (a: TeamIssue, b: TeamIssue) => Number(!a.due) - Number(!b.due) || (a.due ?? '').localeCompare(b.due ?? '') || a.iid - b.iid;

// Kişi seçimi

/** Bir kişinin numarası ya da “Atanmamış”. */
export type Who = number | 'none';
/** `null` bütün ekiptir. “me” oturumdaki kişidir; kimliği doğrulanamazsa kimseyle eşleşmez. */
export type People = Who[] | 'me' | null;
export interface Picked {
  people: People;
  /** Bana özel açılmadan önceki seçim. */
  before: People;
}
export const isMine = (people: People, me: number | null) => people === 'me' || (people?.length === 1 && people[0] === me);
/** Seçilenlerin açık listesi. Bütün ekip seçiliyse null. */
export const chosen = (people: People, me: number | null): Who[] | null => (people === 'me' ? (me === null ? [] : [me]) : people);

/** Bana özel: önceki seçimi saklayıp yalnız beni seçer, ikinci basışta geri döner. */
export const toggleMine = ({ people, before }: Picked, me: number | null): Picked =>
  isMine(people, me) ? { people: isMine(before, me) ? null : before, before: null } : { people: 'me', before: people };

/**
 * Kişiler menüsünde ve çizelgede yeri olanlar: açık bir işe atanmış ya da, `mentions` açıksa, `@` ile anılmış kişiler; işin son tarihi olmasa da.
 * Seçilmiş kişinin işi bitse de adı durur, yoksa seçimden çıkarılamazdı.
 */
export function visiblePeople(team: Pick<Team, 'people' | 'issues'>, picked: Who[] | null, mentions: boolean): Person[] {
  const here = new Set<Who>([...team.issues.flatMap((i) => holders(i, mentions)), ...(picked ?? [])]);
  return team.people.filter((p) => here.has(p.id));
}
/** Kişiler menüsündeki kutu. Açık işi olanların hepsi seçilince liste yerine “bütün ekip” saklanır, sonradan iş alan da görünür. */
export function togglePerson(people: People, who: Who, team: Pick<Team, 'me' | 'people' | 'issues'>, mentions: boolean): Picked {
  const now = chosen(people, team.me), listed = (picked: Who[] | null): Who[] => [...visiblePeople(team, picked, mentions).map((p) => p.id), 'none'];
  const all = listed(now && [...now, who]), next = all.filter((w) => (w === who) !== (now ?? all).includes(w));
  return { people: listed(null).every((w) => next.includes(w)) ? null : next, before: null };
}
/** Saklanan seçimden, ekipten ayrılanları çıkarır. Seçilenlerin hepsi ayrıldıysa bütün ekibe döner. */
export function keepKnown(people: People, team: Pick<Team, 'people'>): People {
  if (!Array.isArray(people) || !people.length) return people;
  const known = people.filter((w) => w === 'none' || team.people.some((p) => p.id === w));
  return known.length ? known : null;
}

/** Kişilerin sırası. Yalnız yerlerini belirler, kimin seçili olduğunu değiştirmez. */
export type PeopleOrder = 'most' | 'name' | 'me';
export const ORDERS: readonly (readonly [PeopleOrder, string])[] = [['most', 'En çok işi olan'], ['name', 'Ada göre'], ['me', 'Önce ben']];

/** Ekranın hatırlanan seçimleri. Her sunucu, proje ve hesap için ayrı saklanır. */
export interface TeamChoice extends Picked {
  view: 'plan' | 'list';
  /** Takvimin ölçeği, gün. Hazır ölçeklerden biri olmayabilir. */
  days: number;
  undated: boolean;
  order: PeopleOrder;
  /** Kişi, atanmadan yalnız `@` ile anıldığı işlerde de görünür. */
  mentions: boolean;
}
export const START_CHOICE: TeamChoice = { view: 'plan', people: 'me', before: null, days: START_SCALE, undated: false, order: 'most', mentions: true };
const isPeople = (x: unknown): x is People => x === null || x === 'me' || (Array.isArray(x) && x.length <= 5000 && x.every((w) => w === 'none' || Number.isSafeInteger(w)));
/** Saklanan seçim. Tanınmayan alanın yerine ilk açılıştaki geçer. */
export function readChoice(saved: unknown): TeamChoice {
  const c = (typeof saved === 'object' && saved ? saved : {}) as { [K in keyof TeamChoice]?: unknown }, { people, before } = START_CHOICE;
  return {
    view: c.view === 'list' ? 'list' : 'plan', people: isPeople(c.people) ? c.people : people, before: isPeople(c.before) ? c.before : before,
    days: Number.isInteger(c.days) && (c.days as number) >= DAYS_MIN && (c.days as number) <= DAYS_MAX ? (c.days as number) : START_SCALE, undated: c.undated === true,
    order: ORDERS.find(([order]) => order === c.order)?.[0] ?? START_CHOICE.order, mentions: c.mentions !== false,
  };
}

// Görünüm

export interface TeamFilter {
  people: People;
  /** Numara ya da başlıktan arama. */
  text: string;
  /** GitLab etiketi. */
  label: string | null;
  late: boolean;
  /** Son tarihi olmayanlar da görünür. */
  undated: boolean;
  order: PeopleOrder;
  mentions: boolean;
}
export interface TeamLine {
  issue: TeamIssue;
  /** Bu kişiye atanmamış, yalnız `@` ile anılmış. */
  mention: boolean;
}
export interface TeamGroup { who: Who; person: Person | null; lines: TeamLine[]; late: number }
export interface TeamView {
  /** Kişiler menüsünde seçili olanlar, görünen işi olmayan da. “Atanmamış” yalnız görünen işi varsa sondadır. */
  groups: TeamGroup[];
  /** Süzgeçten geçen farklı işler, son tarih sırasıyla. */
  issues: TeamIssue[];
  /** Geciken farklı işler. */
  late: number;
  /** Öbür süzgeçlerden geçen tarihsiz işler. Kutu kapalıyken de sayılır. */
  undated: number;
  /** Kişi başına, kişi seçimi dışındaki süzgeçlerden geçen farklı işler. Sıra buna göredir, kimin seçili olduğu sırayı oynatmaz. */
  counts: ReadonlyMap<Who, number>;
}
/**
 * İşin kimde göründüğü: önce atananlar, `mentions` açıksa sonra anılanlar. Kapalıyken anılan kişinin işi yalnız atandığı kişidedir.
 * Kimse yoksa “Atanmamış”; bu karar kişi süzgecinden önce, bütün işe göre verilir.
 */
export const holders = (i: TeamIssue, mentions: boolean): Who[] => {
  const all = mentions ? [...i.assigned, ...i.mentioned] : i.assigned;
  return all.length ? all : ['none'];
};
/** Kişilerin ekrandaki sırası. Ekip planı ile Kişiler menüsü aynısını kullanır. Eşit sayıda işi olanlar ada göre durur. */
export function inOrder(people: Person[], counts: TeamView['counts'], order: PeopleOrder, me: number | null): Person[] {
  const name = (p: Person) => clean(p.name) || p.username, mine = (p: Person) => Number(order === 'me' && p.id === me), count = (p: Person) => (order === 'name' ? 0 : (counts.get(p.id) ?? 0));
  return people.toSorted((a, b) => mine(b) - mine(a) || count(b) - count(a) || name(a).localeCompare(name(b), 'tr') || a.id - b.id);
}

/** “#47” o işi bulur, henüz yazılırken aynı rakamla başlayanları gösterir. Sözcüklerin hepsi başlıkta aranır. */
function finder(text: string, issues: TeamIssue[]) {
  const words = clean(text).split(' ').filter(Boolean).map((word) => {
    const [, mark, number] = /^(#?)(\d+)$/.exec(word) ?? [], needle = fold(word);
    if (!number) return (i: TeamIssue) => fold(i.title).includes(needle);
    const exact = mark && issues.some((i) => String(i.iid) === number);
    return (i: TeamIssue) => (exact ? String(i.iid) === number : String(i.iid).startsWith(number) || (!mark && i.title.includes(number)));
  });
  return (i: TeamIssue) => words.every((matches) => matches(i));
}

export function teamView(team: Team, filter: TeamFilter, today: Day): TeamView {
  const list = chosen(filter.people, team.me), picked = list && new Set(list), found = finder(filter.text, team.issues), of = (i: TeamIssue) => holders(i, filter.mentions);
  const all = team.issues.filter((i) => (!filter.label || i.labels.includes(filter.label)) && (!filter.late || isLate(i, today)) && found(i)), dated = (i: TeamIssue) => !!i.due || filter.undated;
  const counts = new Map<Who, number>();
  for (const who of all.filter(dated).flatMap(of)) counts.set(who, (counts.get(who) ?? 0) + 1);
  const passing = picked ? all.filter((i) => of(i).some((w) => picked.has(w))) : all, issues = passing.filter(dated).sort(byDue);
  const lines = new Map<Who, TeamLine[]>();
  for (const issue of issues) for (const who of of(issue)) {
    const own = lines.get(who) ?? [];
    own.push({ issue, mention: who !== 'none' && !issue.assigned.includes(who) });
    lines.set(who, own);
  }
  const people = inOrder(visiblePeople(team, list, filter.mentions), counts, filter.order, team.me);
  const everyone: { who: Who; person: Person | null }[] = [...people.map((person) => ({ who: person.id, person })), ...(lines.has('none') ? [{ who: 'none' as const, person: null }] : [])];
  return {
    groups: everyone.filter((g) => !picked || picked.has(g.who)).map((g) => {
      const own = lines.get(g.who) ?? [];
      return { ...g, lines: own, late: own.filter((l) => isLate(l.issue, today)).length };
    }),
    issues, late: issues.filter((i) => isLate(i, today)).length, undated: passing.filter((i) => !i.due).length, counts,
  };
}
/** Görünen işlerdeki GitLab etiketleri, alfabe sırasıyla. */
export const labelsOf = (team: Team) => [...new Set(team.issues.flatMap((i) => i.labels))].sort((a, b) => a.localeCompare(b, 'tr'));

/** Ekibin iş türü etiketi: “S3_Yazılım_Geliştirme” → “Yazılım Geliştirme”. Birkaç taneyse virgülle, yoksa boş. */
export const kindOf = (labels: string[]) => labels.flatMap((l) => /^S3\s*(?:::?|[_\-/ ])\s*(\S.*)$/i.exec(l)?.[1]!.replaceAll('_', ' ').trim() || []).join(', ');

// Adlar

/** Listede yer tutmayan ad: “Ayşe”. Ekipte aynı adla başlayan başkası varsa tam adı, o da aynıysa kullanıcı adı da yazar. */
export function shortName(person: Person, people: Person[]): string {
  const first = (p: Person) => clean(p.name).split(' ')[0]!, others = people.filter((p) => p.id !== person.id);
  if (!clean(person.name)) return `@${person.username}`;
  if (!others.some((p) => fold(first(p)) === fold(first(person)))) return first(person);
  return others.some((p) => fold(clean(p.name)) === fold(clean(person.name))) ? `${clean(person.name)} (@${person.username})` : clean(person.name);
}
export function initials(person: Pick<Person, 'name' | 'username'>): string {
  const words = clean(person.name || person.username).split(' ');
  return [words[0], words.length > 1 ? words.at(-1) : ''].map((w) => [...(w ?? '')][0] ?? '').join('').toLocaleUpperCase('tr-TR');
}
