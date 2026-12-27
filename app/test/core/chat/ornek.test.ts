import { test } from 'node:test';
import assert from 'node:assert/strict';
import { demoChat } from '../../../src/core/chat/demo.ts';
import { headBook, OTHER } from '../../../src/core/chat/heads.ts';
import { noPrefs } from '../../../src/core/chat/prefs.ts';
import { itemsOf, arrange, labelOf, pileText, type ChatItem } from '../../../src/core/chat/view.ts';
import type { Topic } from '../../../src/core/chat/types.ts';
import { addDays, instant, minutesAt } from '../../../src/core/dates.ts';
import { emptyState, type Project } from '../../../src/core/model.ts';
import { belge, BUGUN, cozulmus, konular, ornek } from './ornek.ts';

const SUTUN = { 'Benden beklenen': 'mine', 'Toplantı ve tarihler': 'dates', Gelişmeler: 'news' } as Record<string, string>;
const proje = (name: string, i: number): Project => ({ id: `pr${i}`, name, color: '#ff7b61', icon: 'chip', pos: i, note: null, labels: [], repos: [], wiki: null, archivedAt: null, createdAt: 0 });
const projeler = ['Motor ECU', 'Batarya', 'Telemetri', 'Sensör Kartı'].map(proje);
export const defter = (prefs = noPrefs()) => headBook({ projects: projeler, prefs, found: ornek.heads, room: (id) => ornek.rooms.find((r) => r.id === id) });
const konu = (k: ReturnType<typeof konular>[number], okunan = cozulmus(k)): Topic & { choice: object } => ({
  ...okunan, id: k.id, room: k.room, first: k.posts[0]!.at, last: k.posts.at(-1)!.at, count: k.posts.length, choice: {},
  tags: { me: k.posts.some((p) => p.mentions.includes('U01')), all: k.posts.some((p) => p.mentions.includes('all')), dm: k.soru.kind === 'dm' },
});
const satirlar = (prefs = noPrefs(), okunan?: (k: ReturnType<typeof konular>[number]) => ReturnType<typeof cozulmus>) => {
  const d = defter(prefs);
  return konular().flatMap((k) => itemsOf(konu(k, okunan?.(k)), { now: ornek.now, from: addDays(BUGUN, -1), prefs, account: 'h', head: (t) => d.place(t).head, project: (t) => d.project(t).id, loved: () => false, photo: () => false }));
};
const duzen = (prefs = noPrefs(), quick: 'me' | 'all' | 'dm' | null = null) => arrange(satirlar(prefs), { now: ornek.now, quick, heads: defter(prefs).list, prefs, state: emptyState() });

