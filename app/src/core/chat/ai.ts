// Yapay zekâya bir konuşma nasıl sorulur ve yanıtından ne kabul edilir? Model yalnız adları, özeti ve atlanan işi iyileştirir.
// Tarih, saat, kişi ve karar mesajların kendisinden okunur (read.ts). Kaynağı, saati ya da sahibi tutmayan yanıt kullanılmaz.
import { systemOf, type PromptBook } from '../ai-prompts.ts';
import { grounded } from '../brief.ts';
import { clock, dayAt, dayName, fmtDay, isDay, minutesAt, parseClock, type Day } from '../dates.ts';
import { clean, fold } from '../text.ts';
import { isUnwanted } from '../unwanted.ts';
import { isFree, readTopic, takesOn, titleFrom, upper } from './read.ts';
import type { Action, Post, Reading, RoomKind, When } from './types.ts';
import { whens } from './when.ts';

export interface AskedTopic {
  me: string; kind: RoomKind; now: number; names: (id: string) => string;
  /** Kanalın görünen adı ve kullanıcının yazdığı amacı. */
  place: string; purpose: string | null;
  /** Var olan Chat başlıklarının adları. */
  heads: readonly string[];
}
export interface ChatQuestion { system: string; user: string; schema: object }
/** Bir soruya giren mesajların en uzun toplamı ve tek mesajdan giden en uzun bölüm. */
const PART = 7000, LONG = 1500, ME = 'BEN', EVERYONE = 'herkes';

/** Uzun konuşmada ana mesaj, kuralların dayandığı mesajlar ve en yeniler gider. Sıra bozulmaz. */
export function partOf(posts: readonly Post[], rule: Reading, most = PART): Post[] {
  // Uzun mesajın yalnız başı gider, yer de o kadar sayılır. Yoksa yapıştırılmış uzun bir metin bütün yanıtları dışarıda bırakırdı.
  const size = (p: Post) => Math.min(p.text.length, LONG) + p.files.reduce((n, f) => n + f.name.length, 0) + 60;
  if (posts.reduce((n, p) => n + size(p), 0) <= most) return [...posts];
  const first = new Set([posts[0]!.id, ...rule.actions.flatMap((a) => a.sources)]), keep = new Set<string>();
  let left = most;
  for (const p of [...posts.filter((x) => first.has(x.id)), ...posts.toReversed()]) {
    if (keep.has(p.id)) continue;
    // Yer kalmadıysa eskiye doğru gidilmez, arada boşluk bırakan bir seçim yapılmaz.
    if (size(p) > left && !first.has(p.id)) break;
    keep.add(p.id);
    left -= size(p);
  }
  return posts.filter((p) => keep.has(p.id));
}
const who = (id: string, x: AskedTopic) => (id === x.me ? ME : id === 'all' || id === 'here' ? EVERYONE : x.names(id));
const rows = (posts: readonly Post[], x: AskedTopic) => posts.map((p, i) => ({
  no: i + 1, kim: who(p.from, x), gun: `${dayAt(p.at)} ${dayName(dayAt(p.at))}`, saat: clock(minutesAt(p.at)), metin: p.locked ? '(şifreli)' : clean(p.text, LONG),
  ...(p.mentions.length && { kime: p.mentions.map((m) => who(m, x)) }), ...(p.files.length && { dosya: p.files.map((f) => f.name) }),
}));
const about = (x: AskedTopic) => ({ simdi: `${dayAt(x.now)} ${dayName(dayAt(x.now))} ${clock(minutesAt(x.now))}`, yer: x.kind === 'dm' ? 'özel konuşma' : `#${x.place}`, ...(x.purpose && { amac: x.purpose }) });

const nullable = (type: string) => ({ type: [type, 'null'] });
const KINDS = ['gorev', 'toplanti', 'bilgi'], STATES = ['acik', 'kesin', 'belirsiz', 'iptal', 'bitti'];
const object = (properties: Record<string, object>) => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false });
const TOPIC = object({
  baslik: nullable('string'),
  isler: { type: 'array', items: object({
    tur: { type: 'string', enum: KINDS }, ad: { type: 'string' }, ozet: { type: 'string' }, durum: { type: 'string', enum: STATES }, bana: { type: 'boolean' }, yanit: { type: 'boolean' },
    gun: nullable('string'), saat: nullable('string'), bitis: nullable('string'), yer: nullable('string'), kaynak: { type: 'array', items: { type: 'integer' } },
  }) },
});
const VERDICT = object({ sonuc: { type: 'array', items: object({ no: { type: 'integer' }, dogru: { type: 'boolean' }, kaynak: { type: 'array', items: { type: 'integer' } } }) } });

