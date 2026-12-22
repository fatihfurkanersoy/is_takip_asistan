import { test } from 'node:test';
import assert from 'node:assert/strict';
import { attended, hourRange, lanes, meetingsBetween, meetingsOn, monthGrid, placesOf, roomy } from '../../src/core/calendar.ts';
import { dueReminders, nextMeeting, nextMeetingLine, reminderKey } from '../../src/core/reminders.ts';
import { Refusal, type Command } from '../../src/core/commands.ts';
import type { Repeat, State } from '../../src/core/model.ts';
import { addDays } from '../../src/core/dates.ts';
import { an, baglam, gun, ornek, PZT, sirala, yap } from './yardim.ts';

const bos = () => sirala(ornek(), ...Object.values(ornek().meetings).map(() => ({ type: 'focus.set', id: null }) as Command));
/** Yalnız verilen toplantıyı içeren durum. */
function tek(repeat: Repeat | null, day = PZT, more: Partial<Extract<Command, { type: 'meeting.add' }>> = {}) {
  let s: State = { ...bos(), meetings: {} };
  const r = yap(s, { type: 'meeting.add', title: 'Haftalık', projectId: null, day, start: 600, duration: 30, repeat, ...more });
  s = r.state;
  return { s, id: r.created! };
}
const gunler = (s: State, from: string, to: string) => meetingsBetween(s, from, to).map((m) => m.day);

test('tekrarlar doğru günlere düşer', () => {
  assert.deepEqual(gunler(tek(null).s, PZT, gun(30)), [PZT]);
  assert.deepEqual(gunler(tek('weekly').s, gun(-7), gun(14)), [PZT, gun(7), gun(14)]);
  assert.deepEqual(gunler(tek('biweekly').s, PZT, gun(28)), [PZT, gun(14), gun(28)]);
  assert.deepEqual(gunler(tek('weekdays', gun(3)).s, PZT, gun(8)), [gun(3), gun(4), gun(7), gun(8)]);
});

test('ayın 31’i kısa aylarda son güne düşer', () => {
  assert.deepEqual(gunler(tek('monthly', '2026-12-31').s, '2026-12-01', '2027-04-30'),
    ['2026-12-31', '2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30']);
});

test('tekrar bitiş gününde durur', () => {
  assert.deepEqual(gunler(tek('weekly', PZT, { until: gun(7) }).s, PZT, gun(30)), [PZT, gun(7)]);
});

test('yalnız bir günü taşımak seriyi bozmaz', () => {
  const { s, id } = tek('weekly');
  const son = sirala(s, { type: 'meeting.edit', id, from: gun(7), only: true, day: gun(8), start: 660 });
  assert.deepEqual(meetingsBetween(son, PZT, gun(14)).map((m) => [m.day, m.start]), [[PZT, 600], [gun(8), 660], [gun(14), 600]]);
});

test('tümünü taşımak seriyi aynı kadar kaydırır', () => {
  const { s, id } = tek('weekly');
  const son = sirala(s, { type: 'meeting.edit', id, from: gun(7), day: gun(9) });
  assert.deepEqual(gunler(son, PZT, gun(16)), [gun(2), gun(9), gun(16)]);
});

test('yalnız bir gün silinir ya da serinin tamamı silinir', () => {
  const { s, id } = tek('weekly');
  assert.deepEqual(gunler(sirala(s, { type: 'meeting.remove', id, from: gun(7), only: true }), PZT, gun(14)), [PZT, gun(14)]);
  assert.deepEqual(gunler(sirala(s, { type: 'meeting.remove', id }), PZT, gun(14)), []);
});

test('toplantının yeri yazılır, değişir, boş bırakılınca kalkar', () => {
  const { s, id } = tek(null, PZT, { place: '  2. kat   toplantı odası ' });
  assert.equal(s.meetings[id]!.place, '2. kat toplantı odası');
  assert.equal(sirala(s, { type: 'meeting.edit', id, start: 615 }).meetings[id]!.place, '2. kat toplantı odası', 'yer verilmeyince durur');
  assert.equal(sirala(s, { type: 'meeting.edit', id, place: ' ' }).meetings[id]!.place, null);
});

test('yazılmış konumlar en yenisi önce ve birer kez listelenir', () => {
  const ekle = (place: string | null, saat: string, s: State) =>
    yap(s, { type: 'meeting.add', title: 'Haftalık', projectId: null, day: PZT, start: 600, duration: 30, place }, baglam(PZT, saat)).state;
  const s = ekle('toplantı odası', '12:00', ekle('Zoom', '11:00', ekle(null, '10:30', ekle('Toplantı odası', '10:00', ornek()))));
  assert.deepEqual(placesOf(s), ['toplantı odası', 'Zoom']);
});

