import { test } from 'node:test';
import assert from 'node:assert/strict';
import { attended, hourRange, lanes, meetingsBetween, meetingsOn, monthGrid, placesOf, roomy } from '../../src/core/calendar.ts';
import { dueReminders, nextMeeting, nextMeetingLine, reminderKey } from '../../src/core/reminders.ts';
import { Refusal, type Command } from '../../src/core/commands.ts';
import type { Repeat, State } from '../../src/core/model.ts';
import { addDays, type Day } from '../../src/core/dates.ts';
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

/**
 * Serinin verilen günlerine katılım, not ve çalışma yazar, birini atlar; sonra seriyi taşır.
 * Dönenler: takvimdeki günler ile katılımın, notun, çalışmanın bağlı olduğu günler ve atlanan günler.
 */
function tasi(repeat: Repeat | null, ilk: Day, olan: Day[], degisim: Partial<Extract<Command, { type: 'meeting.edit' }>>, atla: Day[] = []) {
  const { s: s0, id } = tek(repeat, ilk), bugun = baglam('2029-01-01');
  let s = s0;
  const kos = (c: Command) => { s = yap(s, c, bugun).state; };
  for (const day of olan) {
    kos({ type: 'meeting.attend', id, day, done: true });
    kos({ type: 'note.add', meetingId: id, day, text: `${day} notu` });
    kos({ type: 'work.meet', id, from: day, minutes: 45 });
  }
  for (const from of atla) kos({ type: 'meeting.remove', id, from, only: true });
  kos({ type: 'meeting.edit', id, ...degisim });
  const m = s.meetings[id]!, calisma = Object.values(s.workEntries).filter((e) => e.meetingId === id);
  assert.deepEqual(calisma.map((e) => e.day), olan, 'gerçekte çalışılan gün değişmez');
  assert.deepEqual(Object.values(s.notes).map((n) => n.text), olan.map((d) => `${d} notu`));
  return { s, id, m, katilim: m.attended!, not: Object.values(s.notes).map((n) => n.day), calisma: calisma.map((e) => e.meetingDay), atlanan: m.skips };
}
/** Aynı tekrara yeniden süre yazılınca yeni satır oluşmaz. */
function tekSatir({ s, id }: { s: State; id: string }, from: Day) {
  const { state } = yap(s, { type: 'work.meet', id, from, minutes: 60 }, baglam('2029-01-01')), l = Object.values(state.workEntries).filter((e) => e.meetingId === id && e.meetingDay === from);
  assert.deepEqual(l.map((e) => e.minutes), [60], `${from} için tek satır`);
}

test('ayın son günündeki aylık seri taşınınca katılım, not ve çalışma aynı ayın tekrarında kalır', () => {
  const t = tasi('monthly', '2026-01-31', ['2026-01-31', '2026-02-28', '2026-03-31'], { from: '2026-01-31', day: '2026-01-30' }, ['2026-04-30']);
  const yeni = ['2026-01-30', '2026-02-28', '2026-03-30'];
  assert.deepEqual([gunler(t.s, '2026-01-01', '2026-05-31'), t.katilim, t.not, t.calisma, t.atlanan], [[...yeni, '2026-05-30'], yeni, yeni, yeni, ['2026-04-30']]);
  tekSatir(t, '2026-02-28');
});

test('aylık serinin kısa aydaki gününü taşımak o günü seçilen yere koyar', () => {
  const t = tasi('monthly', '2026-01-31', ['2026-02-28', '2026-03-31'], { from: '2026-02-28', day: '2026-02-27' });
  assert.deepEqual([gunler(t.s, '2026-01-01', '2026-04-30'), t.katilim, t.calisma], [['2026-01-27', '2026-02-27', '2026-03-27', '2026-04-27'], ['2026-02-27', '2026-03-27'], ['2026-02-27', '2026-03-27']]);
  const ayni = tasi('monthly', '2026-01-31', ['2026-02-28'], { from: '2026-02-28', day: '2026-02-28', start: 660 });
  assert.deepEqual([gunler(ayni.s, '2026-01-01', '2026-03-31'), ayni.calisma], [['2026-01-31', '2026-02-28', '2026-03-31'], ['2026-02-28']], 'günü değişmeyen seri 31’inde kalır');
});

test('artık yılda da aylık serinin bağı kopmaz', () => {
  const t = tasi('monthly', '2027-12-31', ['2028-01-31', '2028-02-29'], { from: '2027-12-31', day: '2027-12-30' });
  assert.deepEqual([gunler(t.s, '2028-01-01', '2028-03-31'), t.calisma], [['2028-01-30', '2028-02-29', '2028-03-30'], ['2028-01-30', '2028-02-29']]);
  const erken = tasi('monthly', '2027-12-31', ['2028-02-29'], { from: '2028-02-29', day: '2028-02-10' });
  assert.deepEqual([gunler(erken.s, '2027-12-01', '2028-03-31'), erken.calisma], [['2027-12-10', '2028-01-10', '2028-02-10', '2028-03-10'], ['2028-02-10']]);
});

