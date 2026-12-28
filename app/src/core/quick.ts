import { addDays, type Day } from './dates.ts';
import { isProductName, labelName } from './match.ts';
import type { Id, IssueLink, Project } from './model.ts';
import { quickTime } from './quick-time.ts';
import { capitalize, clean, escapeRegExp, fold, wordIndex } from './text.ts';
import { AP, blank, capsIn, E as END, quotesIn } from './turkish.ts';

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

// Desenler fold() sonrası metne göredir: küçük harf, Türkçe işaretsiz. Günü ve saati `quick-time.ts` seçer.
const START = '(?<![\\p{L}\\p{N}.,:/#])';
const re = (source: string) => new RegExp(source, 'u');
/** Cümlenin sonundaki zaman çıkınca geride kalan bağlaç: “toplantı için yarın 14:00”. */
const LEFT_OVER = /(?: (?:icin|ve|ile|veya|ya da))+$/;
const NUMBER = '(\\d+(?:[.,]\\d+)?|yarim|bir bucuk|bir|iki|uc)';
const HOURS = re(`${START}${NUMBER} ?(?:saat|sa)(?: (\\d{1,2}) ?(?:dakika|dk))?(?:lik)?${END}`);
const MINUTES = re(`${START}(\\d{1,3}) ?(?:dakika|dak|dk)(?:lik)?${END}`);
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

  // Tırnak içindeki söz ve “DA” gibi büyük yazılmış ad zaman anlatmaz.
  const { cuts, ...time } = quickTime(blank(rest, [...quotesIn(rest), ...capsIn(text)], '\u0001'), ctx.today, ctx.meeting);
  Object.assign(q, time);
  for (const c of cuts) if (c.stays) q.marks.push(c); else cover(c.from, c.to, c.kind);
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
  const last = taken.at(-1), tidy = (x: string) => clean(x).replace(/^[\s,;:–—-]+|[\s,;:–—-]+$/gu, '').replace(/\s+([,.;:])/g, '$1');
  title = tidy(title + text.slice(at));
  // Cümlenin sonundaki zaman çıkınca “Toplantı için” kalmasın.
  if (last && !/[\p{L}\p{N}]/u.test(text.slice(last.to))) title = tidy(title.slice(0, title.length - (LEFT_OVER.exec(fold(title))?.[0].length ?? 0)));
  q.title = taken.length ? capitalize(title) : title;
  return q;

  function isMeeting() {
    return ctx.meeting ?? q.start !== null;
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
