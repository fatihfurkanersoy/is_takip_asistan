// Konuşmadan iş, toplantı, tarih ve gelişme çıkaran kurallar. Yapay zekâ olmadan da çalışır; onun söylediği de bu kuralların bulduğu tarih, kişi ve kararla denetlenir.
import { dayAt, weekOf, type Day } from '../dates.ts';
import { isNamed, joined, MEETING, weeksIn } from '../spoken.ts';
import { capitalize, clean, fold, hash } from '../text.ts';
import { blank, BUT, clausesOf, clauseSpans, E, isQuestion, sentencesOf, W, type Span } from '../turkish.ts';
import { fileParts } from './group.ts';
import type { Action, Post, Reading, RoomKind, When } from './types.ts';
import { decides, isDropped, POSTPONED, rulingsIn, says, statements, verdictsIn, type Verdict } from './verdict.ts';
import { timeWords, whens, type Said } from './when.ts';

const L = '\\p{L}*';
const re = (...parts: string[]) => new RegExp(`${W}(?:${parts.join('|')})`, 'u');
/** Benden bir şey isteniyor. Desenler fold() sonrası metne göredir. */
const ASKS = new RegExp(`m[iu]s[iu]n(?:[iu]z)?${E}|m[iu]y[iu][mz]${E}|${W}(?:lutfen|rica (?:ed|et)${L}|(?:gonder|yolla|yap|bak|incele|ilet|tamamla|kontrol et|yaz|ekle)(?:me|ma)(?:n|niz)(?:i|iz)? (?:yeter|gerek|lazim|sart|bekle|rica)${L}|bekliyorum${E}|bekliyoruz${E}|senden${E}|sende${E}|sana kald[iu]${E}|unutma${E}|gonderin${E}|yazin${E}|iletin${E}|doldurun${E}|hazirla${E}|bakar misin)`, 'u');
/** Bilgi için yazıldı. Mesajın tamamını bağlar. */
const INFO = re(`bilgi(?:n|niz)? (?:olsun|icin|ye sunulur)`, `(?:islem|is|aksiyon) beklemi${L}`, `sadece bilgi`);
/** “Göndermen gerekmiyor”, “gerek kalmadı”: iş beklenmiyor. Yalnız kendi cümlesini bağlar. */
const NEEDLESS = re(`gerek (?:yok|kalmadi)`, `\\p{L}+m[ae](?:n|n[iu]z)?[iuae]? (?:gerekm${L}|(?:sart|lazim) degil|beklenmi${L}|istenmi${L})`);
/** Benden bir şey isteniyor mu? */
export const asksIn = (t: string) => !INFO.test(t) && clausesOf(t).some((c) => ASKS.test(c) && !NEEDLESS.test(c));
/** İş beklemediğini söyleyen mesaj. */
export const isFree = (t: string) => INFO.test(t) || (NEEDLESS.test(t) && !asksIn(t));
const TAKES = re(`bende${E}`, `ben (?:\\p{L}+ ){0,2}?(?:yap|bak|hallet|ustlen|gonder|yaz|ilet|hazirla|incele|kontrol)${L}`, `halled(?:er|iyor|eceg)im${E}`, `bak(?:iyor|ar|acag)im${E}`, `ustlen(?:iyor|ir|di|eceg)${L}`, `(?:yap|yaz|hazirla|tamamla)(?:yacag|acag|iyor|ar|r|yor)im${E}`, `(?:gonder|ilet|incele|ekle)(?:eceg|yeceg|iyor|ir|r|yor)im${E}`);
const GAVE = re(`(?:gonder|yolla|tamamla|hallet|duzelt|ekle|paylas|ilet|incele|kapat|yukle|yaz|yap|at|coz)(?:d|t)[iu]m${E}`, `baktim${E}`, `bitti${E}`, `tamamlandi${E}`);
const CLOSED = re(`(?:kaydi |isi |konuyu |talebi )?kapat(?:tim|tik|ildi)${E}`, `cozuldu${E}`, `cozduk${E}`, `halloldu${E}`, `hallettik${E}`), SPENT = re(`(?:gerek|sorun) kalmadi${E}`);
/** Kapanan sorun yeniden çıktı ya da hiç çözülmedi. */
const REOPENED = re(`(?:tekrar|yine|yeniden|hala|halen) (?:\\p{L}+ )?(?:cikt|cikiyor|var${E}|ayni|basla|oldu|oluyor|devam|goruyo|gorduk)`, `(?:coz|duzel|kapan|halled|hallol)${L}?m[ae](?:d|m[iu]s)`, `devam ed(?:iyor|ecek)`);
const MEET = re(`toplant[iu]${L}`, `gorus(?:elim|sek|ecegiz|uyoruz|uruz|me${L})`, `konus(?:alim|sak|acagiz|uruz)`, `bulus(?:alim|sak|uyoruz|uruz|acagiz)`, `(?:bakalim|baksak) mi`, `bir araya gel${L}`, `degerlendirmesi yap${L}`, `davet (?:gonder|at|et)${L}`, `(?:haftalik|gunluk) (?:gorusme|bulusma)${L}`, `call${E}`);
const DEFINITE = re(`toplant[iu](?:miz|si)? (?:var(?:di|dir)?|yapiyoruz|yapacagiz|baslayacak|basliyor|olacak)${E}`, `(?:gorusecegiz|gorusuyoruz|gorusuruz|konusacagiz|bulusuyoruz|bulusacagiz)${E}`, `davet (?:gonderdim|attim|ettim)${E}`);
const AGREES = re(`tamam(?:dir)?${E}`, `olur${E}`, `uygun(?:um|dur|uz)?${E}`, `bana uyar${E}`, `uyar${E}`, `ok${E}`, `anlastik${E}`, `+1`.replace('+', '\\+'));
const BECAME = re(`oldu${E}`, `yeni saat${E}`);
const LATE = new RegExp(`${POSTPONED.source}|${W}(?:gecik(?:ti|ecek|iyor)|cikmiyor(?:uz)?|yetismiyor)${E}`, 'u');
const BOOKED = re(`ayrildi${E}`, `rezerv${L}`, `ayirttim${E}`);
const RSVP = re(`katilim(?:in|iniz)i? (?:bildir|teyit)${L}`, `katilabil(?:ir|ecek) mi${L}`, `(?:uygun|musait) m[iu]s[iu]n${L}`, `geleb(?:ilir|ilecek) mi${L}`);
const PLACE = new RegExp(`${W}((?:toplant[iu] )?(?:oda|salon|lab|kat|bina|blok) ?(?:no )?\\d{1,3}|\\d{1,2}\\. ?kat|\\p{L}+ (?:odasi|salonu|laboratuvari|ofisi)|teams|zoom|google meet|meet|jitsi|webex|cevrimici|online|uzaktan)(?=['’\\s.,;:!]|n?[dt][ae]|$)`, 'u');
const NOISE = /^(?:[\s\p{P}\p{Extended_Pictographic}\uFE0F\u200D]|:[\w+-]+:|(?<![\p{L}])(?:tesekkur\p{L}*|tesekkurler|sagol\p{L}*|sag ol\p{L}*|eyvallah|eline saglik|ellerine saglik|super|harika|tamam(?:dir)?|ok|anladim|evet|hayir|gunaydin|iyi calismalar|cok|ederim|ederiz)(?![\p{L}]))+$/u;

