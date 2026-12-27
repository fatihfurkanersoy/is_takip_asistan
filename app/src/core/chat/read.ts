// Konuşmadan iş, toplantı, tarih ve gelişme çıkaran kurallar. Yapay zekâ olmadan da çalışır; onun söylediği de bu kuralların bulduğu tarih, kişi ve kararla denetlenir.
import { dayAt, type Day } from '../dates.ts';
import { capitalize, clean, fold, hash } from '../text.ts';
import { fileParts } from './group.ts';
import type { Action, Post, Reading, RoomKind, When } from './types.ts';
import { whens, type Said } from './when.ts';

const W = '(?<![\\p{L}\\p{N}])', E = '(?![\\p{L}\\p{N}])', L = '\\p{L}*';
const re = (...parts: string[]) => new RegExp(`${W}(?:${parts.join('|')})`, 'u');
/** Benden bir şey isteniyor. Desenler fold() sonrası metne göredir. */
const ASKS = new RegExp(`m[iu]s[iu]n(?:[iu]z)?${E}|m[iu]y[iu][mz]${E}|${W}(?:lutfen|rica (?:ed|et)${L}|(?:gonder|yolla|yap|bak|incele|ilet|tamamla|kontrol et|yaz|ekle)(?:me|ma)(?:n|niz)(?:i|iz)? (?:yeter|gerek|lazim|sart|bekle|rica)${L}|bekliyorum${E}|bekliyoruz${E}|senden${E}|sende${E}|sana kald[iu]${E}|unutma${E}|gonderin${E}|yazin${E}|iletin${E}|doldurun${E}|hazirla${E}|bakar misin)`, 'u');
/** Bilgi için yazıldı ya da iş artık beklenmiyor. */
const FREE = re(`bilgi(?:n|niz)? (?:olsun|icin|ye sunulur)`, `islem beklemi${L}`, `(?:is|aksiyon) beklemi${L}`, `gerek (?:yok|kalmadi)`, `yapma(?:n|niz)a gerek yok`, `sadece bilgi`);
const TAKES = re(`bende${E}`, `ben (?:\\p{L}+ ){0,2}?(?:yap|bak|hallet|ustlen|gonder|yaz|ilet|hazirla|incele|kontrol)${L}`, `halled(?:er|iyor|eceg)im${E}`, `bak(?:iyor|ar|acag)im${E}`, `ustlen(?:iyor|ir|di|eceg)${L}`, `(?:yap|yaz|hazirla|tamamla)(?:yacag|acag|iyor|ar|r|yor)im${E}`, `(?:gonder|ilet|incele|ekle)(?:eceg|yeceg|iyor|ir|r|yor)im${E}`);
const GAVE = re(`(?:gonder|yolla|tamamla|hallet|duzelt|ekle|paylas|ilet|incele|kapat|yukle|yaz|yap|at)(?:d|t)[iu]m${E}`, `baktim${E}`, `bitti${E}`, `tamamlandi${E}`);
const CLOSED = re(`(?:kaydi |isi |konuyu |talebi )?kapat(?:tim|tik|ildi)${E}`, `cozuldu${E}`, `cozduk${E}`, `halloldu${E}`, `hallettik${E}`, `gerek kalmadi${E}`, `sorun kalmadi${E}`);
const MEET = re(`toplant[iu]${L}`, `gorus(?:elim|sek|ecegiz|uyoruz|uruz|me${L})`, `konus(?:alim|sak|acagiz|uruz)`, `bulus(?:alim|sak|uyoruz|uruz|acagiz)`, `(?:bakalim|baksak) mi`, `bir araya gel${L}`, `degerlendirmesi yap${L}`, `davet (?:gonder|at|et)${L}`, `(?:haftalik|gunluk) (?:gorusme|bulusma)${L}`, `call${E}`);
const DEFINITE = re(`toplant[iu](?:miz|si)? (?:var|yapiyoruz|yapacagiz|baslayacak|basliyor|olacak)`, `gorusecegiz`, `gorusuyoruz`, `gorusuruz`, `konusacagiz`, `bulusuyoruz`, `bulusacagiz`, `davet (?:gonderdim|attim|ettim)`);
const SETTLED = re(`kesinles(?:ti|mistir)${E}`, `kesin(?:dir)?${E}`, `netles(?:ti|tirdik)${E}`, `onaylan(?:di|mistir)${E}`, `sabitle(?:dik|dim|ndi)${E}`, `anlastik${E}`, `ayarladim${E}`);
const AGREES = re(`tamam(?:dir)?${E}`, `olur${E}`, `uygun(?:um|dur|uz)?${E}`, `bana uyar${E}`, `uyar${E}`, `ok${E}`, `anlastik${E}`, `+1`.replace('+', '\\+'));
const MOVED = re(`(?:al|kaydir|tasi|cek|ertele|otele)(?:in)?(?:di|dik|dim|iyoruz|yoruz|yorum)${E}`, `(?:saat|tarih|gun)[iu]?(?:mizi|ni|si)? degis${L}`, `oldu${E}`, `yeni saat${E}`);
const DROPPED = re(`iptal${L}`, `(?:yap(?:mi|ma)yacagiz|yapmiyoruz|yapilmayacak|gerceklesmeyecek)${E}`);
const LATER = re(`ertele(?:n|d)${L}`, `ote(?:le)?(?:n|d)${L}`, `gecik(?:ti|ecek|iyor)${E}`, `cikmiyor(?:uz)?${E}`, `yetismiyor${E}`, `ileri bir tarihe`);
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
/** Soru eki ayrı yazılır: “uygun mu”. Bitişik yazılan “olurmu” da sorudur; “ölçümü”, “sistemi” ve “alarmı” değildir. */
const QUESTION = new RegExp(`(?:${W}|olur|var|yok|degil|uygun|musait|yor|[ae]c[ae]k|[ae]l[iu]m)m[iu]${E}|m[iu](?:s[iu]n(?:[iu]z)?|y[iu][mz])${E}`, 'u');
const question = (t: string) => t.includes('?') || QUESTION.test(t);