test('uygulamadaki örnek, belgedeki 55 mesajla kelimesi kelimesine aynıdır', () => {
  assert.equal(ornek.posts.length, 55);
  for (const [i, m] of belge.messages.entries()) {
    const p = ornek.posts[i]!;
    assert.deepEqual([p.id, p.room, p.root ?? undefined, p.from, p.at, p.text, p.mentions, p.files[0]?.name], [m.id, m.room, m.threadRoot, m.sender, Date.parse(m.at.slice(0, 19)), m.text, m.mentions ?? [], m.file]);
  }
  assert.deepEqual(ornek.rooms.map((r) => [r.id, r.kind, r.name]), belge.rooms.map((r) => [r.id, r.type, r.name.replace(/^#/, '')]));
});
test('24 konuşmadan 30 konu ve 8 başlık çıkar; etiket ve özel mesaj sayıları tutar', () => {
  const d = duzen();
  assert.deepEqual([ornek.rooms.length, konular().length, d.topics, d.rows.length], [24, 30, 30, 8]);
  assert.deepEqual(d.rows.map((r) => r.head.name), ['Motor ECU', 'Batarya', 'Telemetri', 'Sensör Kartı', 'Şarj Ünitesi', 'Test Standı', 'Gösterge Paneli', 'Ağ Geçidi']);
  assert.ok(!d.rows.some((r) => r.head.id === OTHER));
  assert.deepEqual([ornek.posts.filter((p) => p.mentions.includes('U01')).length, ornek.posts.filter((p) => p.mentions.includes('all')).length, ornek.posts.filter((p) => ornek.rooms.find((r) => r.id === p.room)!.kind === 'dm').length], [13, 6, 8]);
});
for (const [ad, oku] of [['kurallarla', (k: ReturnType<typeof konular>[number]) => k.kural], ['yapay zekânın yanıtıyla', cozulmus]] as const) {
  test(`her konu doğru sütunda ve doğru türde: ${ad}`, () => {
    for (const k of konular()) {
      const [a, ...fazla] = oku(k).actions, b = belge.expected.find((e) => e.root === k.id)!;
      assert.deepEqual([k.id, a!.column, a!.kind, fazla.length], [k.id, SUTUN[b.column], b.action, 0]);
      assert.ok(a!.sources.length && a!.sources.every((s) => k.posts.some((p) => p.id === s)), k.id);
    }
  });
}
test('yapay zekâ adları ve başlıkları beklenenle aynıdır', () => {
  const s = satirlar();
  for (const b of belge.expected) {
    const i = s.find((x) => x.topic === b.root)!;
    assert.deepEqual([b.root, i.title, defter().get(i.head).name], [b.root, b.title, b.group]);
  }
});
test('davetler: M13 kesin, M28 iptal, M53 belirsiz, M55 kişisel iş değil', () => {
  const s = satirlar(), bul = (id: string) => s.find((x) => x.topic === id)!;
  assert.deepEqual([bul('M13').kind, bul('M13').state, bul('M13').when, bul('M13').place, bul('M13').rsvp], ['meeting', 'sure', { day: BUGUN, start: 930, end: 960 }, 'Oda 2', true]);
  assert.deepEqual([bul('M28').kind, bul('M28').state], ['note', 'off']);
  assert.deepEqual([bul('M53').kind, bul('M53').state, bul('M53').badge], ['note', 'unsure', 'Saat belirsiz']);
  assert.deepEqual([bul('M55').kind, bul('M55').waits, bul('M55').mine], ['note', false, false]);
  assert.deepEqual(s.filter((x) => x.kind === 'meeting').map((x) => x.topic), ['M13', 'M38']);
  assert.deepEqual([bul('M06').when, bul('M48').when], [{ day: '2027-01-06', start: 960, end: null }, { day: '2027-01-08', start: 900, end: null }]);
});
test('üstte iki öncelik, haftanın üç teslimi ve etiketler taslaktaki gibidir', () => {
  const d = duzen(), etiket = (id: string) => labelOf(d.rows.flatMap((r) => [...r.mine, ...r.dates, ...r.news]).find((x) => x.topic === id)!, ornek.now);
  assert.deepEqual(d.cards.map((c) => c.topic), ['M13', 'M01']);
  assert.deepEqual(d.stops.map((c) => c.topic), ['M06', 'M18', 'M26']);
  assert.deepEqual(['M01', 'M05', 'M06', 'M13', 'M18', 'M28', 'M30', 'M43', 'M53', 'M55'].map(etiket), ['Dünden', '#428', 'Yarın · 16:00', 'Bugün · 15:30', '7 Oca', 'İptal', 'v2', '7 Oca · 09:00', 'Saat belirsiz', '@all']);
});
test('günü geçen ve önceki günlerden açık kalan işler kartların altında ayrı durur, “Diğer bekleyenler”e karışmaz', () => {
  const GUN = 86_400_000, prefs = noPrefs(), asil = satirlar().find((x) => x.topic === 'M01')!, state = emptyState();
  const is = (n: number, gun: number, ek: Partial<ChatItem> = {}): ChatItem => ({ ...asil, ref: `y${n}`, key: `R01/Y${n}`, topic: `Y${n}`, title: `İş ${n}`, at: ornek.now - gun * GUN, ...ek });
  const tarihli = (n: number, day: string, start: number | null = null) => is(n, 6, { column: 'dates', when: { day, start, end: null } });
  const diz = (yeni: ChatItem[], p = prefs) => arrange([...satirlar(), ...yeni], { now: ornek.now, quick: null, heads: defter().list, prefs: p, state }), adlar = (l: ChatItem[]) => l.map((x) => x.topic);
  assert.deepEqual([duzen().late.length, duzen().waiting.length], [0, 16], 'taslaktaki örnek aynı kalır');
  // Dünden üç iş: biri kartta, öbürleri hemen altında.
  const az = diz([is(1, 1), is(2, 1)]);
  assert.deepEqual([adlar(az.cards), az.late.length, az.waiting.length], [['M13', 'Y1'], 2, 16]);
  assert.equal(pileText(az.late, { now: ornek.now, state }), '2 dünden açık');
  // Günü en önce geçen karta çıkar. Sonra bugün bitenler, sonra en uzun bekleyen gelir.
  const cok = diz([is(1, 1), is(2, 9), tarihli(3, BUGUN), tarihli(4, '2027-01-02'), tarihli(5, '2027-01-04'), tarihli(6, BUGUN, 600), is(7, 3, { badge: '#431' }), is(8, 0)]);
  assert.deepEqual([adlar(cok.cards), adlar(cok.late)], [['M13', 'Y4'], ['Y5', 'Y3', 'Y6', 'Y2', 'Y7', 'Y1', 'M01']]);
  assert.ok(adlar(cok.waiting).includes('Y8'), 'bugün istenen iş beklemiş sayılmaz');
  assert.equal(pileText(cok.late, { now: ornek.now, state }), '2 geciken · 1 bugün bitiyor · 2 dünden açık · 2 günlerdir açık');
  assert.deepEqual(['Y5', 'Y6', 'Y7', 'Y2'].map((t) => labelOf(cok.late.find((x) => x.topic === t)!, ornek.now)), ['4 Oca geçti', 'Bugün · 10:00 geçti', '#431 · 3 gündür', '9 gündür']);
  // Kaç gün sonra öne çıkacağını kullanıcı seçer.
  assert.deepEqual(adlar(diz([is(1, 1), is(2, 4)], { ...prefs, waitDays: 3 }).late), []);
  assert.deepEqual(adlar(diz([is(1, 1), is(2, 4), is(3, 5)], { ...prefs, waitDays: 3 }).late), ['Y2']);
});
test('takip edilen konunun toplantısı bitince üst karttan ve haftanın tarihlerinden iner, konu yerinde durur', () => {
  const k = konu(konular().find((x) => x.id === 'M13')!), prefs = noPrefs(), d = defter();
  const gor = (saat: string, gun = 0) => {
    const day = addDays(BUGUN, gun), now = Date.parse(`${day}T${saat}:00`), items = itemsOf({ ...k, choice: { state: 'followed' } }, { now, from: addDays(day, -1), prefs, account: 'h', head: (t) => d.place(t).head, project: () => null, loved: () => false, photo: () => false });
    const { cards, late, waiting, stops, dates, rows } = arrange(items, { now, quick: null, heads: d.list, prefs, state: emptyState() });
    return { kart: cards.length, liste: late.length + waiting.length, hafta: stops.length + dates.length, satir: rows.flatMap((r) => r.dates).length };
  };
  // Toplantı bugün 15.30–16.00.
  for (const saat of ['09:00', '15:45']) assert.deepEqual(gor(saat), { kart: 1, liste: 0, hafta: 1, satir: 1 }, saat);
  assert.deepEqual(gor('16:05'), { kart: 0, liste: 0, hafta: 0, satir: 1 });
  assert.deepEqual(gor('09:00', 3), { kart: 0, liste: 0, hafta: 0, satir: 1 });
});
test('hızlı seçim özeti daraltır', () => {
  assert.equal(duzen(noPrefs(), 'all').topics, 6);
  assert.equal(duzen(noPrefs(), 'dm').topics, 5);
  assert.equal(duzen(noPrefs(), 'me').topics, 13);
});
test('kanal taşınınca iki mesajı birlikte gider, tek konu istisnası ve Asistan projesi ayrı kalır', () => {
  const p = noPrefs(), say = (x: ReturnType<typeof duzen>, ad: string) => { const r = x.rows.find((y) => y.head.name === ad)!; return r.mine.length + r.dates.length + r.news.length; };
  const stand = ornek.heads[1]!.id, sonra = duzen({ ...p, rooms: { R11: { head: stand } } });
  assert.deepEqual([say(duzen(), 'Telemetri'), say(duzen(), 'Test Standı'), say(sonra, 'Telemetri'), say(sonra, 'Test Standı'), sonra.topics], [5, 3, 4, 4, 30]);
  const d = defter({ ...p, rooms: { R11: { head: stand, project: 'pr0' } } }), t = { room: 'R11', subject: 'n:Telemetri', choice: {} };
  assert.deepEqual([d.place(t), d.project(t), d.auto(t).why], [{ head: stand, why: 'room' }, { id: 'pr0', why: 'room' }, 'ai']);
  assert.deepEqual([d.place({ ...t, choice: { head: 'p:pr2' } }).why, d.project({ ...t, choice: { project: 'none' } })], ['topic', { id: null, why: 'topic' }]);
  assert.equal(defter({ ...p, rooms: { R11: { head: 'p:silinen', project: 'silinen' } } }).project(t).id, 'pr2', 'silinen hedef boşa çıkar');
});
test('örnek her gün aynı sonucu verir: ay ve yıl sonunda da', () => {
  for (const gun of ['2026-12-27', '2026-12-30', '2027-02-26', '2027-04-29', '2027-08-31']) {
    const x = demoChat(gun);
    assert.equal(minutesAt(x.now), 720);
    assert.equal(x.posts.filter((p) => p.at > x.now).length, 0);
    assert.equal(x.posts[12]!.at, instant(gun, 545));
  }
});