export interface ReadContext {
  me: string; kind: RoomKind; now: number;
  names: (id: string) => string;
  /** Benim ya da yapay zekânın bildiği ürün adı metinde geçiyor mu? */
  subject?: (text: string) => string | null;
}
export const versionOf = (posts: readonly Post[]) => hash(posts.map((p) => `${p.id}:${p.edited}`).join('|'));
/** “v3.8 işi” gibi sürümle başlayan ad büyük harfe çevrilmez. */
export const upper = (text: string) => (/^\p{L}\d/u.test(text) ? text : capitalize(text));
/** Etiketler ve başlangıçtaki seslenme olmadan, konunun adı olabilecek ilk cümle. */
export function titleFrom(text: string, max = 72): string {
  const plain = clean(text.replace(/```[\s\S]*?```/g, ' ').replace(/https?:\/\/\S+/g, ' ').replace(/(?<![\p{L}\p{N}])@[\p{L}\p{N}._-]+[,:]?/gu, ' ').replace(/[*_~`]/g, ''));
  const first = sentencesOf(plain).find((x) => x.length > 11) ?? plain, short = first.replace(/^(?:[\s,;:]|[.–—-](?=\s))+|[\s.,;:!…–-]+$/g, '');
  if (short.length <= max) return upper(short);
  const cut = short.slice(0, max), space = cut.lastIndexOf(' ');
  return `${upper(cut.slice(0, space > max / 2 ? space : max).replace(/[\s,;:–-]+$/, ''))}…`;
}
/** Mesajın kısa alıntısı. */
const said = (p: Post, names: ReadContext['names'], max = 160) => {
  const body = clean(p.text.replace(/(?<![\p{L}\p{N}])@[\p{L}\p{N}._-]+[,:]?/gu, '')) || p.files.map((f) => f.name).join(', ');
  return `${names(p.from)}: ${body.length > max ? `${body.slice(0, max).trimEnd()}…` : body}`;
};
export function placeIn(text: string): string | null {
  const m = PLACE.exec(fold(text));
  if (!m) return null;
  const raw = text.slice(m.index, m.index + m[1]!.length);
  return /^(?:cevrimici|online|uzaktan)$/.test(m[1]!) ? 'Çevrimiçi' : capitalize(raw);
}
/** Bir önceki sürümü de paylaşılmış son dosyanın sürümü. */
export function lastVersion(posts: readonly Post[]): string | null {
  const files = posts.flatMap((p) => p.files.map((f) => fileParts(f.name))), last = files.at(-1);
  return last?.version != null && files.some((f) => f !== last && f.stem === last.stem) ? `v${last.version}` : null;
}

interface Line { p: Post; t: string; whens: Said[]; asks: boolean; mine: boolean; q: boolean }
const isClosed = (t: string) => decides(CLOSED, t) || statements(t).some((c) => SPENT.test(c));
/** Son söylenen geçerlidir: “çözüldü” denen sorun yeniden çıktıysa konu açıktır. */
function isDone(lines: readonly Line[]) {
  let done = false;
  for (const c of lines.flatMap((x) => statements(x.t))) done = REOPENED.test(c) ? false : done || isClosed(c);
  return done;
}
/** `posts` eskiden yeniye sıralı, tek konuşmanın mesajlarıdır. */
export function readTopic(posts: readonly Post[], ctx: ReadContext): Reading {
  const { me, names } = ctx, dm = ctx.kind === 'dm';
  const lines: Line[] = posts.filter((p) => !p.locked).map((p) => {
    const t = fold(p.text);
    return { p, t, whens: whens(p.text, dayAt(p.at)), asks: asksIn(t), mine: p.from === me, q: isQuestion(t) };
  });
  const others = lines.filter((x) => !x.mine), own = lines.filter((x) => x.mine);
  const direct = others.filter((x) => dm || x.p.mentions.includes(me)), taken = own.filter((x) => takesOn(x.t));
  const mine = direct.length > 0 || taken.length > 0;
  const actions: Action[] = [];
  // Kimlik eylemin türündendir. Davet iptal edilince ya da saati belirsizleşince de aynı kalır.
  const add = (id: string, a: Omit<Action, 'id' | 'sources'> & { sources: (Post | null | undefined)[] }) => {
    actions.push({ ...a, id, sources: [...new Set(a.sources.filter((x) => x != null).map((x) => x.id))] });
  };
  const all = posts.some((p) => p.mentions.includes('all')), head = lines[0];
  const meeting = readMeeting(lines, me);

  // Benden istenen. Son istek geçerlidir, yanıtladıysam artık yanıt beklenmez ama iş kapanmaz.
  const asks = direct.filter((x) => x.asks), ask = asks.at(-1) ?? null, claimed = taken.at(-1) ?? null;
  const from = ask ?? claimed, after = from ? lines.slice(lines.indexOf(from) + 1) : [];
  const closed = after.some((x) => (x.mine && decides(GAVE, x.t)) || isClosed(x.t) || (!x.mine && isFree(x.t) && x.p.mentions.includes(me)));
  const replied = own.filter((x) => !NOISE.test(x.t)).at(-1), unanswered = replied ? asks.find((x) => x.p.at > replied.p.at) : asks[0];
  const answered = !!ask && after.some((x) => x.mine && !NOISE.test(x.t));
  // Son tarih başkasının sözünden gelir, sonraki tarih öncekinin yerine geçer.
  const due = lines.flatMap((x) => x.whens.filter((w) => w.until && w.day).map((w) => ({ x, w }))).at(-1) ?? null;
  const when = (w: Said): When => ({ day: w.day!, start: w.start, end: w.end });

  if (meeting) {
    const { state, slot, place, sources, title, last } = meeting, forMe = mine || own.length > 0;
    const firm = state === 'sure' && slot?.day != null && slot.start !== null;
    add('meeting-1', {
      kind: firm && forMe ? 'meeting' : 'note', column: state === 'off' ? 'news' : 'dates', state: state === 'sure' && !firm ? 'unsure' : state,
      title: title || 'Toplantı', badge: state === 'off' ? 'İptal' : firm ? null : 'Saat belirsiz', summary: said(last.p, names),
      when: slot?.day ? { day: slot.day, start: slot.start, end: slot.end } : null, place, at: last.p.at, waits: false, rsvp: forMe && direct.some((x) => RSVP.test(x.t)) && !own.length, sources,
    });
  }
  // Toplantı daveti ayrıca iş sayılmaz. Aynı konuşmada son tarihi olan bir istek varsa o ayrı bir iştir.
  const task = from && (!meeting || (due && !meeting.lines.has(due.x)) || (ask && !meeting.lines.has(ask) && !RSVP.test(ask.t)));
  if (task) {
    const lead = asks[0] ?? from, issue = /#\d{1,7}\b/.exec(lead.p.text)?.[0] ?? null;
    add('task-1', {
      kind: 'task', column: due ? 'dates' : 'mine', state: closed ? 'done' : 'open', title: titleFrom((claimed && !ask ? claimed : lead).p.text), badge: due ? null : issue, summary: said((ask ?? from).p, names),
      when: due ? when(due.w) : null, place: null, at: (unanswered ?? from).p.at, waits: !!ask && !answered && !closed, rsvp: false, sources: [lead.p, ask?.p, claimed?.p, due?.x.p],
    });
  }
  if (!actions.length || (due && !task && !meeting)) {
    const booked = lines.findLast((x) => BOOKED.test(x.t) && x.whens.some((w) => w.day && w.start !== null)), dated = due ?? (booked ? { x: booked, w: booked.whens.find((w) => w.day && w.start !== null)! } : null);
    const late = lines.findLast((x) => statements(x.t).some((c) => LATE.test(c)) || isDropped(x.t)), last = others.at(-1) ?? lines.at(-1), main = lines.find((x) => !NOISE.test(x.t)) ?? head, version = lastVersion(posts);
    add('note-1', {
      kind: 'note', column: dated && !late ? 'dates' : 'news', state: isDone(lines) ? 'done' : 'open',
      title: main ? titleFrom(main.p.text) || main.p.files[0]?.name || 'Mesaj' : 'Şifreli içerik', badge: version ?? (all && lines.some((x) => isFree(x.t)) ? '@all' : null),
      summary: last ? said(last.p, names) : '', when: dated && !late ? when(dated.w) : null, place: null, at: (last ?? main ?? lines[0])?.p.at ?? posts.at(-1)!.at, waits: false, rsvp: false, sources: [main?.p ?? posts[0], dated?.x.p, late?.p, last?.p],
    });
  }
  const files = posts.flatMap((p) => p.files.map((f) => f.name));
  const sign = hash(JSON.stringify([actions.map((a) => [a.kind, a.state === 'off' || a.state === 'done' ? a.state : '', a.when, a.place]), asks.at(-1)?.p.id ?? null, files.at(-1) ?? null]));
  return { actions, version: versionOf(posts), sign, mine, subject: ctx.subject?.(posts.map((p) => [p.text, ...p.files.map((f) => f.name)].join('\n')).join('\n')) ?? null, by: 'rule' };
}

/** “Test sonuçlarına bakalım mı?” başlıkta “Test sonuçları” olur. */
const bare = (title: string) => title.replace(/(\p{L}{2,}[ıiuüâ])(?:n[ıiuüae]|(?<=lar[ı])n[ae]|(?<=ler[i])n[ae])$/u, '$1');
interface Slot { day: Day | null; start: number | null; end: number | null }
interface MeetingRead { state: 'sure' | 'unsure' | 'off'; slot: Slot | null; place: string | null; sources: Post[]; title: string; last: Line; lines: Set<Line> }
/** Mesajdaki saatlerden toplantınınki: önce onun hakkında karar bildiren cümledeki, sonra toplantı sözünün yanındaki, yoksa son yazılan. */
function pickTime(t: string, whens: readonly Said[]): Said | null {
  const timed = whens.filter((w) => !w.until && w.start !== null), clauses = clauseSpans(t);
  const weight = (w: Said) => {
    const c = clauses.find((c) => isIn(w, c)), said = c ? t.slice(c.from, c.to) : '';
    return decides(DEFINITE, said) || verdictsIn(said).some((v) => v === 'again' || v === 'moved' || v === 'firm') ? 2 : MEET.test(said) ? 1 : 0;
  };
  return timed.reduce<Said | null>((best, w) => (best && weight(best) > weight(w) ? best : w), null);
}
const isIn = (x: Span, y: Span) => y.from <= x.from && x.from < y.to, NEXT_MEETING = new RegExp(`^ ${MEETING}`, 'u'), isKi = (t: string, w: Span) => /k[iu]$/.test(t.slice(w.from, w.to));
/** Toplantıyı gününden ya da saatinden tanıtan söz: “cuma toplantısı”, “cuma günkü toplantı”, “14.00’teki toplantı”. */
const isItsName = ({ t, whens }: Line, w: Said) => NEXT_MEETING.test(t.slice(w.to)) && (isKi(t, w) || isNamed(t, w, whens));
/** “Yarın ve cuma toplantı yok” derken bağlacın önündeki gün de sayılır. */
const withJoined = (t: string, days: readonly Said[], own: readonly Said[]) => days.filter((w) => own.includes(w) || own.some((o) => w.to <= o.from && joined(t, w, o) && !/^\s*[,–—-]/.test(t.slice(w.to))));
const daysAt = (x: Line, c: Span) => { const days = x.whens.filter((w) => w.day); return withJoined(x.t, days, days.filter((w) => isIn(w, c))); };
/** Başka bir günün toplantısını anlatan cümleler: “cuma toplantı yok, yarın 14.00’te toplantı var”, “cuma toplantısı 15.00’e alındı”. `known` bu toplantı için söylenmiş günlerdir. */
function aboutOthers(x: Line, known: ReadonlySet<Day>): Span[] {
  if (!known.size) return [];
  const sent = dayAt(x.p.at), rulings = rulingsIn(x.t), isOther = (days: readonly Said[]) => days.every((w) => !known.has(w.day!));
  return clauseSpans(x.t).filter((c) => {
    const told = daysAt(x, c), its = withJoined(x.t, told, told.filter((w) => isItsName(x, w))), r = rulings.find((r) => r.from === c.from);
    if (its.length) return isOther(its);
    // “Toplantı cumaya alındı”: gün, toplantının yeni günüdür.
    if (!r || !['off', 'on', 'open'].includes(r.verdict)) return false;
    // “Toplantı bugün iptal edildi”: bugün, toplantının değil kararın günüdür.
    const days = told.filter((w) => w.day! > sent || !/iptal (?:e[dt]|ol)/.test(r.text) || isKi(x.t, w));
    if (days.length) return isOther(days);
    const week = weeksIn(r.text, sent)[0]?.day;
    return !!week && ![...known].some((d) => weekOf(d) === week);
  });
}
/** “Cuma 14.00 toplantısı yarına alındı”: toplantıyı tanıtan zaman eskisidir, cümlede yenisi de yazar. */
function outdated(x: Line): Said[] {
  const moved = rulingsIn(x.t).filter((r) => r.verdict === 'moved');
  return x.whens.filter((w) => isItsName(x, w) && moved.some((r) => isIn(w, r) && x.whens.some((o) => o !== w && isIn(o, r))));
}
const LINK = new RegExp(`^[\\s,;]*(?:${BUT}|ve)${E}`, 'u');
/** Davet, karşı öneri, kesinleşen saat, değişiklik ve iptal. Yalnız son kararı döndürür. */
function readMeeting(lines: readonly Line[], me: string): MeetingRead | null {
  const at = lines.findIndex((x) => MEET.test(x.t) && !BOOKED.test(x.t) && x.whens.some((w) => !w.until));
  if (at < 0) return null;
  const lead = lines[at]!, host = lead.p.from, used = new Set<Line>(), known = new Set<Day>(), aside: Span[] = [];
  let state = 'unsure' as MeetingRead['state'], slot: Slot | null = null, before: { state: MeetingRead['state']; slot: Slot | null } | null = null, place: string | null = null, last = lead, sources: Post[] = [], proposer = host, rivals = 0;
  const slotOf = ({ day, start, end }: Said): Slot => ({ day: day ?? slot?.day ?? null, start, end }), lastDay = (told: readonly Said[]) => told.findLast((w) => w.day && w.start === null)?.day ?? null;
  /** Cümlenin toplantıya etkisi, söylendiği sırayla. Yeni bir saat yazıldıysa `time` doludur. */
  const judge = (verdicts: readonly Verdict[], time: Said | null, day: Day | null) => {
    let changed = false;
    for (const v of verdicts) {
      if (v === 'off') {
        if (state !== 'off') before = { state, slot };
        state = 'off';
      } else if (state === 'off') {
        if (v !== 'on' && v !== 'again') continue;
        // “İptal değilmiş” eski saati geri getirir. “Yeniden yapılacak” getirmez, yeni saati yazmıyorsa belirsizdir.
        ({ state, slot } = v === 'on' && before ? before : { state: 'unsure' as const, slot: day ? { day, start: null, end: null } : before?.slot ?? slot });
      } else if (v === 'open' || (v === 'moved' && !time)) {
        state = 'unsure';
        if (v === 'moved' && day) slot = { day, start: null, end: null };
      } else continue;
      changed = true;
    }
    return changed;
  };
  for (const [i, x] of lines.entries()) {
    if (i < at) continue;
    const old = outdated(x);
    if (i === at) {
      const told = x.whens.filter((w) => !w.until && !old.includes(w)), time = pickTime(x.t, told);
      slot = time ? { ...slotOf(time), day: time.day ?? lastDay(told) } : told[0] ? slotOf(told[0]) : null;
      for (const day of [slot?.day, ...old.map((w) => w.day)]) if (day) known.add(day);
    }
    // Başka toplantı için söylenenler hiç söylenmemiş gibi okunur.
    const others = aboutOthers(x, known), t = blank(x.t, others), own = x.whens.filter((w) => !others.some((c) => daysAt(x, c).includes(w) || isIn(w, c)));
    for (const w of own) if (w.day) known.add(w.day);
    const told = own.filter((w) => !w.until && !old.includes(w)), time = pickTime(t, told), day = lastDay(told), spot = placeIn(blank(x.p.text, others));
    const verdicts = verdictsIn(t), settles = verdicts.includes('firm') && !x.q, fixed = time && !time.option && !x.q ? time : null;
    if (i === at) {
      aside.push(...others.map((c) => ({ from: c.from, to: c.to + (LINK.exec(x.t.slice(c.to))?.[0].length ?? 0) })));
      state = fixed?.day && (decides(DEFINITE, t) || verdicts.some((v) => v === 'firm' || v === 'on' || v === 'moved')) ? 'sure' : 'unsure';
      sources = [x.p];
      place = spot;
      rivals = !time ? 0 : time.option ? 2 : 1;
      judge(verdicts, time, null);
      used.add(x);
      continue;
    }
    // Toplantının kaderini onu çağıran ya da adını anan söyler. Saati başkası da değiştirebilir.
    const speaks = x.p.from === host || MEET.test(t), judged = judge(speaks ? verdicts : [], time, day), settler = x.p.from === host || x.p.from !== proposer;
    if (judged && state === 'off') {
      sources = [lead.p, x.p];
      last = x;
      used.add(x);
      continue;
    }
    const renews = verdicts.some((v) => v === 'again' || v === 'on' || v === 'moved') || decides(BECAME, t);
    if (fixed && !verdicts.includes('open') && (settles || (x.p.from === host && (decides(AGREES, t) || renews || decides(DEFINITE, t))) || (state === 'sure' && renews) || (judged && renews))) {
      slot = slotOf(fixed);
      state = 'sure';
      sources = [lead.p, x.p];
      place = spot ?? place;
    } else if (judged) {
      if (time) slot = slotOf(time);
      sources = [lead.p, x.p];
    } else if (state !== 'sure' && time && (x.q || MEET.test(t) || !settles) && state !== 'off') {
      // Karşı öneri: karar verilene kadar saat belirsizdir.
      slot = slotOf(time);
      proposer = x.p.from;
      rivals += time.option ? 2 : 1;
      state = 'unsure';
      sources = [...sources, x.p];
    } else if (state === 'unsure' && !x.q && !time && slot?.start != null && (settles || (decides(AGREES, t) && settler && x.p.from !== me)) && (x.p.from === host || rivals === 1)) {
      state = 'sure';
      sources = [...sources, x.p];
      place = spot ?? place;
    } else {
      if (spot && state === 'sure' && !place) place = spot;
      continue;
    }
    last = x;
    used.add(x);
  }
  // Başlık, davetin tarihleri, başka günler için söylenenler ve soru sözcükleri çıkmış hâlidir.
  const raw = blank(lead.p.text, [...timeWords(lead.p.text, dayAt(lead.p.at)), ...aside]).replace(/ +(?=[,;:.!?…](?:\s|$))/g, '');
  const title = titleFrom(clean(raw.replace(/(?<=[\p{L}])\s*(?:bakalım mı|baksak mı|yapalım(?: mı)?|konuşalım(?: mı)?|görüşelim(?: mı)?|buluşalım(?: mı)?|konuşacağız|görüşeceğiz|toplanalım(?: mı)?)\s*[.?!]?/giu, '.')), 60);
  return { state, slot, place, sources, title: bare(title), last, lines: used };
}
/** “Raporu ben hazırlarım”: iş üstlenildi. */
export const takesOn = (t: string) => says(TAKES, t);
export { NOISE };
