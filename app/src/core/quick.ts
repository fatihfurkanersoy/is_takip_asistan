import { addDays, diffDays, isDay, makeDay, weekday, weekOf, yearOf, type Day } from './dates.ts';
import { isProductName, labelName } from './match.ts';
import type { Id, IssueLink, Project } from './model.ts';
import { capitalize, clean, escapeRegExp, fold, wordIndex } from './text.ts';

/** Cümlenin tanınan parçası. Her tür formda kendi rengiyle görünür. */
export interface Mark {
  from: number; to: number; kind: 'project' | 'day' | 'time' | 'place' | 'wait' | 'issue';
  /** Yalnız renklenir, başlıkta da kalır. */
  stays?: true;
}
/** Hızlı ekle satırından anlaşılanlar. Boş alan “yazılmamış” demektir, formdaki seçim geçerli kalır. */
export interface Quick {
  title: string;
  kind: 'meeting' | 'wait' | null;
  projectId: Id | null;
  day: Day | null; week: Day | null; due: Day | null;
  start: number | null; duration: number | null; place: string | null; link: IssueLink | null;
  /** Tanınan parçaların özgün metindeki yeri, soldan sağa. */
  marks: Mark[];
}
/** Etiketleri, kullanıcının o projeye eşlediği GitLab adlarıdır. */
type Place = Pick<Project, 'id' | 'name'> & Partial<Pick<Project, 'labels'>>;

// Desenler fold() sonrası metne göredir: küçük harf, Türkçe işaretsiz.
const START = '(?<![\\p{L}\\p{N}.,:/#])', END = '(?![\\p{L}\\p{N}])';
const AP = "['’]", LOC = '(?:[dt][ae])';
const DAY_NAMES = ['pazartesi', 'sali', 'carsamba', 'persembe', 'cuma', 'cumartesi', 'pazar'];
const MONTH_STEMS = ['oca[kg]', 'subat', 'mart', 'nisan', 'mayis', 'haziran', 'temmuz', 'agustos', 'eylul', 'ekim', 'kasim', 'arali[kg]'];
const NEXT_WEEK = '(?:haftaya|gelecek hafta|onumuzdeki hafta)';
/** Yaklaşma ve bulunma ekleri: cumaya, yarına, 24 Aralık’a, salıda. */
const SUFFIX = `(?:${AP}?(?:[yn]?[aei]|[dt][ae]))?`;
const DAY = [
  '(?<rel>bugun|yarin|obur ?gun)',
  `(?:(?<next>${NEXT_WEEK}) )?(?<name>pazartesi|sali|carsamba|persembe|cumartesi|cuma|pazar)(?<named> gunu(?:n[ae])?|${SUFFIX})`,
  `(?<date>\\d{1,2}) (?<month>${MONTH_STEMS.join('|')})(?: (?<year>\\d{4}))?`,
  '(?<d>\\d{1,2})[./](?<m>\\d{1,2})[./](?<y>\\d{4})',
  '(?<ds>\\d{1,2})/(?<ms>\\d{1,2})',
].join('|');
const re = (source: string) => new RegExp(source, 'u');

const TIME_RANGE = re(`${START}(?:saat )?(\\d{1,2})[:.](\\d{2}) ?[-–—] ?(\\d{1,2})[:.](\\d{2})(?:${AP}?${LOC})?${END}`);
const TIME_EXACT = re(`${START}(?:saat )?(\\d{1,2}):(\\d{2})(?: ?${AP}?${LOC})?${END}`);
const TIME_SPOKEN = re(`(?<!\\d ?)${START}saat (\\d{1,2})(?:[.:](\\d{2})|(?<half> bucuk))?(?: ?${AP}?${LOC})?${END}(?![.,:]\\d)`);
const TIME_SUFFIX = re(`${START}(\\d{1,2})(?:[.:](\\d{2})${AP}${LOC}|${AP}${LOC}|(?<half> bucuk)${LOC})${END}`);
const NUMBER = '(\\d+(?:[.,]\\d+)?|yarim|bir bucuk|bir|iki|uc)';
const HOURS = re(`${START}${NUMBER} ?(?:saat|sa)(?: (\\d{1,2}) ?(?:dakika|dk))?(?:lik)?${END}`);
const MINUTES = re(`${START}(\\d{1,3}) ?(?:dakika|dak|dk)(?:lik)?${END}`);
/** Toplantıda yılsız ya da iki haneli yılla yazılan tarih: 24.12, 24.12.26. Görevde “24.12 mm” ölçü olabilir, orada aranmaz. */
const DAY_SHORT = re(`${START}(?<ds>\\d{1,2})[./](?<ms>\\d{1,2})(?:[./](?<yy>\\d{2}))?(?:${AP}[dt][ae])?${END}(?![.,:]\\d)`);
/** Açıkça yazılan konum: “@Toplantı odası”, “yer: 2. kat”. Virgüle ya da tanınan başka bir parçaya kadar sürer. */
const PLACE_TAG = new RegExp(
  '(?<=^|[\\s\\u0000])(?:@ ?|(?:yeri?|konumu?) ?: ?)(?:["“](?<quoted>[^"”\\u0000]+)["”]|(?<open>[^\\s,;\\u0000][^,;\\u0000]*))', 'du');