test('tekrarlanan toplantıya katılım gün gün işaretlenir', () => {
  const { s, id } = tek('weekly'), son = sirala(s, { type: 'meeting.attend', id, day: gun(7), done: true });
  assert.deepEqual(meetingsBetween(son, PZT, gun(14)).map(attended), [false, true, false]);
  assert.deepEqual(sirala(son, { type: 'meeting.attend', id, day: gun(7), done: false }).meetings[id]!.attended, []);
  assert.throws(() => yap(s, { type: 'meeting.attend', id, day: gun(1), done: true }), Refusal, 'o gün bu toplantı yok');
});

test('taşınan toplantının katılımı ve notu yeni gününe gider', () => {
  const { s: s0, id } = tek('weekly');
  const s = sirala(s0, { type: 'meeting.attend', id, day: gun(7), done: true }, { type: 'note.add', meetingId: id, day: gun(7), text: 'Karar' });
  const notu = (x: State) => Object.values(x.notes)[0]!;
  const tumu = sirala(s, { type: 'meeting.edit', id, from: gun(7), day: gun(9) });
  assert.deepEqual([tumu.meetings[id]!.attended, notu(tumu).day, notu(tumu).meetingId], [[gun(9)], gun(9), id]);
  const { state, created } = yap(s, { type: 'meeting.edit', id, from: gun(7), only: true, day: gun(8) });
  assert.deepEqual([state.meetings[created!]!.attended, state.meetings[id]!.attended], [[gun(8)], []]);
  assert.deepEqual([notu(state).day, notu(state).meetingId], [gun(8), created]);
  const silinen = sirala(s, { type: 'meeting.remove', id, from: gun(7), only: true });
  assert.deepEqual([notu(silinen).meetingId, notu(silinen).title], [null, 'Haftalık']);
});

test('günün toplantıları saate göre sıralanır', () => {
  assert.deepEqual(meetingsOn(ornek(), PZT).map((m) => m.start), [600, 840, 960]);
});

const m = (start: number, duration: number) => ({ start, duration });
test('çakışan toplantılar yan yana şeritlere bölünür, çakışmayan tam genişlikte kalır', () => {
  assert.deepEqual(lanes([m(600, 60), m(630, 60), m(720, 30)]).map((x) => [x.lane, x.of]), [[0, 2], [1, 2], [0, 1]]);
  assert.deepEqual(lanes([m(600, 60), m(615, 30), m(645, 30)]).map((x) => [x.lane, x.of]), [[0, 2], [1, 2], [1, 2]]);
  assert.deepEqual(lanes([m(600, 30), m(630, 30)]).map((x) => [x.lane, x.of]), [[0, 1], [0, 1]]);
});

test('okunamayacak kadar kısa toplantılar üst üste binmez, yan yana durur', () => {
  assert.deepEqual(lanes([m(600, 15), m(615, 15)], 25).map((x) => [x.lane, x.of]), [[0, 2], [1, 2]]);
  assert.deepEqual(lanes([m(600, 30), m(630, 30)], 25).map((x) => [x.lane, x.of]), [[0, 1], [0, 1]]);
});

test('hafta 08:00 ile 21:00 arasını gösterir, dışarıda toplantı varsa uzar', () => {
  assert.deepEqual([hourRange([]), hourRange([m(600, 30)])], [[8, 21], [8, 21]]);
  assert.deepEqual(hourRange([m(7 * 60 + 30, 30)]), [6, 21], 'saat çizgileri çift saatlerde kalır');
  assert.deepEqual([hourRange([m(20 * 60 + 30, 60)]), hourRange([m(23 * 60 + 30, 90)])], [[8, 22], [8, 24]]);
});

/** Toplantı kutularının başı ve sonu. Her toplantı bir saatlik yer ister, gün 08:00 – 21:00’dir. */
const yer = (...list: ReturnType<typeof m>[]) => roomy(lanes(list), () => 60, 480, 1260).map((x) => [x.top, x.end]);
test('kısa toplantı boş yere doğru büyür', () => {
  assert.deepEqual(yer(m(600, 30)), [[600, 660]], 'altı boşsa aşağı');
  assert.deepEqual(yer(m(600, 30), m(630, 90)), [[570, 630], [630, 720]], 'altı doluysa yukarı');
  assert.deepEqual(yer(m(1230, 30)), [[1200, 1260]], 'günün sonunda yukarı');
  assert.deepEqual(yer(m(600, 90)), [[600, 690]], 'yeterince uzun olan değişmez');
});
test('büyüyen toplantı komşusuna değmez', () => {
  assert.deepEqual(yer(m(600, 30), m(645, 30)), [[585, 645], [645, 705]], 'altı yetmezse kalanı üstten alır');
  assert.deepEqual(yer(m(480, 30), m(510, 30), m(540, 30)), [[480, 510], [510, 540], [540, 600]], 'arada kalan kendi süresinde kalır');
  assert.deepEqual(yer(m(600, 60), m(630, 30), m(660, 30)), [[600, 660], [600, 660], [660, 720]], 'yan şeritteki toplantı engel değildir');
});