/** “v3.8 işi” gibi sürümle başlayan ad büyük harfe çevrilmez. */
export const upper = (text: string) => (/^\p{L}\d/u.test(text) ? text : capitalize(text));
/** Etiketler ve başlangıçtaki seslenme olmadan, konunun adı olabilecek ilk cümle. */
export function titleFrom(text: string, max = 72): string {
  const plain = clean(text.replace(/```[\s\S]*?```/g, ' ').replace(/https?:\/\/\S+/g, ' ').replace(/(?<![\p{L}\p{N}])@[\p{L}\p{N}._-]+[,:]?/gu, ' ').replace(/[*_~`]/g, ''));
  const first = plain.split(/(?<=[.!?…])\s+(?=[\p{Lu}\d])/u).find((x) => x.length > 11) ?? plain, short = first.replace(/[.!…]+$/, '');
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
/** `posts` eskiden yeniye sıralı, tek konuşmanın mesajlarıdır. */
export function readTopic(posts: readonly Post[], ctx: ReadContext): Reading {
  const { me, names } = ctx, dm = ctx.kind === 'dm';
  const lines: Line[] = posts.filter((p) => !p.locked).map((p) => {
    const t = fold(p.text);
    return { p, t, whens: whens(p.text, dayAt(p.at)), asks: ASKS.test(t) && !FREE.test(t), mine: p.from === me, q: question(t) };
  });
  const others = lines.filter((x) => !x.mine), own = lines.filter((x) => x.mine);
  const direct = others.filter((x) => dm || x.p.mentions.includes(me)), taken = own.filter((x) => TAKES.test(x.t) && !x.q);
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
  const closed = after.some((x) => (x.mine ? GAVE : CLOSED).test(x.t) && !x.q || !x.mine && FREE.test(x.t) && x.p.mentions.includes(me));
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
    const late = lines.findLast((x) => LATER.test(x.t) || DROPPED.test(x.t)), last = others.at(-1) ?? lines.at(-1), main = lines.find((x) => !NOISE.test(x.t)) ?? head, version = lastVersion(posts);
    add('note-1', {
      kind: 'note', column: dated && !late ? 'dates' : 'news', state: lines.some((x) => CLOSED.test(x.t)) ? 'done' : 'open',
      title: main ? titleFrom(main.p.text) || main.p.files[0]?.name || 'Mesaj' : 'Şifreli içerik', badge: version ?? (all && lines.some((x) => FREE.test(x.t)) ? '@all' : null),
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
interface MeetingRead { state: 'open' | 'sure' | 'unsure' | 'off'; slot: Slot | null; place: string | null; sources: Post[]; title: string; last: Line; lines: Set<Line> }
/** Davet, karşı öneri, kesinleşen saat, değişiklik ve iptal. Yalnız son kararı döndürür. */
function readMeeting(lines: readonly Line[], me: string): MeetingRead | null {
  const at = lines.findIndex((x) => MEET.test(x.t) && !BOOKED.test(x.t) && x.whens.some((w) => !w.until));
  if (at < 0) return null;
  const host = lines[at]!.p.from, used = new Set<Line>();
  let state: MeetingRead['state'] = 'unsure', slot: Slot | null = null, place: string | null = null, last = lines[at]!, sources: Post[] = [], proposer = host, rivals = 0;
  const timesIn = (x: Line): Slot[] => x.whens.filter((w) => !w.until && (w.start !== null || w.day)).map(({ day, start, end }) => ({ day: day ?? slot?.day ?? null, start, end }));
  for (const [i, x] of lines.entries()) {
    if (i < at) continue;
    const told = timesIn(x), timed = told.filter((s) => s.start !== null), pick = timed.at(-1) ?? null, settles = SETTLED.test(x.t) && !x.q, spot = placeIn(x.p.text);
    if (DROPPED.test(x.t) && !x.q && (i === at || MEET.test(x.t) || x.p.from === host)) {
      state = 'off';
      sources = [lines[at]!.p, x.p];
      last = x;
      used.add(x);
      continue;
    }
    if (i === at) {
      slot = pick ?? told[0] ?? null;
      state = pick && !x.q && (settles || DEFINITE.test(x.t)) ? 'sure' : 'unsure';
      sources = [x.p];
      place = spot;
      rivals = pick ? 1 : 0;
      used.add(x);
      continue;
    }
    const decides = x.p.from === host || x.p.from !== proposer;
    if (pick && !x.q && (settles || (x.p.from === host && (AGREES.test(x.t) || MOVED.test(x.t) || DEFINITE.test(x.t))) || (state === 'sure' && MOVED.test(x.t)))) {
      const dayless = pick.day ?? slot?.day ?? null;
      slot = { ...pick, day: dayless };
      state = 'sure';
      sources = [lines[at]!.p, x.p];
      place = spot ?? place;
    } else if (state !== 'sure' && pick && (x.q || MEET.test(x.t) || !settles) && state !== 'off') {
      // Karşı öneri: karar verilene kadar saat belirsizdir.
      slot = { ...pick, day: pick.day ?? slot?.day ?? null };
      proposer = x.p.from;
      rivals++;
      state = 'unsure';
      sources = [...sources, x.p];
    } else if (state === 'unsure' && !x.q && !pick && slot?.start != null && (settles || (AGREES.test(x.t) && decides && x.p.from !== me)) && (x.p.from === host || rivals === 1)) {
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
  // Başlık, davetin tarihleri ve soru sözcükleri çıkmış hâlidir.
  const lead = lines[at]!;
  let raw = lead.p.text;
  for (const w of [...lead.whens].reverse()) raw = `${raw.slice(0, w.from)} ${raw.slice(w.to)}`;
  const title = titleFrom(clean(raw.replace(/(?<=[\p{L}])\s*(?:bakalım mı|baksak mı|yapalım(?: mı)?|konuşalım(?: mı)?|görüşelim(?: mı)?|buluşalım(?: mı)?|konuşacağız|görüşeceğiz|toplanalım(?: mı)?)\s*[.?!]?/giu, '.')), 60);
  return { state, slot, place, sources, title: bare(title), last, lines: used };
}
export { NOISE, FREE, DROPPED, ASKS, TAKES };
