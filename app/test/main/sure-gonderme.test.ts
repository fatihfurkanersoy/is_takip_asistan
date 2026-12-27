// Tikle gönderme: tek kayıt, doğru gün ve ad, kaybolan yanıt, düzeltme, ortak kayıt, işareti kaldırma ve satır silme. Yazılan sunucu sahtedir.
import { after, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { Refusal } from '../../src/core/commands.ts';
import { clearPlan, fixPlan, planSign } from '../../src/core/time-plan.ts';
import { troublesOf } from '../../src/core/time-view.ts';
import { spentAt } from '../../src/core/timelogs.ts';
import { ANAHTAR } from '../sahte-gitlab.ts';
import { an } from '../core/yardim.ts';
import { BUGUN, DAKIKA, kapat, kisa, kur, okunan, s, satir, sifirla, sunucuda, sure, yazilan, type Kurulu } from './sure-kur.ts';

beforeEach(sifirla);
after(kapat);
const DUN = '2026-12-24', itiraz = (parca: RegExp) => (e: unknown) => e instanceof Refusal && parca.test(e.message);
const imza = (k: Kurulu, ad: string, plan: typeof fixPlan) => planSign(plan(k.records.own.state, satir(k, ad)));
const duzelt = (k: Kurulu, ad: string) => k.send.fix(satir(k, ad).id, imza(k, ad, fixPlan));
const sil = (k: Kurulu, ad: string) => k.send.clear(satir(k, ad).id, imza(k, ad, clearPlan));
const degis = (k: Kurulu, ad: string, ek: object) => k.records.own.run({ type: 'work.edit', id: satir(k, ad).id, ...ek });
const esitle = async (k: Kurulu) => { k.times.refresh('2026-12-12', BUGUN); await k.bitsin(); };

test('sürenin anı çalışılan günün öğlenidir, ileri bir an yazılmaz', () => {
  const at = (day: string, saat: string) => spentAt(day, an(BUGUN, saat)).slice(0, 16);
  assert.deepEqual([at(DUN, '18:00'), at(BUGUN, '18:00'), at(BUGUN, '09:30'), at(BUGUN, '00:02')], ['2026-12-24T12:00', '2026-12-25T12:00', '2026-12-25T09:25', '2026-12-25T00:01']);
  assert.match(spentAt(DUN, an(BUGUN, '18:00')), /:00[+-]\d{2}:\d{2}$/);
});

test('dünkü iki saat bugün çift tıklanınca dünün gününe, günlükteki adıyla tek kayıt olur', async () => {
  const k = await kur(), id = k.yaz(DUN, 'Kayıtları "ilk" kez\\inceleme', 120), iki = [k.send.send(id), k.send.send(id)];
  assert.equal(k.send.working[id], 'sending');
  assert.equal(await iki[0], 'sent');
  await iki[1];
  assert.deepEqual([sunucuda(), yazilan().length, k.send.working], [[[31, DUN, 120, 'Kayıtları "ilk" kez\\inceleme']], 1, {}]);
  assert.match(yazilan()[0]!, /^mutation \{ timelogCreate\(input: \{ issuableId: "gid:\/\/gitlab\/Issue\/1031", timeSpent: "2h", spentAt: "2026-12-24T12:00:00[+-]\d{2}:\d{2}", summary: "/);
  assert.deepEqual(kisa(k)[0]!.slice(1), [120, 'done', null]);
  assert.ok(s.istekler.every((x) => x.anahtar === ANAHTAR && !x.yol.includes(ANAHTAR) && !x.govde?.includes(ANAHTAR)));
  // Eşitleme aynı kaydı yeniden eklemez, satır geri alınsa da süre yeniden gönderilmez.
  await esitle(k);
  assert.equal(kisa(k).length, 1);
  k.records.own.undo();
  k.records.own.redo();
  await k.bitsin();
  assert.deepEqual([kisa(k).length, yazilan().length], [1, 1]);
  assert.equal(await k.send.send(id), 'there');
  assert.equal(yazilan().length, 1);
});

test('geri almadan önce etkisi yazar: gönderilmeden satır da gider, gönderildikten sonra süre iki yerde de kalır', async () => {
  const k = await kur(), { own } = k.records, projectId = own.run({ type: 'project.add', name: 'Motor ECU', color: '#ff7a6b', icon: 'chip' }).created!;
  assert.equal(own.undoInfo.undo!.effect, null, 'söylenecek bir şey yoksa yalnız işlemin adı durur');
  const id = own.run({ type: 'task.add', title: 'Sayaçları sıfırla', projectId, link: { project: 'ekip/isler', iid: 31, url: `${s.url}/ekip/isler/-/issues/31` } } as never).created!;
  own.run({ type: 'work.finish', id, day: DUN, minutes: 60 });
  assert.equal(own.undoInfo.undo!.effect, 'Görev yeniden açılacak. Günlükteki satırı kaldırılacak (1 saat).');
  await k.send.send(Object.keys(own.state.workEntries)[0]!);
  assert.equal(own.undoInfo.undo!.effect, 'Görev yeniden açılacak. GitLab’a gönderilen 1 saat günlükte ve GitLab’da kalacak.');
  own.undo();
  assert.deepEqual([own.state.tasks[id]!.doneAt, Object.values(own.state.workEntries).map((e) => e.minutes), sunucuda().length], [null, [60], 1], 'yazdığı gibi oldu');
});

test('aynı işin iki satırı ayrı ayrı yazılır, art arda gönderirken gün yeniden okunmaz', async () => {
  const k = await kur(), [a, b] = [k.yaz(DUN, 'Test', 30), k.yaz(DUN, 'Rapor', 45)];
  assert.deepEqual(await Promise.all([k.send.send(a), k.send.send(b)]), ['sent', 'sent']);
  assert.deepEqual([sunucuda(), okunan().length, s.enCok], [[[31, DUN, 30, 'Test'], [31, DUN, 45, 'Rapor']], 1, 1]);
  assert.deepEqual(kisa(k).map((x) => x[2]), ['done', 'done']);
});

test('süre zaten GitLab’daysa yazılmaz, belirsizse ve farklıysa kullanıcıya bırakılır', async () => {
  s.sureler = [sure(31, DUN, 75), sure(32, DUN, 50), sure(33, DUN, 60, 'Destek')];
  const k = await kur(), [a, , c, d, e] = [k.yaz(DUN, 'Test', 30), k.yaz(DUN, 'Rapor', 45), k.yaz(DUN, 'Çizim', 20, 32), k.yaz(DUN, 'Ölçüm', 40, 32), k.yaz(DUN, 'Destek', 90, 33)];
  assert.equal(await k.send.send(a!), 'there', 'tek 1 sa 15 dk iki satırı da karşılıyor');
  assert.deepEqual([await k.send.send(c!), await k.send.send(d!), await k.send.send(e!)], ['look', 'look', 'look']);
  assert.deepEqual([yazilan(), k.records.own.state.workEntries[c!]!.markedAt], [[], null]);
  assert.deepEqual(troublesOf(k.records.own.state).map((t) => t.kind).sort(), ['ask', 'short']);
});

test('yanıt kaybolursa sonuç belirsizdir: program yeniden açılsa da önce okunur, ikinci kayıt yazılmaz', async () => {
  const k = await kur(), id = k.yaz(DUN, 'Test', 30);
  s.yazmada = ['kayip'];
  await assert.rejects(k.send.send(id), itiraz(/yanıt gelmedi/));
  assert.deepEqual([k.send.working[id], kisa(k)[0]![2], sunucuda().length], ['unsure', 'open', 1]);
  k.records.close();
  const yeni = await kur({ klasor: k.klasor, saat: k.saat });
  assert.equal(yeni.send.working[id], 'unsure');
  // Tıklama önce okur ve karşılığını bulur.
  assert.equal(await yeni.send.send(id), 'there');
  assert.deepEqual([yeni.send.working, sunucuda().length, kisa(yeni)[0]![2]], [{}, 1, 'done']);
});
test('işlenmeden kopan istek: az sonra yeniden gönderilmez, sunucuya zaman tanındıktan sonra satır yine bekler', async () => {
  const k = await kur(), id = k.yaz(DUN, 'Test', 30);
  s.yazmada = ['kopuk'];
  await assert.rejects(k.send.send(id), itiraz(/yanıt gelmedi/));
  await assert.rejects(k.send.send(id), itiraz(/yanıt gelmedi/));
  assert.equal(yazilan().length, 1);
  k.saat.simdi += DAKIKA;
  k.times.tick();
  await k.bitsin();
  assert.deepEqual([k.send.working, kisa(k)[0]![2], yazilan().length], [{}, 'open', 1], 'kendiliğinden yeniden gönderilmez');
  assert.equal(await k.send.send(id), 'sent');
  assert.equal(sunucuda().length, 1);
});
test('çevrimdışıyken satır bekler, bağlantı dönünce kendiliğinden gönderilmez', async () => {
  const k = await kur(), id = k.yaz(DUN, 'Test', 30);
  s.araya = (_, yanit) => { yanit.destroy(); return true; };
  await assert.rejects(k.send.send(id), itiraz(/ulaşılamadı/));
  s.araya = null;
  await esitle(k);
  assert.deepEqual([yazilan(), k.send.working, kisa(k)[0]![2]], [[], {}, 'open']);
});

test('düzeltme: artışta yalnız fark eklenir, geri alınan ek silinir, azalışta silinip yeniden yazılır', async () => {
  const k = await kur(), id = k.yaz(DUN, 'Test', 60);
  await k.send.send(id);
  degis(k, 'Test', { minutes: 90 });
  assert.deepEqual([kisa(k)[0], yazilan().length], [['Test', 90, 'changed', 'short'], 1], 'süreyi değiştirmek GitLab’a dokunmaz');
  await duzelt(k, 'Test');
  assert.deepEqual([sunucuda(), kisa(k)[0]], [[[31, DUN, 60, 'Test'], [31, DUN, 30, 'Test']], ['Test', 90, 'done', null]]);
  await esitle(k);
  assert.equal(kisa(k).length, 1, 'eklenen 30 dakika ayrı çalışma olarak gelmez');
  degis(k, 'Test', { minutes: 60 });
  await duzelt(k, 'Test');
  assert.deepEqual(sunucuda(), [[31, DUN, 60, 'Test']]);
  degis(k, 'Test', { minutes: 45 });
  await duzelt(k, 'Test');
  assert.deepEqual([sunucuda(), kisa(k)[0]], [[[31, DUN, 45, 'Test']], ['Test', 45, 'done', null]]);
  assert.equal(yazilan().filter((x) => x.includes('timelogDelete')).length, 2);
});
test('fark bu arada değiştiyse eski onay kullanılmaz', async () => {
  const k = await kur(), id = k.yaz(DUN, 'Test', 60);
  await k.send.send(id);
  degis(k, 'Test', { minutes: 90 });
  const onay = imza(k, 'Test', fixPlan);
  s.sureler!.push(sure(31, DUN, 15, 'Test'));
  const kac = yazilan().length;
  await assert.rejects(k.send.fix(id, onay), itiraz(/bu arada değişti/));
  assert.deepEqual([yazilan().length, kisa(k)[0]], [kac, ['Test', 90, 'changed', 'short']]);
  await duzelt(k, 'Test');
  assert.deepEqual(sunucuda().map((x) => x[2]).sort(), [15, 15, 60]);
});
test('silinip yazılamayan düzeltme yarım kalır, satır günlükte durur, yeniden denenebilir', async () => {
  const k = await kur(), id = k.yaz(DUN, 'Test', 60);
  await k.send.send(id);
  degis(k, 'Test', { minutes: 45 });
  s.yazmada = ['tamam', 'hata'];
  await assert.rejects(duzelt(k, 'Test'), itiraz(/kabul etmedi/));
  assert.deepEqual([sunucuda(), kisa(k)[0], k.send.working], [[], ['Test', 45, 'changed', 'half'], {}]);
  await esitle(k);
  assert.equal(kisa(k)[0]![3], 'half');
  await duzelt(k, 'Test');
  assert.deepEqual([sunucuda(), kisa(k)[0]], [[[31, DUN, 45, 'Test']], ['Test', 45, 'done', null]]);
  // Yazma yanıtı kaybolduysa yarım kaldığı ancak yeniden okuyunca söylenir.
  degis(k, 'Test', { minutes: 30 });
  s.yazmada = ['tamam', 'kopuk'];
  await assert.rejects(duzelt(k, 'Test'), itiraz(/yanıt gelmedi/));
  assert.equal(k.send.working[id], 'unsure');
  k.saat.simdi += DAKIKA;
  await esitle(k);
  assert.deepEqual([k.send.working, kisa(k)[0]], [{}, ['Test', 30, 'changed', 'half']]);
  // Silme yanıtı kaybolup da silinmişse de öyle.
  await duzelt(k, 'Test');
  degis(k, 'Test', { minutes: 20 });
  s.yazmada = ['kayip'];
  await assert.rejects(duzelt(k, 'Test'), itiraz(/yanıt gelmedi/));
  k.saat.simdi += DAKIKA;
  await esitle(k);
  assert.deepEqual([sunucuda(), k.send.working, kisa(k)[0]![3]], [[], {}, 'half']);
});

test('iki satıra ortak kayıt: birini silmek öbürünün süresini korur', async () => {
  s.sureler = [sure(31, DUN, 75, 'Saha')];
  const k = await kur();
  k.yaz(DUN, 'Test', 30);
  k.yaz(DUN, 'Rapor', 45);
  await esitle(k);
  await sil(k, 'Test');
  assert.deepEqual([sunucuda(), kisa(k)], [[[31, DUN, 45, 'Rapor']], [['Test', 30, 'open', null], ['Rapor', 45, 'done', null]]]);
  await esitle(k);
  assert.deepEqual(kisa(k).map((x) => x[2]), ['open', 'done']);
});

test('işareti kaldırma: yalnız işaret kalkarsa GitLab değişmez, yeniden açınca ve eşitleyince de öyle kalır; yeniden tik süreyi ikilemez', async () => {
  const k = await kur(), id = k.yaz(DUN, 'Test', 60);
  await k.send.send(id);
  k.records.own.run({ type: 'work.mark', id, done: false });
  k.records.close();
  const yeni = await kur({ klasor: k.klasor, saat: k.saat });
  await esitle(yeni);
  assert.deepEqual([kisa(yeni), sunucuda().length], [[['Test', 60, 'kept', 'kept']], 1]);
  assert.equal(await yeni.send.send(id), 'there');
  assert.deepEqual([kisa(yeni)[0]![2], sunucuda().length], ['done', 1]);
  await sil(yeni, 'Test');
  assert.deepEqual([kisa(yeni), sunucuda()], [[['Test', 60, 'open', null]], []]);
  // Silinemediyse silindi gösterilmez.
  await yeni.send.send(id);
  s.yazmada = ['hata'];
  await assert.rejects(sil(yeni, 'Test'), itiraz(/kabul etmedi/));
  assert.deepEqual([kisa(yeni)[0]![2], sunucuda().length], ['done', 1]);
});
test('satırı silmek GitLab’dakini de siler, geri alınca satır işaretsiz döner', async () => {
  const k = await kur(), id = k.yaz(DUN, 'Test', 60);
  await k.send.send(id);
  await k.send.drop(id, imza(k, 'Test', clearPlan));
  assert.deepEqual([kisa(k), sunucuda()], [[], []]);
  const kac = yazilan().length;
  k.records.own.undo();
  await k.bitsin();
  assert.deepEqual([kisa(k), yazilan().length], [[['Test', 60, 'open', null]], kac]);
});

test('günü değişen satır onayla eski gününden silinip yenisine yazılır', async () => {
  const k = await kur(), id = k.yaz(DUN, 'Test', 60);
  await k.send.send(id);
  degis(k, 'Test', { day: '2026-12-23' });
  await esitle(k);
  assert.deepEqual([kisa(k), sunucuda().length], [[['Test', 60, 'changed', 'moved']], 1]);
  await duzelt(k, 'Test');
  assert.deepEqual([sunucuda(), kisa(k)[0]![3]], [[[31, '2026-12-23', 60, 'Test']], null]);
});

test('izin yoksa istek gitmez, sürüm eskiyse bir kez denenir, projede yetki yoksa nedeni yazar', async () => {
  s.izinler = ['read_api'];
  const k = await kur(), id = k.yaz(DUN, 'Test', 60);
  k.send.tick();
  for (let i = 0; i < 100 && k.send.mode === 'on'; i++) await new Promise((r) => setTimeout(r, 2));
  assert.equal(k.send.mode, 'scope');
  await assert.rejects(k.send.send(id), itiraz(/yazma izni yok/));
  assert.deepEqual(yazilan(), []);
  s.izinler = null;
  s.yetki = false;
  await k.git.connect(`${s.url}/ekip/isler/-/issues`, ANAHTAR);
  assert.equal(k.send.mode, 'on');
  await assert.rejects(k.send.send(id), itiraz(/izin vermedi/));
  assert.deepEqual([k.send.mode, k.send.working], ['on', {}]);
  s.yetki = true;
  s.surum = '15.0';
  await assert.rejects(k.send.send(id), itiraz(/15\.3/));
  assert.deepEqual([k.send.mode, sunucuda(), kisa(k)[0]![2]], ['old', [], 'open']);
});
test('anahtarın izni sonradan daraltılırsa ilk redden sonra anlaşılır', async () => {
  const k = await kur(), id = k.yaz(DUN, 'Test', 60);
  k.send.tick();
  await k.bitsin();
  assert.equal(k.send.mode, 'on');
  s.izinler = ['read_api'];
  await assert.rejects(k.send.send(id), itiraz(/izin vermedi/));
  for (let i = 0; i < 100 && k.send.mode === 'on'; i++) await new Promise((r) => setTimeout(r, 2));
  assert.deepEqual([k.send.mode, k.send.working, sunucuda()], ['scope', {}, []]);
});
test('bağlı projede olmayan iş, süresiz satır ve kapalı ayar istek göndermez; hesap değişince önceki işlem unutulur', async () => {
  const k = await kur(), baska = k.records.own.run({ type: 'work.add', day: DUN, title: 'Yan', minutes: 30, link: { project: 'baska/isler', iid: 31, url: `${s.url}/baska/isler/-/issues/31` } }).created!, bos = k.yaz(DUN, 'Süresiz', null);
  await assert.rejects(k.send.send(baska), itiraz(/bağlı projede değil/));
  await assert.rejects(k.send.send(bos), itiraz(/süre/i));
  k.records.saveSettings({ gitlab: { send: false } });
  await assert.rejects(k.send.send(bos), itiraz(/kapalı/));
  k.records.saveSettings({ gitlab: { send: true } });
  assert.deepEqual(yazilan(), []);
  const id = k.yaz(DUN, 'Test', 30);
  s.yazmada = ['kopuk'];
  await assert.rejects(k.send.send(id), itiraz(/yanıt gelmedi/));
  await k.git.connect(`${s.url}/ekip/isler/-/issues`, 'glpat-ahmet');
  await esitle(k);
  assert.deepEqual(k.send.working, {});
});
