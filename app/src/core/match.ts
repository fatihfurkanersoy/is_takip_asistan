// Günlükte yazılan çalışmaya hangi GitLab işinin uyduğunu yerelde arar. Ağa çıkmaz, kayıtlara dokunmaz.
// Ekipten bir iş ancak aynı bileşen ile aynı özel çalışma birlikte geçiyorsa aday olur; ortak etiket ya da genel sözcük yetmez (K31, A24).
import type { Pref } from './ai-memory.ts';
import { LIMITS } from './assist-limits.ts';
import { splitTitle } from './gitlab.ts';
import type { Id, Project, WorkLink } from './model.ts';
import { clean, fold } from './text.ts';

/** İşin kullanıcıyla bağı: atanmış, `@` ile anılmış, bir görevine bağlı ya da hiçbiri. */
export type Tie = 'assigned' | 'mentioned' | 'linked' | 'team';
export interface PoolIssue {
  iid: number; title: string; link: WorkLink; labels: string[]; tie: Tie;
  /** Atananlar. */
  people: { username: string; name: string }[];
  /** Kapalı ya da tamamlanmış (K33). Aday olmaz, elle aramada görünür. */
  done: boolean;
  /** GitLab’daki son değişiklik. Bilinmiyorsa sıfır. */
  at: number;
  /** Başlığının önündeki ada ya da etiketine göre kullanıcının projesi. */
  projectId: Id | null;
}

// Etiket grupları

export const GROUPS = ['S1', 'S2', 'S3'] as const;
export type Group = (typeof GROUPS)[number];
/** Üç grup birbirinden bağımsızdır, birini değiştirmek öbürlerini etkilemez. */
export type Labels = Record<Group, string | null>;
export const noLabels = (): Labels => ({ S1: null, S2: null, S3: null });
/** “S3::Yazılım”, “S3_Yazılım” ve “S3 - Yazılım” aynı gruptadır. */
const grouped = (label: string) => /^S([123])\s*(?:::?|[_\-/ ])\s*(\S.*)$/i.exec(label);
export const groupOf = (label: string): Group | null => {
  const n = grouped(label)?.[1];
  return n ? (`S${n}` as Group) : null;
};
/** Etiketin grubu yazılmadan okunan adı. */
export const labelName = (label: string) => (grouped(label)?.[2] ?? label).replaceAll('_', ' ').trim();
/** Projenin işlerinde geçen etiketler, gruplarına göre. Sık kullanılan önce gelir. */
export function groupLabels(issues: Pick<PoolIssue, 'labels'>[]): Record<Group, string[]> {
  const count = new Map<string, number>();
  for (const { labels } of issues) for (const l of new Set(labels)) if (groupOf(l)) count.set(l, (count.get(l) ?? 0) + 1);
  const all = [...count].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'tr')).map(([l]) => l);
  return { S1: all.filter((l) => groupOf(l) === 'S1'), S2: all.filter((l) => groupOf(l) === 'S2'), S3: all.filter((l) => groupOf(l) === 'S3') };
}

// Metin

/** Eşdeğer metinler aynı kalır: boşluk, tek tip harf dizisi ve sondaki nokta. Büyük küçük harf ve Türkçe işaretler durur. */
export const normalText = (text: string) => clean(text.normalize('NFC')).replace(/[\s.,;:!?…]+$/u, '');
/** Tek harf, sayı ve noktalama öneri aratmaz. */
export const isMeaningful = (text: string) => (normalText(text).match(/\p{L}/gu)?.length ?? 0) >= 3;