test('aylık seri başka aya ya da ilk ayında olmayan bir güne de taşınır', () => {
  const ileri = tasi('monthly', '2026-03-31', ['2026-03-31', '2026-04-30'], { from: '2026-04-30', day: '2026-05-01' });
  assert.deepEqual([gunler(ileri.s, '2026-03-01', '2026-06-30'), ileri.calisma], [['2026-04-01', '2026-05-01', '2026-06-01'], ['2026-04-01', '2026-05-01']]);
  // 30 Nisan’da başlayan seri 31’ine alınınca nisan toplantısı düşmez.
  const otuzbir = tasi('monthly', '2026-04-30', ['2026-04-30', '2026-05-30'], { from: '2026-05-30', day: '2026-05-31' });
  assert.deepEqual([gunler(otuzbir.s, '2026-01-01', '2026-07-31'), otuzbir.calisma], [['2026-04-30', '2026-05-31', '2026-06-30', '2026-07-31'], ['2026-04-30', '2026-05-31']]);
  tekSatir(otuzbir, '2026-04-30');
});

test('hafta içi her gün olan toplantıda yazılanlar kendi gününde kalır', () => {
  // 24 Aralık perşembe, 25 Aralık cuma. Seri bir gün kayınca cumanın kaydı cumartesiye geçmez.
  const t = tasi('weekdays', gun(0), [gun(0), gun(3), gun(4)], { from: gun(0), day: gun(1) }, [gun(2)]);
  assert.deepEqual([gunler(t.s, gun(0), gun(7)), t.katilim, t.not, t.calisma, t.atlanan], [[gun(1), gun(3), gun(4), gun(7)], [gun(0), gun(3), gun(4)], [gun(0), gun(3), gun(4)], [gun(0), gun(3), gun(4)], [gun(2)]]);
  tekSatir(t, gun(4));
});

test('haftalık ve iki haftalık seride her tekrar aynı kadar kayar', () => {
  for (const [repeat, ara] of [['weekly', 7], ['biweekly', 14]] as const) {
    const t = tasi(repeat, gun(0), [gun(0), gun(ara)], { from: gun(ara), day: gun(ara + 2) }, [gun(2 * ara)]);
    assert.deepEqual([gunler(t.s, gun(0), gun(3 * ara + 2)), t.katilim, t.not, t.calisma, t.atlanan], [[gun(2), gun(ara + 2), gun(3 * ara + 2)], ...Array(3).fill([gun(2), gun(ara + 2)]), [gun(2 * ara + 2)]]);
  }
});

test('tekrarın kuralı değişince karşılığı olmayan günün kaydı başka güne bağlanmaz', () => {
  const olan = [gun(0), gun(7), gun(14)];
  const ayni = tasi('weekly', gun(0), olan, { from: gun(7), day: gun(7), repeat: 'monthly' });
  assert.deepEqual([ayni.katilim, ayni.not, ayni.calisma], [olan, olan, olan], 'gün değişmediyse kayıtlar da değişmez');
  assert.deepEqual(gunler(ayni.s, gun(0), '2027-02-28'), ['2026-12-28', '2027-01-28', '2027-02-28'], 'düzenlenen gün yeni kuralda da vardır');
  // Kullanıcının taşıdığı tekrar yeni gününe gider, öbürleri yerinde kalır.
  const tasinan = tasi('weekly', gun(0), olan, { from: gun(7), day: gun(9), repeat: 'biweekly' });
  assert.deepEqual([gunler(tasinan.s, gun(0), gun(28)), tasinan.calisma], [[gun(9), gun(23)], [gun(0), gun(9), gun(14)]]);
  tekSatir(tasinan, gun(9));
  const biten = tasi('weekly', gun(0), olan, { from: gun(14), day: gun(14), repeat: null });
  assert.deepEqual([gunler(biten.s, gun(-7), gun(30)), biten.calisma], [[gun(14)], olan], 'tekrarı kaldırılan toplantı, formda yazan günde kalır');
  const baslayan = tasi(null, gun(0), [gun(0)], { from: gun(0), day: gun(1), repeat: 'weekly' });
  assert.deepEqual([gunler(baslayan.s, gun(0), gun(8)), baslayan.katilim, baslayan.calisma], [[gun(1), gun(8)], [gun(1)], [gun(1)]]);
});