test('ay ızgarası tam haftalardan oluşur', () => {
  const g = monthGrid('2026-12-21');
  assert.equal(g[0], '2026-11-30');
  assert.equal(g.at(-1), '2027-01-03');
  assert.equal(g.length % 7, 0);
});

const hatirlat = (s: State, day: string, saat: string, sent: string[] = []) =>
  dueReminders(s, an(day, saat), new Set(sent), 10).map((r) => [r.title, r.left]);

test('toplantıya 10 dakika kala tek uyarı çıkar', () => {
  const s = ornek();
  assert.deepEqual(hatirlat(s, PZT, '09:49'), []);
  assert.deepEqual(hatirlat(s, PZT, '09:50'), [['Batarya toplantısı', 10]]);
  const [r] = dueReminders(s, an(PZT, '09:50'), new Set(), 10);
  assert.deepEqual(hatirlat(s, PZT, '09:51', [r!.key]), []);
});

test('uyarı toplantının konumunu da söyler', () => {
  const { s } = tek(null, PZT, { place: 'Toplantı odası' });
  assert.equal(dueReminders(s, an(PZT, '09:50'), new Set(), 10)[0]!.place, 'Toplantı odası');
});

test('bilgisayar uykudan geç uyanırsa kalan süreyle ya da başladı diye uyarır, bitmişse susar', () => {
  const s = ornek();
  assert.deepEqual(hatirlat(s, PZT, '09:57'), [['Batarya toplantısı', 3]]);
  assert.deepEqual(hatirlat(s, PZT, '10:05'), [['Batarya toplantısı', -5]]);
  assert.deepEqual(hatirlat(s, PZT, '10:30'), []);
});

test('saati değişen toplantı yeniden uyarır', () => {
  const s0 = ornek(), m = meetingsOn(s0, PZT)[0]!;
  const eski = reminderKey(m);
  const s = sirala(s0, { type: 'meeting.edit', id: m.id, start: 660 });
  assert.deepEqual(hatirlat(s, PZT, '10:50', [eski]), [['Batarya toplantısı', 10]]);
});

test('gece yarısını geçen toplantı bir gün önceden uyarılır', () => {
  const { s } = tek(null, gun(1), { start: 5 });
  assert.deepEqual(hatirlat(s, PZT, '23:55'), [['Haftalık', 10]]);
});

test('tekrarlanan toplantı her günü ayrı uyarır', () => {
  const { s } = tek('weekly');
  const [ilk] = dueReminders(s, an(PZT, '09:50'), new Set(), 10);
  assert.deepEqual(hatirlat(s, gun(7), '09:50', [ilk!.key]), [['Haftalık', 10]]);
});

test('sıradaki toplantı bugünden sonrasını da bulur', () => {
  const s = ornek();
  assert.equal(nextMeeting(s, an(PZT, '09:50'))!.title, 'Batarya toplantısı');
  assert.equal(nextMeeting(s, an(PZT, '17:00'))!.day, addDays(PZT, 1));
  assert.equal(nextMeeting({ ...s, meetings: {} }, baglam().now), undefined);
});

test('tepsi ipucu sıradaki toplantıyı tek satırda söyler', () => {
  const s = ornek();
  assert.equal(nextMeetingLine(s, an(PZT, '10:05')), '14:00 CAN test sonuçları');
  assert.equal(nextMeetingLine(s, an(PZT, '17:00')), 'Yarın 11:00 Akım limiti kontrolü');
  assert.equal(nextMeetingLine(s, an(gun(1), '12:00')), 'Yarın 13:30 Anten seçimi');
  assert.equal(nextMeetingLine(s, an(gun(-3))), 'Pzt 10:00 Batarya toplantısı');
  assert.equal(nextMeetingLine(s, an(gun(-10))), '21 Aralık 10:00 Batarya toplantısı');
  assert.equal(nextMeetingLine({ ...s, meetings: {} }, an(PZT)), null);
});