/** Metinde açıkça yazılan iş: “#142”, “ekip/isler#142” ya da işin adresi. `parseIssue` bunu bağlantıya çevirir. */
export function issueIn(text: string): string | null {
  const address = /(?:https?:\/\/)?[^\s<>"“”()]+\/-\/(?:issues|work_items)\/\d+/i.exec(text)?.[0];
  return address ?? /(?<![\p{L}\p{N}/#.-])(?:[\w.-]+(?:\/[\w.-]+)+)?#\d{1,9}(?![\p{L}\p{N}])/u.exec(text)?.[0] ?? null;
}

/** Öneri aranacak kadar yazılmış mı? Tek başına “#142” de yeter. */
export const isAskable = (text: string) => isMeaningful(text) || issueIn(text) !== null;

export interface Word { raw: string; key: string; code: boolean }
const PIECE = /[\p{L}\p{N}]+(?:[-_/.][\p{L}\p{N}]+)*/gu;
/** Yazıldığı gibi parçalar: “ECU’nun” ECU, “RS-485” tek parçadır. `joinedKey` aynı kodun başka yazılışını tanır: “rs485”. */
export const piecesOf = (text: string): string[] => text.normalize('NFC').replace(/(?<=[\p{L}\p{N}])['’]\p{L}+/gu, '').match(PIECE) ?? [];
export const joinedKey = (piece: string) => fold(piece.replace(/[-_/.]/g, ''));
/** Sözcükler. “ECU’nun” ECU’dur, “RS-485” tek koddur. Kısaltma ve rakamlı ad kod sayılır. */
export function wordsOf(text: string): Word[] {
  const pieces = piecesOf(text);
  // Tamamı büyük harfle yazılan metinde uzun sözcükler kısaltma değildir.
  const shouting = pieces.length > 1 && !pieces.some((p) => /\p{Ll}/u.test(p));
  const isCode = (s: string) => /\p{L}/u.test(s) && (/\p{N}/u.test(s) || (/^\p{Lu}{2,}$/u.test(s) && (!shouting || s.length <= 4)));
  const out: Word[] = [];
  const add = (raw: string) => {
    const code = isCode(raw), key = fold(raw);
    if (/\p{L}/u.test(raw) && (code || key.length > 2)) out.push({ raw, key, code });
  };
  for (const piece of pieces) {
    const parts = piece.split(/[-_/.]/), joined = parts.join('');
    if (parts.length > 1 && joined.length <= 12 && isCode(joined) && parts.some((p) => p.length < 4)) add(joined);
    else parts.forEach(add);
  }
  return out;
}

const STOP = new Set(fold(`ve ile için bir bu şu ama veya gibi daha çok her hem nasıl sonra önce kadar göre ara son ilk tek yeni eski tüm bazı diğer aynı başka üzerinde üzerine altında içinde hakkında
  ilgili olarak olan olanlar var yok bugün dün yarın sabah akşam gün günü hafta ay saat dakika ettim ettik etti edildi aldım aldık alındı verdim verdik verildi oldu yazdım yazdık yazıldı baktım baktık
  bakıldı geçtim geçtik girdim girdik katıldım katıldık konuştum konuştuk görüştüm görüştük the and for with from not`).split(/\s+/));
/** İki işin aynı olduğunu göstermeyen sözcüklerin başları. */
const GENERIC = fold(`toplantı görüşme geliştir çalış kontrol test dene düzelt düzen hata sorun güncel incele iyileş proje görev issue rapor doküman belge yazılım donanım destek analiz araştır hazır tamam
  devam başla bitir bitti eklen ekled yapıl yaptı yapma oluştur uygula sağla kullan değiş takip plan haftalık günlük aylık sürüm versiyon sistem modül genel`).split(/\s+/);
const isGeneric = ({ key }: Word) => STOP.has(key) || GENERIC.some((g) => key.startsWith(g));

const SUFFIX = /^(?:[yns]?[iuae]|n?[iu]n|n?[dt][ae]n?|y?l[ae]|l[ae]r\w{0,8}|[yns]\w{1,3})?$/;
const SOFT: Record<string, string> = { k: 'g', t: 'd', p: 'b' };
/** Ekleri saymadan aynı sözcük mü? “kaydı” ile “kayıt”, “ayarları” ile “ayarı” aynıdır, “mesai” ile “mesaj” değildir. */
export function sameWord(a: Word, b: Word): boolean {
  if (a.key === b.key) return true;
  const [s, l] = a.key.length <= b.key.length ? [a, b] : [b, a], short = s.key, long = l.key;
  if (l.code) return false;
  if (s.code) return long.startsWith(short) && SUFFIX.test(long.slice(short.length));
  let n = 0;
  while (n < short.length && short[n] === long[n]) n++;
  if (n === short.length) return n > 4 || SUFFIX.test(long.slice(n));
  return n > 6 || (n > 5 && n === short.length - 1) || (n > 3 && SUFFIX.test(short.slice(n)) && SUFFIX.test(long.slice(n)))
    || (n > 2 && n === short.length - 1 && SOFT[short[n]!] === long[n] && SUFFIX.test(long.slice(n + 1))) || dropped(short, long) || dropped(long, short);
}
/** “kayıt” → “kaydı”, “metin” → “metni”: ek gelince son hecenin ünlüsü düşer. */
function dropped(plain: string, other: string) {
  const [, head, end] = /^(\w+[^aeiou])[iu]([^aeiou])$/.exec(plain) ?? [];
  return !!head && head.length > 2 && [end!, SOFT[end!]].some((e) => e && other.startsWith(head + e) && /^[iu]/.test(other.slice(head.length + 1)));
}
const has = (words: Word[], w: Word) => words.some((x) => sameWord(x, w));
/** Metnin konusunu söyleyen sözcükler, yinelenmeden. */
export function keywords(text: string): Word[] {
  const out: Word[] = [];
  for (const w of wordsOf(text)) if (!isGeneric(w) && !has(out, w)) out.push(w);
  return out;
}

// Sıralama

export interface Pool {
  /** Sunucu, proje ve hesap. Başka hesabın bilgisi karışmaz. */
  scope: string;
  issues: PoolIssue[];
  /** Projenin son okunduğu an. Yalnız kişisel işler biliniyorsa null. */
  at: number | null;
}
export interface Ranked {
  issue: PoolIssue; score: number;
  /** Başlığın, metinde de geçen bölümü. */
  cover: number;
  /** Metinde ve başlıkta ortak, genel olmayan en az bir sözcük var. */
  near: boolean;
  /** Aynı bileşen ile aynı özel çalışma birlikte geçiyor. Ekip işi bundan azıyla önerilmez. */
  strong: boolean;
  /** Kullanıcı bu sözcükler için bu işi daha önce onaylamış. */
  known: boolean;
}
interface About { projects: readonly Project[]; projectId: Id | null; prefs: readonly Pref[] }

const OWN: Record<Tie, boolean> = { assigned: true, mentioned: true, linked: true, team: false };
export const TIE_NAMES: Record<Tie, string> = { assigned: 'Sana atanmış', mentioned: 'Seni etiketliyor', linked: 'Görevine bağlı', team: 'Ekip işi' };
export const isOwn = (i: Pick<PoolIssue, 'tie'>) => OWN[i.tie];
const stem = (w: Word) => w.key.slice(0, 5);

/** Açık işler, metne en çok uyan önce. Metinle ortak yanı olmayanlar da sondadır. */
export function rank(text: string, pool: Pool, { projects, projectId, prefs }: About): Ranked[] {
  const typed = wordsOf(text), topic = keywords(text), open = pool.issues.filter((i) => !i.done), people = fold(text);
  const titles = open.map((i) => keywords(i.title)), count = new Map<string, number>();
  for (const t of titles) for (const s of new Set(t.map(stem))) count.set(s, (count.get(s) ?? 0) + 1);
  const often = (w: Word) => open.length >= 6 && count.get(stem(w))! >= open.length * 0.3;
  const names = projects.flatMap((p) => [p.name, ...p.labels]).map(wordsOf).filter((n) => n.length);
  const weight = (w: Word) => Math.min(2, Math.log2(1 + open.length / count.get(stem(w))!)) * (w.code ? 1.3 : 1);
  const isMet = (w: Word) => has(typed, w);

  return open.map((issue, i): Ranked => {
    const title = titles[i]!, own = isOwn(issue), whole = wordsOf(issue.title);
    // Ürün: başlığın önündeki ad, kullanıcının bir projesi ya da başlıkların çoğunda geçen sözcük. Bileşeni söyler, yapılan işi söylemez.
    const products = [wordsOf(splitTitle(issue.title).prefix ?? ''), ...names.filter((n) => n.every((w) => whole.some((x) => x.key === w.key)))].filter((n) => n.length);
    const isProduct = (w: Word) => often(w) || products.some((n) => has(n, w));
    let all = 0, met = 0, special = 0, product = products.some((n) => n.every(isMet));
    for (const w of title) {
      const same = isProduct(w), n = weight(w) * (same ? 0.5 : 1), found = isMet(w);
      // Kullanıcı kendi işini yazarken ürünü söylemeyebilir.
      if (found || !same || !own) all += n;
      if (!found) continue;
      met += n;
      if (!same) special++;
      else if (often(w)) product = true;
    }
    const cover = all ? met / all : 0, plain = whole.filter((w) => !STOP.has(w.key));
    const known = prefs.some((p) => p.kind === 'issue' && p.iid === issue.iid && (p.terms.length > 1 || p.uses > 1 || p.pinned) && p.terms.every((t) => wordsOf(t).every(isMet)));
    const extra = (known ? 3 : 0) + (projectId && issue.projectId ? (projectId === issue.projectId ? 0.4 : -0.6) : 0)
      + (issue.people.some((p) => people.includes(`@${fold(p.username)}`) || topic.some((w) => w.key === fold(p.name.split(' ')[0]!))) ? 0.4 : 0)
      + (issue.labels.some((l) => !groupOf(l) && keywords(l).some(isMet)) ? 0.3 : 0);
    return {
      issue, cover, known, near: special > 0 || known || (product && topic.length === 1) || (plain.length > 1 && plain.every(isMet)),
      strong: special > 0 && special + Number(product) > 1 && (special > 2 || cover >= (own ? 0.5 : 0.6)),
      score: met * (own ? 1.3 : 1) + (met || known ? extra : 0),
    };
  }).sort((a, b) => b.score - a.score || Number(isOwn(b.issue)) - Number(isOwn(a.issue)) || b.issue.at - a.issue.at || b.issue.iid - a.issue.iid);
}

/** Modele sormadan söylenebilecek tek iş. Yakın ikinci bir iş varsa seçim yapılmaz. */
export function clearMatch(text: string, ranked: Ranked[]): Ranked | null {
  const [known, ...others] = ranked.filter((r) => r.known);
  if (known) return others.length || ranked.some((r) => r !== known && r.strong && r.cover > known.cover) ? null : known;
  const best = ranked[0], second = ranked[1];
  if (!best?.strong || best.cover < (isOwn(best.issue) ? 0.7 : 0.85)) return null;
  if (second && second.near && second.score > best.score * 0.7) return null;
  // Metin başka bir işi de anlatıyorsa tek başına bu iş açık sayılmaz.
  const topic = keywords(text), title = wordsOf(best.issue.title);
  return topic.filter((w) => has(title, w)).length >= topic.length * 0.6 ? best : null;
}
/** Modele gidecek en çok on beş aday: kullanıcının işleri önce. Ekip işi ancak güçlü kanıtla katılır. */
export function shortlist(ranked: Ranked[], most: number = LIMITS.candidates): Ranked[] {
  const own = ranked.filter((r) => isOwn(r.issue)), team = ranked.filter((r) => !isOwn(r.issue) && r.strong);
  const near = own.filter((r) => r.near), rest = own.filter((r) => !r.near).sort((a, b) => b.issue.at - a.issue.at), kept = most - Math.min(5, team.length);
  return [...near.slice(0, kept), ...team, ...near.slice(kept), ...rest].slice(0, most);
}

/** Başlığın önündeki ad, ayracıyla birlikte: “XXX | ”, “XXX — ”, “[XXX] ”. */
export const leadOf = (title: string): string | null => /^\[[^\]]{1,40}\]\s*/.exec(title)?.[0] ?? /^.{1,40}?(?:\s[—–|-]\s|:\s)/.exec(title)?.[0] ?? null;
/** Yapılan işi yazmayan başlık: boş, yalnız “KTR |”, “[KTR]”, “KTR:” ya da projenin adı. */
export function isPartial(title: string, project = ''): boolean {
  const name = title.trim(), rest = name.slice(leadOf(`${name} `)?.length ?? 0);
  return !rest.replace(/\[[^\]]*\]/g, '').trim() || /(?:\||\s[—–-])$/.test(rest) || fold(name) === fold(project);
}
/** Projenin işlerinde en çok kullanılan başlangıç. Yoksa projenin adından kurulur. */
export function usualLead(pool: Pool, project: Pick<Project, 'id' | 'name'> | null): string {
  if (!project) return '';
  const count = new Map<string, number>();
  for (const i of pool.issues) {
    const lead = i.projectId === project.id ? leadOf(i.title) : null;
    if (lead) count.set(lead, (count.get(lead) ?? 0) + 1);
  }
  return [...count].sort((a, b) => b[1] - a[1])[0]?.[0] ?? `${project.name} | `;
}

/** Elle arama: numara ya da sözcükler. Boşsa sıra değişmez. Kapalı işler sonda durur. */
export function searchIssues(text: string, issues: PoolIssue[]): PoolIssue[] {
  const parts = fold(clean(text)).split(' ').filter(Boolean), number = /^#?(\d+)$/.exec(clean(text))?.[1];
  const found = issues.filter((i) => (number ? String(i.iid).startsWith(number) || i.title.includes(number)
    : parts.every((p) => fold(`${i.title} ${i.labels.join(' ')} ${i.people.map((x) => `@${x.username} ${x.name}`).join(' ')}`).includes(p))));
  const exact = (i: PoolIssue) => Number(String(i.iid) === number);
  return found.sort((a, b) => exact(b) - exact(a) || Number(a.done) - Number(b.done) || (parts.length ? Number(isOwn(b)) - Number(isOwn(a)) : 0));
}