test('seri kayınca tekrarı kalmamış eski günün kaydı, oraya gelen başka tekrara bağlanmaz', () => {
  // Haftalıkken yazılanlar iki haftalığa geçince durur. Sonra seri bir hafta kayar ve boşta kalan haftaya gelir.
  const ikili = tasi('weekly', gun(0), [gun(0), gun(7), gun(14)], { from: gun(14), day: gun(14), repeat: 'biweekly' }, [gun(21)]);
  assert.deepEqual([gunler(ikili.s, gun(0), gun(28)), ikili.calisma, ikili.atlanan], [[gun(0), gun(14), gun(28)], [gun(0), gun(7), gun(14)], [gun(21)]]);
  const { state } = yap(ikili.s, { type: 'meeting.edit', id: ikili.id, from: gun(14), day: gun(21) }), is = Object.values(state.workEntries).filter((e) => e.title === 'Haftalık');
  assert.deepEqual(gunler(state, gun(0), gun(35)), [gun(7), gun(21), gun(35)], 'eskiden silinmiş hafta, oraya gelen toplantıyı gizlemez');
  assert.deepEqual(is.map((e) => [e.day, e.meetingId, e.meetingDay]), [[gun(0), ikili.id, gun(7)], [gun(7), null, null], [gun(14), ikili.id, gun(21)]]);
  assert.deepEqual([state.meetings[ikili.id]!.attended, Object.values(state.notes).filter((n) => n.meetingId).length], [[gun(7), gun(21)], 3], 'not toplantının sayfasında durur');
  // Kural geri alınırsa aynı günün kaydı yeniden o günün toplantısına bağlıdır.
  tekSatir({ s: sirala(ikili.s, { type: 'meeting.edit', id: ikili.id, from: gun(0), day: gun(0), repeat: 'weekly' }), id: ikili.id }, gun(7));
});

test('bitişi olan seri taşınınca son tekrar düşmez, bitişi elle yazılan seri orada biter', () => {
  const { s, id } = tek('weekly', gun(0), { until: gun(16) }), tasinan = { type: 'meeting.edit', id, from: gun(7), day: gun(10), repeat: 'weekly' } as const;
  assert.deepEqual(gunler(sirala(s, { ...tasinan, until: gun(16) }), gun(0), gun(40)), [gun(3), gun(10), gun(17)]);
  assert.deepEqual(gunler(sirala(s, { ...tasinan, until: gun(12) }), gun(0), gun(40)), [gun(3), gun(10)]);
  assert.deepEqual(gunler(sirala(s, { ...tasinan, day: gun(5), until: gun(16) }), gun(-7), gun(40)), [gun(-2), gun(5), gun(12)], 'öne alınan seri uzamaz');
  const aylik = tek('monthly', '2026-01-31', { until: '2026-03-31' });
  assert.deepEqual(gunler(sirala(aylik.s, { type: 'meeting.edit', id: aylik.id, from: '2026-02-28', day: '2026-03-02' }), '2026-01-01', '2026-12-31'), ['2026-02-02', '2026-03-02', '2026-04-02']);
});

test('hafta içi serisi ileri alınınca hafta sonuna başlangıç koymaz', () => {
  const { s, id } = tek('weekdays', gun(4));
  assert.deepEqual(gunler(sirala(s, { type: 'meeting.edit', id, from: gun(9), day: gun(10) }), gun(0), gun(8)), [gun(7), gun(8)]);
  assert.deepEqual(gunler(sirala(s, { type: 'meeting.edit', id, from: gun(4), day: gun(5) }), gun(0), gun(8)), [gun(5), gun(7), gun(8)], 'başlangıcı kullanıcı seçtiyse orada durur');
});

test('yalnız bir günü taşımak ay sonunda da öbür tekrarların kaydına dokunmaz', () => {
  const t = tasi('monthly', '2026-01-31', ['2026-01-31', '2026-02-28'], {}), once = t.s;
  const { state, created } = yap(once, { type: 'meeting.edit', id: t.id, from: '2026-02-28', only: true, day: '2026-02-26' });
  const calisma = Object.values(state.workEntries).filter((e) => e.meetingId);
  assert.deepEqual(calisma.map((e) => [e.meetingId === created, e.meetingDay, e.day]), [[false, '2026-01-31', '2026-01-31'], [true, '2026-02-26', '2026-02-28']]);
  assert.deepEqual([gunler(state, '2026-01-01', '2026-03-31'), state.meetings[t.id]!.attended, state.meetings[created!]!.attended], [['2026-01-31', '2026-02-26', '2026-03-31'], ['2026-01-31'], ['2026-02-26']]);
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
