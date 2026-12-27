import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clashesOf, dropOf, formOf, lacks, makeOf, sourceOf, takePost, tasksFor, updateOf, type Takeable } from '../../../src/core/chat/take.ts';
import { linkState } from '../../../src/core/chat/view.ts';
import type { Command } from '../../../src/core/commands.ts';
import { meetingsBetween } from '../../../src/core/calendar.ts';
import { applyChanges, emptyState, revert, type State } from '../../../src/core/model.ts';
import { an, PZT, yap } from '../yardim.ts';
import { ornek } from './ornek.ts';

const SALI = '2026-12-22', toplanti = (ek: Partial<Takeable> = {}): Takeable => ({ ref: 'h/r/k/meeting-1', version: 'v1', project: null, kind: 'meeting', column: 'dates', state: 'open', title: 'Fren testi', summary: 'Saat 14.00 oldu', at: an(PZT), when: { day: SALI, start: 840, end: null, exact: true } as Takeable['when'], place: 'Oda 2', ...ek });
const onay = (i: Takeable, f = formOf(i, i.kind, 30, 'Mert · #motor-test')): Command => ({ type: 'chat.accept', ref: i.ref, version: i.version, source: sourceOf(i), make: makeOf(f, PZT) });
const ekle = (i: Takeable, s: State = emptyState()) => yap(s, onay(i)).state;
const ilk = (s: State) => Object.values(s.meetings)[0]!;