export const topicQuestion = (posts: readonly Post[], x: AskedTopic, book?: PromptBook): ChatQuestion => ({
  system: systemOf(book, ['chat']), schema: TOPIC, user: JSON.stringify({ ...about(x), basliklar: x.heads.slice(0, 60), mesajlar: rows(posts, x) }),
});
export const checkQuestion = (posts: readonly Post[], claims: readonly Claim[], x: AskedTopic, book?: PromptBook): ChatQuestion => ({
  system: systemOf(book, ['chatCheck']), schema: VERDICT, user: JSON.stringify({ ...about(x), mesajlar: rows(posts, x), iddialar: claims.map((c, i) => ({ no: i + 1, iddia: c.text })) }),
});

/** İkinci geçişte özgün metne karşı sorulan iddia. */
export interface Claim { action: string; text: string; about: 'time' | 'off' | 'due' | 'task' }
export interface Merged {
  reading: Reading; claims: Claim[];
  /** Kuralların bulmadığı, yalnız modelin söylediği eylemler. Doğrulanmadan kullanılmaz. */
  alone: string[];
}
interface Said { kind: 'task' | 'meeting' | 'note'; title: string | null; summary: string | null; state: string; unwanted: boolean; mine: boolean; waits: boolean; when: When | null; place: string | null; sources: Post[] }