const ROOMS = '(?:oda|salon|bina|ofis|laboratuvar|lab|hangar|atolye|kantin|kafeterya|fabrika|saha|merkez|sube|kutuphane)';
const APPS = '(?:zoom|(?:microsoft )?teams|(?:google )?meet|webex|skype|jitsi|discord|slack|rocket\\.?chat)';
/** Cümle içinde söylenen konum: “toplantı odasında”, “3. katta”, “Zoom’da”. */
const PLACE_SPOKEN = new RegExp(`${START}(?:${[
  `(?<room>(?:\\d{1,2}\\. ?kat )?[\\p{L}\\p{N}.-]+ (?:${ROOMS}|kat|blog)s?[iu])n[dt][ae]`,
  `(?<spot>\\d{1,2}\\. ?kat|[\\p{L}\\d]{1,3} blok|${ROOMS})${AP}?[dt][ae]`,
  `(?<app>${APPS})(?:${AP}?[dt][ae]n?| uzerinden)`,
].join('|')})${END}`, 'du');
/** Başlığın önüne yazılan konumun bittiği yer: “2. kat toplantı odası Haftalık durum”. */
const PLACE_HEAD = re(`^(?:\\S+ ){0,3}?(?:${ROOMS}|kat|blo[kg])(?:s?[iu])?(?: \\d{1,3})?${END}`);
const ISSUE = /(?<=^|\s)(?:https?:\/\/\S+\/-\/(?:issues|work_items)\/\d+\S*|#\d+)(?=\s|$)/u;
const WAIT_START = /^\s*bekle(?:yen)?\s*:\s*/u;
const WAIT_END = /\s+(?:bekliyorum|bekliyoruz|bekleniyor)[.!]?\s*$/u;
const WORD_NUMBERS: Record<string, number> = { yarim: 0.5, bir: 1, 'bir bucuk': 1.5, iki: 2, uc: 3 };

function resolveDay(g: Record<string, string | undefined>, today: Day): Day | null {
  if (g.rel) return addDays(today, g.rel === 'bugun' ? 0 : g.rel === 'yarin' ? 1 : 2);
  if (g.name) {
    const i = DAY_NAMES.indexOf(g.name);
    return g.next ? addDays(weekOf(today), 7 + i) : addDays(today, (i - weekday(today) + 7) % 7);
  }
  const month = g.month ? MONTH_STEMS.findIndex((m) => new RegExp(`^${m}$`).test(g.month!)) + 1 : Number(g.m ?? g.ms);
  const date = Number(g.date ?? g.d ?? g.ds), year = Number(g.year ?? g.y ?? (g.yy ? '20' + g.yy : yearOf(today)));
  let day = makeDay(year, month, date);
  if (!isDay(day)) return null;
  // Yıl yazılmadıysa epey geride kalan tarih gelecek yıla aittir.
  if (!g.year && !g.y && !g.yy && diffDays(day, today) > 60) day = makeDay(year + 1, month, date);
  return isDay(day) ? day : null;
}

export interface QuickContext {
  today: Day; projects: readonly Place[];
  /** Daha önce yazılmış konumlar, işaretsiz de tanınır. */
  places?: readonly string[];
  /** Kullanıcı türü elle seçtiyse toplantı olup olmadığı. */
  meeting?: boolean;
  /** Yazılan adresin ya da “#31”in GitLab işi. Bulunamazsa cümlede kalır. */
  issue?(text: string): IssueLink | null;
}
export function parseQuick(text: string, ctx: QuickContext): Quick {
  const q: Quick = {
    title: '', kind: null, projectId: null, day: null, week: null, due: null, start: null, duration: null, place: null, link: null, marks: [],
  };
  const literal = /^\s*["“](.+)["”]\s*$/u.exec(text);
  if (literal) return { ...q, title: clean(literal[1]!) };
  // Tanınan parça aynı uzunlukta boşlukla örtülür: yerler kaymaz, ikinci kez tanınmaz.
  let rest = fold(text.replace(/\s/g, ' '));
  const cover = (from: number, to: number, kind: Mark['kind']) => {
    q.marks.push({ from, to, kind });
    rest = rest.slice(0, from) + '\u0000'.repeat(to - from) + rest.slice(to);
  };
  const take = (m: RegExpExecArray, kind: Mark['kind']) => {
    const from = m.index + m[0].length - m[0].trimStart().length;
    cover(from, from + m[0].trim().length, kind);
  };

  const wait = WAIT_START.exec(rest) ?? WAIT_END.exec(rest);
  if (wait) {
    q.kind = 'wait';
    take(wait, 'wait');
  }

  const issue = ISSUE.exec(rest);
  if (issue && (q.link = ctx.issue?.(text.slice(issue.index, issue.index + issue[0].length)) ?? null)) take(issue, 'issue');

  // Projeye eşlenen GitLab adı da onu söyler. Uzun ad önce aranır: “Motor ECU” yazan “Motor” dememiştir.
  const mapped = ctx.projects.flatMap(({ id, labels }) => (labels ?? []).map((l) => ({ id, name: labelName(l) })).filter((x) => isProductName(x.name)));
  const longest = (all: { id: Id; name: string }[]) => all.sort((a, b) => b.name.length - a.name.length), own = longest(ctx.projects.map(({ id, name }) => ({ id, name }))), projects = longest([...own, ...mapped]);
  const tag = /(?<=^|\s)#([\p{L}\p{N}_-]+)/u.exec(rest);
  if (tag) {
    const key = tag[1]!.replace(/[_-]/g, ' ');
    const hit = projects.find((p) => fold(p.name).replaceAll(' ', '') === key.replaceAll(' ', ''))
      ?? own.find((p) => fold(p.name).split(' ').some((w) => w.startsWith(key)));
    if (hit) {
      q.projectId = hit.id;
      take(tag, 'project');
    }
  }
  const prefix = /^\s*([^:—–]{2,60}?)\s*(?::|—|–|\s-\s)\s*(?=\S)/u.exec(rest);
  const named = prefix && projects.find((p) => fold(p.name) === prefix[1]!.trim());
  if (named) {
    q.projectId ??= named.id;
    take(prefix, 'project');
  }
  const inside = q.projectId ? undefined : projects.find((p) => wordIndex(text, p.name) >= 0);
  if (inside) q.projectId = inside.id;

  readTime();
  readDays();
  if (q.start !== null) {
    q.kind = 'meeting';
    readDuration();
    if (!q.day && q.week) q.day = addDays(ctx.today, 7);
    q.week = null;
  }
  if (isMeeting()) readPlace();
  if (inside) {
    const from = wordIndex(text, inside.name), to = from + inside.name.length;
    if (!q.marks.some((m) => m.from < to && from < m.to)) q.marks.push({ from, to, kind: 'project', stays: true });
  }

  q.marks.sort((a, b) => a.from - b.from);
  const taken = q.marks.filter((m) => !m.stays);
  let title = '', at = 0;
  for (const m of taken) {
    title += text.slice(at, m.from) + ' ';
    at = m.to;
  }
  title = clean(title + text.slice(at)).replace(/^[\s,;:–—-]+|[\s,;:–—-]+$/gu, '').replace(/\s+([,.;:])/g, '$1');
  q.title = taken.length ? capitalize(title) : title;
  return q;

  function isMeeting() {
    return ctx.meeting ?? q.start !== null;
  }

  function readTime() {
    const range = TIME_RANGE.exec(rest);
    if (range) {
      const from = minutes(range[1], range[2]), to = minutes(range[3], range[4]);
      if (from !== null && to !== null && to > from) {
        q.start = from;
        q.duration = to - from;
        return take(range, 'time');
      }
    }
    for (const pattern of [TIME_EXACT, TIME_SPOKEN, TIME_SUFFIX]) {
      const m = pattern.exec(rest);
      if (!m) continue;
      let start = minutes(m[1], m.groups?.half ? '30' : (m[2] ?? '00'));
      if (start === null) continue;
      // “saat 3’te” günlük dilde öğleden sonradır.
      if (!m[2] && start >= 60 && start < 7 * 60 && !m[1]!.startsWith('0')) start += 12 * 60;
      q.start = start;
      return take(m, 'time');
    }
  }

  function readDays() {
    const due = re(`${START}(?:(?:${DAY})(?:${SUFFIX}) kadar|(?:son gun|teslim):? (?:${DAY.replaceAll('?<', '?<x')})(?:${SUFFIX}))${END}`).exec(rest);
    if (due) {
      const groups = Object.fromEntries(Object.entries(due.groups!).map(([k, v]) => [k.replace(/^x/, ''), v] as const).filter(([, v]) => v));
      const day = resolveDay(groups, ctx.today);
      if (day) {
        q.due = day;
        take(due, 'day');
      }
    }
    const byNextWeek = re(`${START}${NEXT_WEEK} kadar${END}`).exec(rest);
    if (!q.due && byNextWeek) {
      q.due = addDays(ctx.today, 7);
      take(byNextWeek, 'day');
    }
    for (const m of rest.matchAll(new RegExp(`${START}(?:${DAY})(?:${SUFFIX})${END}`, 'gu'))) {
      const g = m.groups!;
      // “Pazar araştırması” gün değildir: tek başına “pazar” için ek, “günü”, “haftaya” ya da saat gerekir.
      if (g.name === 'pazar' && !g.named && !g.next && q.start === null) continue;
      const day = resolveDay(g, ctx.today);
      if (!day) continue;
      q.day = day;
      return take(m as unknown as RegExpExecArray, 'day');
    }
    const short = isMeeting() ? DAY_SHORT.exec(rest) : null, day = short && resolveDay(short.groups!, ctx.today);
    if (day) {
      q.day = day;
      return take(short, 'day');
    }
    const week = re(`${START}${NEXT_WEEK}${END}`).exec(rest);
    if (week) {
      q.week = addDays(weekOf(ctx.today), 7);
      take(week, 'day');
    }
  }

  function readDuration() {
    if (q.duration !== null) return;
    const h = HOURS.exec(rest);
    if (h) {
      const hours = WORD_NUMBERS[h[1]!] ?? Number(h[1]!.replace(',', '.'));
      const total = Math.round(hours * 60) + Number(h[2] ?? 0);
      if (total >= 5 && total <= 1440) {
        q.duration = total;
        return take(h, 'time');
      }
    }
    const m = MINUTES.exec(rest);
    if (m && Number(m[1]) >= 5) {
      q.duration = Number(m[1]);
      take(m, 'time');
    }
  }

  function readPlace() {
    const tag = PLACE_TAG.exec(rest);
    if (tag) {
      const { quoted, open } = tag.indices!.groups!, [from, to] = (quoted ?? open)!;
      const run = rest.slice(from, to).trimEnd(), others = rest.slice(0, tag.index) + rest.slice(to);
      // Konum başlığın önüne yazıldıysa cümlenin kalanını yutmasın.
      const end = quoted || /[\p{L}\p{N}]/u.test(others) ? run.length : placeHead(run);
      q.place = capitalize(clean(text.slice(from, from + end), 120));
      return cover(tag.index, quoted ? tag.index + tag[0].length : from + end, 'place');
    }
    for (const place of [...(ctx.places ?? [])].sort((a, b) => b.length - a.length)) {
      const m = re(`${START}${escapeRegExp(fold(place))}(?:${AP}?n?[dt][ae])?${END}`).exec(rest);
      if (!m) continue;
      q.place = place;
      return take(m, 'place');
    }
    const m = PLACE_SPOKEN.exec(rest);
    if (!m) return;
    const [from, to] = Object.values(m.indices!.groups!).find(Boolean)!;
    q.place = capitalize(text.slice(from, to));
    take(m, 'place');
  }
  function placeHead(run: string) {
    const known = (ctx.places ?? []).filter((p) => re(`^${escapeRegExp(fold(p))}${END}`).test(run)).map((p) => p.length);
    return known.length ? Math.max(...known) : (PLACE_HEAD.exec(run) ?? /^\S+/.exec(run))![0].length;
  }
}

function minutes(h: string | undefined, m: string | undefined) {
  const hour = Number(h), minute = Number(m);
  return hour < 24 && minute < 60 ? hour * 60 + minute : null;
}