test('form kaynağın günü, saati ve yeriyle açılır; süre yazmıyorsa önerilen gelir', () => {
  const f = formOf(toplanti(), 'meeting', 45, '');
  assert.deepEqual([f.day, f.start, f.duration, f.place, lacks(f)], [SALI, 840, 45, 'Oda 2', null]);
  assert.equal(formOf(toplanti({ when: { day: SALI, start: 840, end: 930 } as Takeable['when'] }), 'meeting', 45, '').duration, 90);
  const belirsiz = formOf(toplanti({ state: 'unsure' }), 'meeting', 45, '');
  assert.deepEqual([belirsiz.day, belirsiz.start, lacks(belirsiz)], [null, null, 'Gün seç.']);
  assert.equal(lacks({ ...f, start: null }), 'Saat yaz.');
  assert.equal(lacks({ ...f, kind: 'note' }), 'Notun konacağı projeyi seç.');
});
test('görev, kullanıcı tarih vermezse geciken iş olmaz; verirse o gün son gündür', () => {
  const g = toplanti({ kind: 'task', column: 'mine', when: null });
  const [t] = Object.values(ekle(g).tasks), [k] = Object.values(ekle({ ...g, when: { day: SALI, start: 960, end: null } as Takeable['when'] }).tasks);
  assert.deepEqual([t!.title, t!.due, t!.week, k!.due], ['Fren testi', null, PZT, SALI]);
});
test('kaynak değişince yalnız değişen alan önerilir, kullanıcının adı ve süresi durur', () => {
  const eski = toplanti(), s = ekle(eski), yeni = toplanti({ version: 'v2', when: { day: SALI, start: 900, end: null } as Takeable['when'] });
  assert.equal(linkState(s, eski).state, 'kept');
  const { state, link } = linkState(s, yeni);
  assert.equal(state, 'changed');
  const c = updateOf(s, yeni, link!);
  assert.deepEqual([c.day, c.start, c.duration, c.place], [undefined, 900, undefined, undefined]);
  const adli = yap(s, { type: 'meeting.edit', id: ilk(s).id, title: 'Benim adım', duration: 75 }).state, son = yap(adli, updateOf(adli, yeni, link!)).state;
  assert.throws(() => yap(adli, c), /bu arada değişti/, 'onaylanan kayıt o arada değiştiyse eski onay uygulanmaz');
  assert.deepEqual([ilk(son).title, ilk(son).start, ilk(son).duration, linkState(son, yeni).state], ['Benim adım', 900, 75, 'kept']);
});
test('“Mevcut saati koru” bir daha sormaz, kaynak yeniden değişirse sorar', () => {
  const s = ekle(toplanti()), yeni = toplanti({ version: 'v2', when: { day: SALI, start: 900, end: null } as Takeable['when'] });
  const k = yap(s, { type: 'chat.keep', ref: yeni.ref, version: 'v2', source: sourceOf(yeni) }).state;
  assert.deepEqual([ilk(k).start, linkState(k, yeni).state], [840, 'kept']);
  assert.equal(linkState(k, toplanti({ version: 'v3', when: { day: SALI, start: 1020, end: null } as Takeable['when'] })).state, 'changed');
});
test('iptal kaydı kendiliğinden silmez: kaldırmak ya da tutmak kullanıcınındır', () => {
  const s = ekle(toplanti()), iptal = toplanti({ version: 'v2', state: 'off' });
  assert.deepEqual([linkState(s, iptal).state, Object.keys(s.meetings).length], ['off', 1]);
  const tut = yap(s, { type: 'chat.keep', ref: iptal.ref, version: 'v2', source: null }).state;
  assert.deepEqual([linkState(tut, iptal).state, Object.keys(tut.meetings).length], ['kept', 1]);
  const sil = yap(s, dropOf(s, iptal, linkState(s, iptal).link!)).state;
  assert.deepEqual([Object.keys(sil.meetings).length, Object.keys(sil.chatLinks).length], [0, 0]);
});
// Chat’ten alınan salı takvimde haftalık seriye çevrilmiş. Davet ortadaki salınındır, sonra yalnız o gün iptal edilir ya da saati değişir.
const SALILAR = ['2026-12-15', SALI, '2026-12-29'] as const;
function seri() {
  let s = ekle(toplanti());
  const { id } = ilk(s);
  s = yap(s, { type: 'meeting.edit', id, day: SALILAR[0], repeat: 'weekly', until: SALILAR[2] }).state;
  for (const day of SALILAR) s = yap(yap(s, { type: 'note.add', meetingId: id, day, text: `${day} notu` }).state, { type: 'meeting.attend', id, day, done: true }).state;
  s = yap(s, { type: 'work.meet', id, from: SALI, day: PZT, minutes: 60 }).state;
  return { s: { ...s, chatLinks: { [toplanti().ref]: { ...s.chatLinks[toplanti().ref]!, spot: SALI } } } as State, id };
}
const gunler = (s: State) => meetingsBetween(s, '2026-12-01', '2026-12-31').map((m) => [m.day, m.start]);
test('serinin yalnız davet edilen günü iptal edilir: ilk ve son salı durur, geri alınca üçü de döner', () => {
  const { s, id } = seri(), iptal = toplanti({ version: 'v2', state: 'off' }), { state, link } = linkState(s, iptal);
  assert.deepEqual([state, gunler(s)], ['off', SALILAR.map((d) => [d, 840])]);
  assert.throws(() => yap(s, { type: 'chat.drop', ref: iptal.ref, version: 'v2' }), /Yalnız o günü mü, bütün seriyi mi/);
  const r = yap(s, dropOf(s, iptal, link!, true));
  assert.deepEqual(gunler(r.state), [[SALILAR[0], 840], [SALILAR[2], 840]]);
  assert.deepEqual([Object.values(r.state.notes).filter((n) => n.meetingId === id).length, Object.values(r.state.workEntries).map((e) => [e.day, e.minutes])], [2, [[PZT, 60]]], 'öbür günlerin notu ve yazılan süre durur');
  assert.equal(Object.keys(r.state.notes).length, 3, 'silinen günün notu projede kalır');
  assert.deepEqual(applyChanges(r.state, revert(r.state, r.changes)), s, 'geri alınca üçü, notları ve bağıyla döner');
  assert.deepEqual(gunler(yap(s, dropOf(s, iptal, link!, false)).state), [], 'bütün seri ancak açıkça seçilince kalkar');
});
test('serinin yalnız davet edilen gününün saati değişir; not, katılım ve süre o günle gider', () => {
  const { s, id } = seri(), yeni = toplanti({ version: 'v2', when: { day: SALI, start: 900, end: null } as Takeable['when'] }), { link } = linkState(s, yeni);
  assert.throws(() => yap(s, { ...updateOf(s, yeni, link!), only: undefined } as Command), /Yalnız o günü mü/);
  const r = yap(s, updateOf(s, yeni, link!, true)), tek = Object.values(r.state.meetings).find((m) => m.id !== id)!;
  assert.deepEqual([gunler(r.state), tek.attended, Object.values(r.state.notes).filter((n) => n.meetingId === tek.id).map((n) => n.day), Object.values(r.state.workEntries).map((e) => [e.meetingId, e.minutes])], [[[SALILAR[0], 840], [SALI, 900], [SALILAR[2], 840]], [SALI], [SALI], [[tek.id, 60]]]);
  assert.deepEqual([linkState(r.state, yeni).state, r.state.chatLinks[yeni.ref]!.record], ['kept', tek.id], 'davet artık ayrılan günündür');
  // Sonraki iptal yalnız ayrılan günü kaldırır.
  const iptal = toplanti({ version: 'v3', state: 'off' });
  assert.deepEqual(gunler(yap(r.state, dropOf(r.state, iptal, linkState(r.state, iptal).link!, true)).state), [[SALILAR[0], 840], [SALILAR[2], 840]]);
  assert.deepEqual(applyChanges(r.state, revert(r.state, r.changes)), s);
  assert.deepEqual(gunler(yap(s, updateOf(s, yeni, link!, false)).state), SALILAR.map((d) => [d, 900]), 'bütün seri açıkça seçilince değişir');
});
test('davetin günü takvimden ayrıldıysa ya da silindiyse seri ona ait sayılmaz', () => {
  const { s, id } = seri(), iptal = toplanti({ version: 'v2', state: 'off' });
  const ayri = yap(s, { type: 'meeting.edit', id, from: SALI, only: true, start: 600 }), tek = ayri.created!;
  assert.deepEqual([ayri.state.chatLinks[iptal.ref]!.record, gunler(yap(ayri.state, dropOf(ayri.state, iptal, ayri.state.chatLinks[iptal.ref]!, true)).state)], [tek, [[SALILAR[0], 840], [SALILAR[2], 840]]]);
  const silinmis = yap(s, { type: 'meeting.remove', id, from: SALI, only: true }).state;
  assert.equal(linkState(silinmis, iptal).state, 'lost');
  assert.throws(() => yap(silinmis, { type: 'chat.drop', ref: iptal.ref, version: 'v2', only: false }), /artık seride yok/);
  // Bütün seri çarşambaya alınınca davet de onunla gider.
  const tasinan = yap(s, { type: 'meeting.edit', id, from: SALI, day: '2026-12-23' }).state;
  assert.deepEqual(gunler(yap(tasinan, dropOf(tasinan, iptal, tasinan.chatLinks[iptal.ref]!, true)).state), [['2026-12-16', 840], ['2026-12-30', 840]]);
});
test('Chat’teki talep var olan göreve bağlanır: tek görev kalır, adı, tarihi, işi ve süresi durur, ikinci bağ oluşmaz', () => {
  const link = { project: 'ekip/isler', iid: 428, url: 'https://gitlab.ornek/ekip/isler/-/issues/428', state: 'opened', due: null, spent: 0, estimate: 0 } as const;
  let s = yap(emptyState(), { type: 'task.add', title: 'Batarya testi', projectId: null, due: '2026-12-30', link }).state;
  s = yap(s, { type: 'task.add', title: 'Rapor kapağı', projectId: null }).state;
  const [test428, kapak] = Object.values(s.tasks) as [State['tasks'][string], State['tasks'][string]], sureli = yap(s, { type: 'work.log', id: test428.id, day: PZT, minutes: 90 }).state;
  const talep = toplanti({ ref: 'h/r/k/task-1', kind: 'task', column: 'mine', title: 'Araçta testi tekrarlayın', summary: '#428 için bir tur daha', when: null });
  assert.deepEqual(tasksFor(sureli, talep).map((x) => [x.task.title, x.near]), [['Batarya testi', true], ['Rapor kapağı', false]]);
  const bagla: Command = { type: 'chat.bind', ref: talep.ref, version: talep.version, source: sourceOf(talep), task: test428.id }, r = yap(sureli, bagla);
  assert.deepEqual([r.state.tasks, r.state.workEntries], [sureli.tasks, sureli.workEntries]);
  assert.deepEqual([linkState(r.state, talep).state, r.state.chatLinks[talep.ref]!.record], ['kept', test428.id]);
  const yine = yap(r.state, { ...bagla, task: kapak.id });
  assert.deepEqual([yine.changes, yine.created], [[], test428.id], 'aynı talebe yeniden basmak bir şey değiştirmez');
  assert.deepEqual(yap(r.state, onay(talep)).changes, [], 'bağlanan talep ayrıca yeni görev açmaz');
  assert.deepEqual(applyChanges(r.state, revert(r.state, r.changes)), sureli);
  assert.deepEqual([linkState(yap(r.state, { type: 'task.remove', id: test428.id }).state, talep).state], ['lost']);
});
test('kaydı silinen iş “lost” olur ve yeniden eklenebilir', () => {
  const i = toplanti(), s = ekle(i), silinmis = yap(s, { type: 'meeting.remove', id: ilk(s).id }).state;
  assert.equal(linkState(silinmis, i).state, 'lost');
  const yeniden = yap(silinmis, onay(i));
  assert.deepEqual([Object.keys(yeniden.state.meetings).length, linkState(yeniden.state, i).state], [1, 'kept']);
});
test('aynı saatteki ve benzer adlı toplantı uyarılır, birleştirilmez', () => {
  const s = yap(emptyState(), { type: 'meeting.add', title: 'Fren testi hazırlığı', projectId: null, day: SALI, start: 600, duration: 60, place: null }).state;
  assert.deepEqual(clashesOf(s, { day: SALI, start: 630, duration: 30, title: 'Batarya' }).busy, ['10:00 Fren testi hazırlığı']);
  assert.deepEqual(clashesOf(s, { day: SALI, start: 840, duration: 30, title: 'Fren testi' }), { busy: [], alike: ['10:00 Fren testi hazırlığı'] });
  assert.deepEqual(clashesOf(s, { day: PZT, start: 600, duration: 30, title: 'Fren testi' }), { busy: [], alike: [] });
});
test('seçilmemiş mesajın başlığı ilk cümlesidir, etiketler ve uzun metin girmez', () => {
  const p = ornek.posts[0]!, al = (text: string) => takePost({ ...p, text, files: [] }, { kind: 'channel', name: 'motor-test' }, null, { ref: 'x', version: 'v', project: null }).title;
  assert.equal(al('@deneme raporu gönderir misin? Acelesi yok.'), 'Raporu gönderir misin?');
  assert.ok(al('uzun '.repeat(60)).length <= 90);
  assert.equal(al(''), '#motor-test');
});
test('not projeye bağlanır, tarihi mesajdan güncellenmez', () => {
  const p = yap(emptyState(), { type: 'project.add', name: 'Motor ECU', color: '#2f6fd0', icon: 'chip' }), id = Object.keys(p.state.projects)[0]!, i = toplanti({ kind: 'note', project: id }), s = ekle(i, p.state);
  assert.deepEqual(Object.values(s.notes).map((n) => [n.projectId, n.day]), [[id, PZT]]);
  assert.throws(() => yap(s, updateOf(s, { ...i, version: 'v2' }, linkState(s, i).link!)), /Notun tarihi/);
});