const spoken = (w: When) => `${w.day} ${dayName(w.day)}${w.start === null ? '' : ` ${clock(w.start)}${w.end === null ? '' : `–${clock(w.end)}`}`}`;
/** Ad ve özet mesajlardaki bilgiye dayanmalı: uydurulmuş sayı, tarih ya da kod taşıyamaz. */
function tidy(raw: unknown, most: number, source: string): string | null {
  if (typeof raw !== 'string') return null;
  const text = clean(raw.replace(/[*_`#>]+(?=\p{L})|\*\*/gu, '')).replace(/^["“'«]+|["”'»]+$/g, '');
  return text.length >= 4 && text.length <= most && grounded(text, source) && !/https?:|yapay zek|dil modeli/i.test(text) ? upper(text) : null;
}

/** Modelin birinci yanıtı ile kuralların bulduklarını birleştirir. Yanıt istenen biçimde değilse null döner. */
export function mergeTopic(answer: unknown, posts: readonly Post[], rule: Reading, x: AskedTopic): Merged | null {
  const raw = answer as { baslik?: unknown; isler?: unknown } | null;
  if (typeof raw !== 'object' || !Array.isArray(raw?.isler)) return null;
  const dates = posts.flatMap((p) => whens(p.text, dayAt(p.at)).filter((w) => w.day).map((w) => ({ p, w: w as typeof w & { day: Day } })));
  const source = [...posts.flatMap((p) => [p.text, fmtDay(dayAt(p.at)), clock(minutesAt(p.at)).replace(':', '.'), clock(minutesAt(p.at)), ...p.files.map((f) => f.name.replace(/[_-]/g, ' '))]), ...dates.map(({ w }) => fmtDay(w.day)),
    ...dates.flatMap(({ w }) => [w.start, w.end].filter((m) => m !== null).flatMap((m) => [clock(m), clock(m).replace(':', '.')])), ...rule.actions.map((a) => a.badge ?? '')].join('\n');
  const said: Said[] = [];
  for (const row of (raw.isler as Record<string, unknown>[]).slice(0, 5)) {
    if (typeof row !== 'object' || !row) continue;
    const from = (Array.isArray(row.kaynak) ? row.kaynak : []).map((n) => posts[Number(n) - 1]).filter((p) => p !== undefined);
    if (!KINDS.includes(String(row.tur)) || !STATES.includes(String(row.durum)) || !from.length) continue;
    const time = (v: unknown) => (typeof v === 'string' ? parseClock(v) : null), start = time(row.saat);
    const text = posts.map((p) => p.text).join('\n'), place = typeof row.yer === 'string' ? clean(row.yer, 80) : '', title = tidy(row.ad, 72, source), unwanted = row.tur === 'gorev' && !!title && isUnwanted(title, text);
    said.push({
      kind: row.tur === 'gorev' ? 'task' : row.tur === 'toplanti' ? 'meeting' : 'note', state: String(row.durum), title: unwanted ? null : title, unwanted, summary: tidy(row.ozet, 260, source),
      mine: row.bana === true, waits: row.yanit === true, when: isDay(row.gun) ? { day: row.gun, start, end: start === null ? null : time(row.bitis) } : null, place: place && fold(text).includes(fold(place)) ? place : null, sources: from,
    });
  }
  // İş listesi boş olamaz: okunabilir hiçbir satır yoksa yanıt kullanılmaz, “iş yok” sayılmaz.
  if (!said.length) return null;

  const claims: Claim[] = [], alone: string[] = [], used = new Set<Said>(), roleOf = (a: Action) => a.id.split('-')[0]!;
  const pair = (a: Action) => said.find((s) => !used.has(s) && s.kind === roleOf(a)) ?? (rule.actions.length === 1 && said.length === 1 ? said[0]! : undefined);
  const actions = rule.actions.map((a): Action => {
    const s = pair(a);
    if (s) used.add(s);
    const next: Action = s ? { ...a, title: s.title ?? a.title, summary: s.summary ?? a.summary, place: a.place ?? (a.kind === 'meeting' ? s.place : null) } : { ...a };
    if (a.id === 'meeting-1' && a.state === 'sure' && a.when) claims.push({ action: a.id, about: 'time', text: `Toplantının günü ve saati kesinleşti: ${spoken(a.when)}` });
    else if (a.state === 'off') claims.push({ action: a.id, about: 'off', text: 'Toplantı iptal edildi, yerine yenisi konmadı' });
    else if (a.kind === 'task' && a.when) claims.push({ action: a.id, about: 'due', text: `${ME}’den istenen iş için son tarih: ${spoken(a.when)}` });
    if (a.kind === 'task' && s && (s.kind === 'note' || !s.mine)) claims.push({ action: a.id, about: 'task', text: `${ME}’den bir iş isteniyor ya da ${ME} bir işi üstlendi` });
    return next;
  });
  for (const s of said) {
    if (used.has(s) || s.kind === 'note' || s.unwanted || ['bitti', 'iptal'].includes(s.state)) continue;
    // Bana yazılmamış, etiketlenmediğim ve üstlenmediğim bir şey kişisel iş olamaz.
    const mine = s.sources.find((p) => (p.from !== x.me ? (x.kind === 'dm' || p.mentions.includes(x.me)) && !isFree(fold(p.text)) : takesOn(fold(p.text))));
    if (!s.mine || !mine) continue;
    const found = s.when && dates.findLast(({ p, w }) => s.sources.includes(p) && w.day === s.when!.day && w.start === s.when!.start && (s.kind === 'meeting' ? !w.until : w.until));
    if (s.kind === 'meeting') {
      const last = dates.findLast(({ w }) => !w.until && w.start !== null);
      // Saat mesajda yazmıyorsa ya da ondan sonra başka bir saat konuşulduysa davet sayılmaz.
      if (actions.some((a) => a.id === 'meeting-1') || s.state !== 'kesin' || !found || !last || last.w.day !== found.w.day || last.w.start !== found.w.start) continue;
      const when = { day: found.w.day, start: found.w.start, end: found.w.end };
      actions.push({ id: 'meeting-1', kind: 'meeting', column: 'dates', state: 'sure', title: s.title ?? 'Toplantı', badge: null, summary: s.summary ?? '', when, place: s.place, at: s.sources.at(-1)!.at, waits: false, rsvp: false, sources: [...new Set(s.sources.map((p) => p.id))] });
      claims.push({ action: 'meeting-1', about: 'time', text: `${ME} için toplantının günü ve saati kesinleşti: ${spoken(when)}` });
      alone.push('meeting-1');
      continue;
    }
    const id = `task-${mine.id}`, when = found ? { day: found.w.day, start: found.w.start, end: found.w.end } : null;
    if (actions.some((a) => a.id === id)) continue;
    actions.push({
      id, kind: 'task', column: when ? 'dates' : 'mine', state: 'open', title: s.title ?? titleFrom(mine.text), badge: null, summary: s.summary ?? '', when, place: null, at: mine.at,
      waits: s.waits && mine.from !== x.me && !posts.some((p) => p.from === x.me && p.at > mine.at), rsvp: false, sources: [...new Set([mine.id, ...s.sources.map((p) => p.id)])],
    });
    claims.push({ action: id, about: 'task', text: `${ME}’den ayrıca şu iş isteniyor: ${s.title ?? titleFrom(mine.text)}${when ? `, son tarih ${spoken(when)}` : ''}` });
    alone.push(id);
  }
  const head = typeof raw.baslik === 'string' ? clean(raw.baslik.replace(/[#*_`"“”]/g, ''), 40) : '';
  // Metinde adı geçen proje modelin önerisinden önce gelir.
  const subject = rule.subject ?? (head.length > 1 && !/^(?:diger|genel|yok|null)$/.test(fold(head)) ? `n:${head}` : null);
  return { reading: { ...rule, actions, subject, by: 'ai' }, claims, alone };
}

/** İkinci geçişin sonucu. `answer` yoksa ya da bozuksa yalnız kuralların bulduğu kalır. Şüpheli olan daha temkinli duruma iner, hiçbir zaman kesinleşmez. */
export function settleTopic({ reading, claims, alone }: Merged, answer: unknown, posts: readonly Post[]): Reading {
  const list = (answer as { sonuc?: unknown } | null)?.sonuc, told = new Map<number, boolean>();
  for (const row of Array.isArray(list) ? (list as Record<string, unknown>[]) : []) {
    if (typeof row?.dogru !== 'boolean') continue;
    // Doğru denen iddianın da dayandığı mesaj gösterilmeli.
    if (row.dogru && !(Array.isArray(row.kaynak) && row.kaynak.some((n) => posts[Number(n) - 1]))) continue;
    told.set(Number(row.no), row.dogru);
  }
  const verdict = (id: string, about: Claim['about']) => { const i = claims.findIndex((c) => c.action === id && c.about === about); return i < 0 ? null : (told.get(i + 1) ?? null); };
  const actions = reading.actions.flatMap((a): Action[] => {
    if (alone.includes(a.id)) return claims.every((c, i) => c.action !== a.id || told.get(i + 1) === true) ? [a] : [];
    if (verdict(a.id, 'time') === false || verdict(a.id, 'off') === false) return [{ ...a, kind: 'note', state: 'unsure', column: 'dates', badge: 'Saat belirsiz' }];
    if (verdict(a.id, 'task') === false) return [{ ...a, kind: 'note', column: 'news', waits: false, when: null }];
    if (verdict(a.id, 'due') === false) return [{ ...a, when: null, column: 'mine' }];
    return [a];
  });
  return { ...reading, actions };
}

/** “Örnekle dene” ve önizleme: örnek cümle uydurma bir konuşmanın son mesajı olur, aynı kurucudan ve aynı denetimden geçer. */
export function chatSample(id: 'chat' | 'chatCheck' | 'chatFind', text: string, now: number, book?: PromptBook): { question: ChatQuestion; read: (answer: unknown) => string[] | null } {
  if (id === 'chatFind') return { question: findQuestion(text, null, now, book), read: (answer) => { const f = readFind(answer); return f && [[f.from, f.with, f.room, ...f.words, f.file].filter(Boolean).join(' · ') || 'Koşul bulunamadı']; } };
  const post = (id: string, from: string, at: number, body: string): Post => ({ id, room: 'ornek', at, edited: at, root: id === 'a' ? null : 'a', from, text: body, mentions: body.includes('@ben') ? ['ben'] : [], files: [], quotes: [] });
  const posts = [post('a', 'eda', now - 7_200_000, 'Cuma günü ölçüm sonuçlarını konuşalım mı?'), post('b', 'eda', now - 3_600_000, text)];
  const x: AskedTopic = { me: 'ben', kind: 'channel', now, names: () => 'Eda', place: 'örnek-kanal', purpose: null, heads: ['Örnek Proje'] }, rule = readTopic(posts, x);
  if (id === 'chat') return { question: topicQuestion(posts, x, book), read: (answer) => mergeTopic(answer, posts, rule, x)?.reading.actions.map((a) => `${a.title}${a.when ? ` · ${spoken(a.when)}` : ''}`) ?? null };
  const claims: Claim[] = [{ action: 'meeting-1', about: 'time', text: 'Toplantının günü ve saati kesinleşti' }];
  return { question: checkQuestion(posts, claims, x, book), read: (answer) => { const list = (answer as { sonuc?: { dogru?: unknown }[] } | null)?.sonuc; return Array.isArray(list) ? [list[0]?.dogru === true ? 'İddia mesajlarda doğrulandı' : 'İddia doğrulanmadı'] : null; } };
}

// Aranan mesaj

export interface Find { from: string | null; with: string | null; room: string | null; words: string[]; file: string | null }
const FIND = object({ kisi: nullable('string'), konusulan: nullable('string'), kanal: nullable('string'), sozcukler: { type: 'array', items: { type: 'string' } }, dosya: nullable('string') });
/** Yalnız kullanıcının cümlesi gider. Kişi ve kanal listesi modele verilmez, adlar bu bilgisayarda eşlenir. */
export const findQuestion = (text: string, before: string | null, now: number, book?: PromptBook): ChatQuestion => ({
  system: systemOf(book, ['chatFind']), schema: FIND, user: JSON.stringify({ simdi: `${dayAt(now)} ${dayName(dayAt(now))}`, ...(before && { onceki: before }), soru: clean(text, 500) }),
});
export function readFind(answer: unknown): Find | null {
  const f = answer as Record<string, unknown> | null, said = (v: unknown) => (typeof v === 'string' ? clean(v.replace(/^[@#]/, ''), 60) || null : null);
  if (typeof f !== 'object' || !f || !Array.isArray(f.sozcukler)) return null;
  return { from: said(f.kisi), with: said(f.konusulan), room: said(f.kanal), words: f.sozcukler.map(said).filter((w) => w !== null).slice(0, 4), file: said(f.dosya) };
}
