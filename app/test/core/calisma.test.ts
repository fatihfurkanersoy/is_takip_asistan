import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Refusal, type Command } from '../../src/core/commands.ts';
import { addDays, type Day } from '../../src/core/dates.ts';
import { applyChanges, emptyState, heal, revert, type State, type WorkEntry } from '../../src/core/model.ts';
import { byPos } from '../../src/core/model.ts';
import {
  dayStatus, dayWork, entriesByDay, hoursProblem, markNote, markOf, readClock, readFields, readRest, readSpan, recordedDays, sameWorks, shortSpan, signedSpan, spanFields, spanRatio, usualOf, waitingOf, withWork,
  worksBetween,
} from '../../src/core/work.ts';
import { bul, ornek, projeId, PZT, sirala as pztSirala, yap as pztYap } from './yardim.ts';
import { bag, cagi, CARSAMBA, onGun, projesi, satir } from './calisma-ornek.ts';

const SALI = '2026-12-22';
const yap = (s: State, k: Command, day: Day = CARSAMBA) => pztYap(s, k, cagi(day));
const sirala = (s: State, ...k: Command[]) => k.reduce((x, c) => yap(x, c).state, s);
const gunluk = (s: State, day: Day) => dayWork(s, day);
const adlar = (s: State, day: Day) => gunluk(s, day).entries.map((e) => e.title);
const satirlar = (s: State) => Object.values(s.workEntries);
/** Bir projede tek açık görev. */
function gorevli() {
  const s1 = yap(emptyState(), { type: 'project.add', name: 'Motor ECU', color: '#ff7b61', icon: 'chip' }), projectId = s1.created!;
  const s2 = yap(s1.state, { type: 'section.add', projectId, title: 'Saha testi' });
  const s3 = yap(s2.state, { type: 'section.link', id: s2.created!, link: bag(31) });
  const s4 = yap(s3.state, { type: 'task.add', title: 'Saha testine hazırlık', projectId, sectionId: s2.created!, day: '2026-12-25', due: '2026-12-28' });
  return { s: s4.state, id: s4.created!, projectId, sectionId: s2.created! };
}

// Süre

test('süre yazıldığı gibi okunur: virgül ile iki nokta karışmaz', () => {
  const oku = (metin: string) => readSpan(metin).minutes;
  for (const [metin, dakika] of [
    ['2', 120], ['24', 1440], ['2,5', 150], ['2.5', 150], ['1,25', 75], ['0,5', 30], ['1:25', 85], ['0:45', 45], ['45 dk', 45], ['45dk', 45], ['90 dakika', 90], ['3 sa', 180],
    ['3 sa 15 dk', 195], ['3sa15dk', 195], ['3 saat 15 dakika', 195], ['3 sa 15', 195], ['3h 15m', 195], ['2,5 sa', 150], ['  2 SA  30 DK ', 150], ['2,33', 140],
  ] as const) assert.equal(oku(metin), dakika, metin);
  assert.deepEqual(readSpan('  '), { minutes: null, problem: null }, 'boş süre bilinmiyor demektir');
});

test('yanlış yazılan süre nedeniyle reddedilir, sessizce düzeltilmez', () => {
  for (const [metin, neden] of [
    ['-2', /eksi/], ['−1:30', /eksi/], ['1:75', /0 ile 59/], ['3 sa 75 dk', /0 ile 59/], ['1:5', /iki haneyle/], ['2.30', /iki türlü/], ['45', /“45 dk”/], ['0', /Sıfır/], ['0:00', /Sıfır/],
    ['25 sa', /24 saatten/], ['1500 dk', /24 saatten/], ['iki saat', /gibi yaz/], ['2,5 sa 10 dk', /gibi yaz/], ['1e2', /gibi yaz/],
  ] as const) {
    const { minutes, problem } = readSpan(metin);
    assert.equal(minutes, null, metin);
    assert.match(problem!, neden, metin);
  }
});

test('saat ve dakika alanları birlikte okunur', () => {
  const oku = (h: string, m: string) => readFields(h, m);
  assert.equal(oku('2', '').minutes, 120);
  assert.equal(oku('2', '00').minutes, 120);
  assert.equal(oku('', '45').minutes, 45);
  assert.equal(oku('1', '25').minutes, 85);
  assert.equal(oku('2,5', '').minutes, 150, 'saat alanına ondalık yazılabilir');
  assert.equal(oku('1:25', '').minutes, 85);
  assert.deepEqual(oku('', ''), { minutes: null, problem: null });
  assert.match(oku('1', '75').problem!, /0 ile 59/);
  assert.match(oku('2,5', '10').problem!, /yalnız saati/);
  assert.match(oku('0', '0').problem!, /Sıfır/);
  assert.match(oku('-1', '').problem!, /eksi/);
  assert.match(oku('1', '-5').problem!, /eksi/);
});

test('mola saat ve isteğe bağlı dakikayla okunur, sıfır mola verilmedi demektir', () => {
  for (const [h, m, dakika] of [
    ['1', '', 60], ['1', '15', 75], ['1', '00', 60], ['', '45', 45], ['0', '45', 45], ['0', '', 0], ['0', '0', 0], ['', '0', 0], ['2', '', 120], ['', '', null],
    ['1 sa', '', 60], ['1:30', '', 90], ['45 dk', '', 45], ['60 dk', '', 60], ['1 sa 15 dk', '', 75], ['1,5', '', 90], ['0 dk', '', 0], ['0:00', '', 0],
  ] as const) assert.deepEqual(readRest(h, m), { minutes: dakika, problem: null }, `${h} | ${m}`);
  // Alan eskiden dakikaydı: “60” yazana ne yazacağı söylenir, 60 saat sayılmaz.
  assert.equal(readRest('60', '').problem, '“60” saat sayılır. Dakikaysa “60 dk” yaz.');
  for (const [h, m, neden] of [['1', '75', /0 ile 59/], ['-1', '', /eksi/], ['1:30', '15', /yalnız saati/], ['1.30', '', /iki türlü/], ['bir', '', /gibi yaz/]] as const) assert.match(readRest(h, m).problem!, neden, `${h} | ${m}`);
  // Görevin süresinde sıfır yine yazılmaz.
  assert.match(readSpan('0').problem!, /Sıfır/);
  assert.match(readFields('0', '').problem!, /Sıfır/);
});

test('kayıtlı dakika alanlara ayrılıp geri okununca değişmez', () => {
  for (let dakika = 0; dakika < 1440; dakika++) {
    const { hours, minutes } = spanFields(dakika);
    assert.equal(readRest(hours, minutes).minutes, dakika);
    // Tam saatte dakika alanı boş durur.
    if (dakika % 60 === 0) assert.equal(readRest(hours, '').minutes, dakika);
  }
  assert.deepEqual([spanFields(60), spanFields(75), spanFields(5), spanFields(null)], [{ hours: '1', minutes: '00' }, { hours: '1', minutes: '15' }, { hours: '0', minutes: '05' }, { hours: '', minutes: '' }]);
});

test('giriş ve çıkış saati birkaç türlü yazılabilir, yanlış saat düzeltilmez', () => {
  for (const [metin, dakika] of [['08:30', 510], ['8:30', 510], ['8.30', 510], ['0830', 510], ['830', 510], ['8', 480], ['00:00', 0], ['23:59', 1439], ['', null], ['  ', null]] as const) {
    assert.deepEqual(readClock(metin), { minutes: dakika, problem: null }, metin);
  }
  for (const metin of ['24:00', '8:60', '8:3', 'sekiz', '8:30:00', '-8']) assert.equal(readClock(metin).problem, 'Saati 08:30 gibi yaz.', metin);
});

test('süre kısa yazılır, farkın işareti okunur', () => {
  assert.deepEqual([120, 150, 45, 0, -60].map(shortSpan), ['2 sa', '2 sa 30 dk', '45 dk', '0 sa', '−1 sa']);
  assert.deepEqual([180, -180, 0].map(signedSpan), ['+3 sa', '−3 sa', '0 sa']);
  assert.deepEqual([spanRatio(360, 540), spanRatio(0, 300), spanRatio(390, 540), spanRatio(45, 90)], ['6 / 9 sa', '0 / 5 sa', '6 sa 30 dk / 9 sa', '45 dk / 1 sa 30 dk']);
});

// Mesai

test('net mesai giriş, çıkış ve moladan çıkar, fark hemen görünür', () => {
  const s = onGun(), { net, known, left } = gunluk(s, CARSAMBA);
  assert.deepEqual([net, known, left, dayStatus(gunluk(s, CARSAMBA)).text], [540, 360, 180, '3 sa eksik']);
  assert.equal(gunluk(s, '2026-12-18').net, 690, '08:30–22:00 ve 2 saat mola 11 sa 30 dk nettir');
  assert.equal(gunluk(s, '2026-12-19').net, 540, 'cumartesi de çalışma günü olabilir');
  assert.equal(dayStatus(gunluk(s, '2026-12-19')).text, 'Tamam');
  const fazla = sirala(s, { type: 'work.add', day: '2026-12-19', title: 'Toparlanma', minutes: 60 });
  assert.equal(dayStatus(gunluk(fazla, '2026-12-19')).text, '1 sa fazla', 'kayıt kırpılmaz');
  const sifir = sirala(s, { type: 'work.day', day: CARSAMBA, kind: 'work', start: 510, end: 1110, rest: 0 });
  assert.equal(gunluk(sifir, CARSAMBA).net, 600, 'mola sıfır olabilir');
});

test('mesaisi eksik günde bilinen süre görünür, net ve fark hesaplanmaz', () => {
  const s = onGun(), w = gunluk(s, PZT);
  assert.deepEqual([w.known, w.net, w.left, dayStatus(w).text], [430, null, null, 'Mesai girilmedi']);
  const yarim = sirala(s, { type: 'work.day', day: PZT, kind: 'work', start: 510, end: null, rest: 60 });
  assert.deepEqual([gunluk(yarim, PZT).net, dayStatus(gunluk(yarim, PZT)).text], [null, 'Çıkış girilmedi']);
  assert.equal(dayStatus(gunluk(s, '2026-12-11')).text, 'Kayıt yok');
  const bos = sirala(s, { type: 'work.day', day: '2026-12-13', kind: 'work' });
  assert.equal(dayStatus(gunluk(bos, '2026-12-13')).text, 'Boş', 'kullanıcının açıkça boş bıraktığı gün');
});

test('pazar kayıtsızken tatil görünür ama kayıt oluşmaz, elle yazılan pazar olduğu gibi kalır', () => {
  const PAZAR = '2026-12-13', s0 = onGun(), durum = (s: State) => dayStatus(gunluk(s, PAZAR));
  assert.deepEqual(durum(s0), { state: 'holiday', text: 'Tatil' });
  assert.deepEqual([gunluk(s0, PAZAR).hours, recordedDays(s0).includes(PAZAR), dayStatus(gunluk(s0, '2026-12-12')).text], [null, false, 'Kayıt yok'], 'varsayılandan kayıt üretilmez, cumartesi tatil değildir');
  // Pazar çalışan iş de mesai de yazabilir. O andan sonra öbür günler gibi sayılır.
  const isli = sirala(s0, { type: 'work.add', day: PAZAR, title: 'Saha testi', minutes: 180 });
  assert.deepEqual([durum(isli).text, gunluk(isli, PAZAR).known], ['Mesai girilmedi', 180]);
  const calisilan = sirala(isli, { type: 'work.day', day: PAZAR, kind: 'work', start: 540, end: 720, rest: 0 });
  assert.deepEqual([durum(calisilan).text, gunluk(calisilan, PAZAR).net], ['Tamam', 180]);
  // Açıkça kaydedilen tür varsayılanın önündedir. Mesaisi silinince varsayılana döner.
  assert.equal(durum(sirala(s0, { type: 'work.day', day: PAZAR, kind: 'work' })).text, 'Boş');
  assert.equal(durum(sirala(s0, { type: 'work.day', day: PAZAR, kind: 'leave' })).text, 'İzinli');
  assert.equal(durum(sirala(s0, { type: 'work.day', day: PAZAR, kind: 'work', start: 540, end: 720, rest: 0 }, { type: 'work.day', day: PAZAR, kind: null })).text, 'Tatil');
});

test('cumartesiye 08:30–13:30 ve molasız gün önerilir, hafta içinin önerisi aynıdır', () => {
  const cumartesi = usualOf('2026-12-19');
  assert.deepEqual(cumartesi, { hint: [510, 810], quick: [510, 810], rest: 0 });
  assert.equal(cumartesi.quick[1] - cumartesi.quick[0] - cumartesi.rest, 300, 'net 5 saat');
  for (let i = 0; i < 5; i++) assert.deepEqual(usualOf(addDays(PZT, i)), { hint: [360, 1020], quick: [510, 1110], rest: 60 });
});

test('süresiz iş sayıca görünür, toplam nete eşitken de gün tamam sayılmaz', () => {
  const s0 = onGun(), w = gunluk(s0, SALI);
  assert.deepEqual([w.known, w.unknown, dayStatus(w).text], [480, 1, '1 sa eksik']);
  const s = sirala(s0, { type: 'work.add', day: SALI, title: 'Kısa iş', minutes: 60 });
  assert.deepEqual([gunluk(s, SALI).left, dayStatus(gunluk(s, SALI))], [0, { state: 'unknown', text: '1 süresiz kayıt' }]);
});

test('izne ya da tatile çevrilen günün saatleri ve işleri durur, geri dönülür', () => {
  const s0 = onGun(), { state: s, notice } = yap(s0, { type: 'work.day', day: SALI, kind: 'leave' }), w = gunluk(s, SALI);
  assert.equal(notice, '22 Aralık izinli oldu, yazılanlar duruyor.');
  assert.deepEqual([w.net, w.left, w.known, w.entries.length, dayStatus(w).text], [null, null, 480, 3, 'İzinli']);
  assert.deepEqual([w.hours!.start, w.hours!.end, w.hours!.rest], [510, 1110, 60]);
  const geri = sirala(s, { type: 'work.day', day: SALI, kind: 'work' });
  assert.equal(gunluk(geri, SALI).net, 540);
  assert.equal(yap(s0, { type: 'work.day', day: '2026-12-13', kind: 'holiday' }).notice, null, 'boş günde söylenecek bir şey yoktur');
});

test('yanlış güne yazılan mesai silinir, o günün işleri durur', () => {
  const s = onGun(), sonra = sirala(s, { type: 'work.day', day: SALI, kind: null }), g = gunluk(sonra, SALI);
  assert.deepEqual([g.hours, g.net, g.entries.length, dayStatus(g).text], [null, null, 3, 'Mesai girilmedi']);
  assert.deepEqual(sirala(sonra, { type: 'work.day', day: SALI, kind: null }), sonra, 'olmayan mesaiyi silmek bir şey değiştirmez');
  const bos = sirala(emptyState(), { type: 'work.day', day: SALI, kind: 'holiday' }, { type: 'work.day', day: SALI, kind: null });
  assert.deepEqual([recordedDays(bos), dayStatus(gunluk(bos, SALI)).text], [[], 'Kayıt yok']);
});

test('formda yazılan süre kaydedilmeden günün yeni hâli görünür, değişiklikte eski süre düşer', () => {
  const g = gunluk(onGun({ ilki: false }), CARSAMBA), can = g.entries.find((e) => e.minutes === 150)!;
  assert.deepEqual([withWork(g, undefined, 120).known, dayStatus(withWork(g, undefined, 120)).text], [360, '3 sa eksik']);
  assert.deepEqual([withWork(g, can, 210).known, withWork(g, can, null).known, withWork(g, can, null).unknown], [300, 90, 1]);
  assert.equal(g.known, 240, 'asıl gün değişmez');
});

test('tutarsız mesai nedeniyle reddedilir, gece kendiliğinden ertesi güne geçmez', () => {
  const yaz = (start: number | null, end: number | null, rest: number | null) => () => yap(onGun(), { type: 'work.day', day: PZT, kind: 'work', start, end, rest });
  assert.throws(yaz(1110, 510, 60), /ertesi güne yaz/);
  assert.throws(yaz(510, 510, 0), /aynı saat/);
  assert.throws(yaz(510, 570, 90), /Mola/);
  assert.throws(yaz(510, 1110, null), /0 yaz/);
  assert.throws(yaz(510, 1500, 0), /08:30 gibi/);
  assert.throws(yaz(510, 1110, -5), /Molayı/);
  assert.equal(hoursProblem({ start: 510, end: 1320, rest: 120 }), null);
});

test('gelecek ya da yanlış yazılmış bir güne çalışma yazılmaz', () => {
  const s = onGun();
  assert.throws(() => yap(s, { type: 'work.add', day: '2026-12-24', title: 'x' }), /Gelecek/);
  assert.throws(() => yap(s, { type: 'work.day', day: '2026-12-24', kind: 'leave' }), /Gelecek/);
  assert.throws(() => yap(s, { type: 'work.add', day: '0026-12-21', title: 'x' }), /Geçerli bir tarih/);
  assert.throws(() => yap(s, { type: 'work.add', day: '2026-02-30', title: 'x' }), Refusal);
});

// Görevden günlüğe

test('görev bitirmek ve günlüğe yazmak tek işlemdir, birlikte geri alınır', () => {
  const s0 = onGun({ ilki: false }), projectId = projesi(s0, 'Motor ECU');
  const { state: s1, created: id } = yap(s0, { type: 'task.add', title: 'Saha testine hazırlık', projectId, day: CARSAMBA });
  const odakta = sirala(s1, { type: 'focus.set', id: id! });
  const { state: s, changes, notice, created } = yap(odakta, { type: 'work.finish', id: id!, day: CARSAMBA, minutes: 120 });
  assert.equal(notice, 'Görev tamamlandı. 23 Aralık günlüğüne 2 sa eklendi.');
  const e = s.workEntries[created!]!, w = gunluk(s, CARSAMBA);
  assert.deepEqual([e.title, e.minutes, e.projectId, e.projectName, e.taskId, markOf(e)], ['Saha testine hazırlık', 120, projectId, 'Motor ECU', id, 'open']);
  assert.deepEqual([w.known, w.left, dayStatus(w).text, adlar(s, CARSAMBA)[0]], [360, 180, '3 sa eksik', 'Saha testine hazırlık']);
  assert.ok(s.tasks[id!]!.doneAt);
  assert.equal(s.app.app!.focus, null, 'biten iş odaktan çıkar');
  const geri = applyChanges(s, revert(s, changes));
  assert.deepEqual(geri, odakta);
  assert.deepEqual(applyChanges(geri, revert(geri, revert(s, changes))), s, 'yinele ikisini de getirir');
});

test('kayıt görevin projesini ve işini hazır alır, planını ve son gününü değiştirmez', () => {
  const { s: s0, id, projectId } = gorevli(), s = sirala(s0, { type: 'work.log', id, day: '2026-11-30', minutes: 45 }), [e] = satirlar(s);
  assert.deepEqual([e!.day, e!.projectId, e!.link], ['2026-11-30', projectId, { project: 'ekip/isler', iid: 31, url: bag(31).url }], 'başlığın GitLab işi de gelir');
  assert.deepEqual(s.tasks[id], s0.tasks[id], 'görev, günü ve son günüyle olduğu gibi durur');
  const biten = sirala(s0, { type: 'work.finish', id, day: '2026-11-30', minutes: null });
  assert.deepEqual([biten.tasks[id]!.due, biten.tasks[id]!.week, satirlar(biten)[0]!.minutes], ['2026-12-28', PZT, null], 'süre boşsa iş süresiz yazılır');
});

test('sadece bitirmek günlüğe dokunmaz', () => {
  const { s: s0, id } = gorevli(), kayitli = sirala(s0, { type: 'work.log', id, day: SALI, minutes: 180 });
  const s = sirala(kayitli, { type: 'task.done', id, done: true });
  assert.ok(s.tasks[id]!.doneAt);
  assert.deepEqual(s.workEntries, kayitli.workEntries);
});

test('saat simgesi o günün toplamını yazar: ikinci kez yazmak eklemez, değiştirir', () => {
  const { s: s0, id } = gorevli();
  const ilk = yap(s0, { type: 'work.log', id, day: SALI, minutes: 180 }), ikinci = yap(ilk.state, { type: 'work.log', id, day: SALI, minutes: 240 });
  assert.equal(ilk.notice, '22 Aralık günlüğüne 3 sa eklendi.');
  assert.equal(ikinci.notice, '22 Aralık kaydı güncellendi, 3 sa → 4 sa.');
  assert.equal(ikinci.created, ilk.created);
  const s = sirala(ikinci.state, { type: 'work.log', id, day: CARSAMBA, minutes: 120 });
  assert.deepEqual(satirlar(s).map((e) => [e.day, e.minutes]), [[SALI, 240], [CARSAMBA, 120]]);
  const ayni = yap(s, { type: 'work.log', id, day: SALI, minutes: 240 });
  assert.deepEqual([ayni.changes, ayni.notice], [[], '22 Aralık kaydı aynı kaldı, 4 sa.']);
  assert.equal(s.tasks[id]!.doneAt, null);
});

test('geçersiz süre ya da gün görevi de bitirmez', () => {
  const { s, id } = gorevli();
  for (const [day, minutes] of [[CARSAMBA, 0], [CARSAMBA, -5], [CARSAMBA, 1441], [CARSAMBA, 1.5], ['2026-12-24', 60]] as const) {
    assert.throws(() => yap(s, { type: 'work.finish', id, day, minutes }), Refusal, `${day} ${minutes}`);
  }
  const bitti = sirala(s, { type: 'work.finish', id, day: CARSAMBA, minutes: 60 });
  assert.throws(() => yap(bitti, { type: 'work.finish', id, day: CARSAMBA, minutes: 60 }), /zaten bitmiş/, 'çift tıklama ikinci kez yazmaz');
});

test('GitLab’da kapanan iş süresiyle bitirilince sorusu da yanıtlanır', () => {
  const s0 = ornek(), t = bul(s0, 'Eda ile şemayı incele');
  const soru = { id: 'gl:bitti:x', kind: 'done', source: 'gitlab', projectId: t.projectId, taskId: t.id, title: t.title, reason: 'GitLab’da kapatıldı', due: null, link: null, steps: [], state: 'open', createdAt: 1 } as const;
  const s1 = applyChanges(s0, [{ t: 'suggestions', id: soru.id, b: null, a: { ...soru, steps: [] } }]);
  const s = pztSirala(s1, { type: 'work.finish', id: t.id, day: PZT, minutes: 30 });
  assert.equal(s.suggestions[soru.id]!.state, 'taken');
});

// Serbest satırlar

test('yalnız adıyla kayıt eklenir, görev ya da iş üretilmez', () => {
  const s0 = onGun(), { state: s, created, notice } = yap(s0, { type: 'work.add', day: CARSAMBA, title: '  Saha ekibiyle   bağlantı sorununu inceledim ' });
  const e = s.workEntries[created!]!;
  assert.deepEqual([e.title, e.minutes, e.projectId, e.link, e.taskId, e.note], ['Saha ekibiyle bağlantı sorununu inceledim', null, null, null, null, '']);
  assert.equal(notice, null, 'satır zaten yerinde görünür');
  assert.equal(adlar(s, CARSAMBA).at(-1), e.title);
  assert.deepEqual([s.tasks, s.suggestions], [s0.tasks, s0.suggestions]);
  assert.throws(() => yap(s0, { type: 'work.add', day: CARSAMBA, title: '  ' }), /başlık/);
});

test('süresi sonradan düzelen işin farkı hemen değişir, başlığı benzeyen satırlar birleşmez', () => {
  const s0 = onGun(), a = yap(s0, { type: 'work.add', day: CARSAMBA, title: 'Ölçüm', minutes: 60 }), b = yap(a.state, { type: 'work.add', day: CARSAMBA, title: 'Ölçüm', minutes: 30 });
  assert.equal(adlar(b.state, CARSAMBA).filter((x) => x === 'Ölçüm').length, 2);
  const s = sirala(b.state, { type: 'work.edit', id: a.created!, minutes: 300 });
  assert.deepEqual([gunluk(b.state, CARSAMBA).left, gunluk(s, CARSAMBA).left], [90, -150]);
});

test('satır düzeltilir: metni, günü, projesi, işi ve notu görevi değiştirmez', () => {
  const { s: s0, id } = gorevli(), s1 = yap(s0, { type: 'work.log', id, day: SALI, minutes: 180 }), e = s1.created!;
  const s = sirala(s1.state, { type: 'work.edit', id: e, title: 'Saha hazırlığı, 1. gün', projectId: null, link: null, note: 'Kablolar\nyenilendi' });
  assert.deepEqual([s.workEntries[e]!.title, s.workEntries[e]!.projectName, s.workEntries[e]!.link, s.workEntries[e]!.note], ['Saha hazırlığı, 1. gün', null, null, 'Kablolar yenilendi']);
  assert.equal(s.tasks[id]!.title, 'Saha testine hazırlık');
  assert.ok(s.tasks[id]!.projectId);
  const tasindi = yap(s, { type: 'work.edit', id: e, day: '2026-12-01' });
  assert.equal(tasindi.notice, '1 Aralık gününe taşındı.');
  assert.deepEqual(yap(s, { type: 'work.edit', id: e, minutes: 180, title: 'Saha hazırlığı, 1. gün' }).changes, [], 'değişmeyen kayıt geçmişe yazılmaz');
  assert.throws(() => yap(s, { type: 'work.edit', id: e, minutes: 0 }), Refusal);
  assert.equal(yap(s, { type: 'work.remove', id: e }).notice, 'Çalışma kaydı silindi');
});

test('bir görevin aynı günde iki satırı olmaz: çakışmada kullanıcı seçmeden üzerine yazılmaz', () => {
  const { s: s0, id } = gorevli(), s1 = yap(s0, { type: 'work.log', id, day: SALI, minutes: 180 }), s2 = yap(s1.state, { type: 'work.log', id, day: CARSAMBA, minutes: 120 });
  const [eski, yeni] = [s1.created!, s2.created!];
  const s = sirala(s2.state, { type: 'work.mark', id: eski, done: true }, { type: 'work.edit', id: yeni, note: 'Kablo' });
  assert.throws(() => yap(s, { type: 'work.edit', id: yeni, day: SALI }), /22 Aralık günü için 3 sa süreli kaydı var/);
  const topla = yap(s, { type: 'work.edit', id: yeni, day: SALI, merge: 'add' }), t = satirlar(topla.state);
  assert.equal(topla.notice, '22 Aralık kaydı güncellendi, 3 sa → 5 sa.');
  assert.deepEqual([t.length, t[0]!.id, t[0]!.minutes, t[0]!.note, markNote(t[0]!)], [1, eski, 300, 'Kablo', '3 sa olarak işaretledin · Şimdi 5 sa · +2 sa · GitLab’ı kontrol et']);
  const yaz = satirlar(sirala(s, { type: 'work.edit', id: yeni, day: SALI, merge: 'replace' }));
  assert.deepEqual([yaz.length, yaz[0]!.minutes, markNote(yaz[0]!)], [1, 120, '3 sa olarak işaretledin · Şimdi 2 sa · −1 sa · GitLab’ı kontrol et']);
  // Günlükten görev seçince de aynı kural geçerlidir.
  assert.throws(() => yap(s, { type: 'work.add', day: SALI, title: 'Devam', minutes: 60, taskId: id }), /kaydı var/);
  assert.equal(satirlar(sirala(s, { type: 'work.add', day: SALI, title: 'Devam', minutes: 60, taskId: id, merge: 'add' })).find((e) => e.day === SALI)!.minutes, 240);
  const suresiz = sirala(s, { type: 'work.edit', id: yeni, minutes: null });
  assert.throws(() => yap(suresiz, { type: 'work.edit', id: yeni, day: SALI, merge: 'add' }), /toplanamaz/, 'bilinmeyen süre sıfır sayılmaz');
});

test('ikisi de girilmiş iki satır birleşince GitLab’a yeniden girilmesi istenmez', () => {
  const { s: s0, id } = gorevli(), a = yap(s0, { type: 'work.log', id, day: SALI, minutes: 180 }), b = yap(a.state, { type: 'work.log', id, day: CARSAMBA, minutes: 120 });
  const s = sirala(b.state, { type: 'work.mark', id: a.created!, done: true }, { type: 'work.mark', id: b.created!, done: true }, { type: 'work.edit', id: b.created!, day: SALI, merge: 'add' });
  assert.deepEqual(satirlar(s).map((e) => [e.minutes, markOf(e)]), [[300, 'done']]);
});

test('birleşen iki satırın notu kesilmez: sığmazsa nedeni söylenir, hiçbir şey değişmez', () => {
  const { s: s0, id } = gorevli(), a = yap(s0, { type: 'work.log', id, day: SALI, minutes: 180 }), b = yap(a.state, { type: 'work.log', id, day: CARSAMBA, minutes: 120 });
  const notlu = (ilk: string, ikinci: string) =>
    sirala(b.state, { type: 'work.edit', id: a.created!, note: ilk, marked: true }, { type: 'work.edit', id: b.created!, note: ikinci, marked: true });
  const [A, B] = ['a'.repeat(460), 'b'.repeat(37)];
  for (const merge of ['add', 'replace'] as const) {
    const tasi = { type: 'work.edit', id: b.created!, day: SALI, merge } as const, ekle = { type: 'work.add', day: SALI, title: 'Devam', minutes: 60, taskId: id, merge } as const;
    assert.equal(satirlar(sirala(notlu(A, B), tasi))[0]!.note, `${A} · ${B}`, 'tam sınırda ikisi de durur');
    const tasan = notlu(A, `${B}c`);
    assert.throws(() => yap(tasan, tasi), (e) => e instanceof Refusal && /birlikte 501 harf/.test(e.message));
    assert.throws(() => yap(notlu('a'.repeat(500), ''), { ...ekle, note: 'yeni not' }), /birlikte 511 harf/, 'yeni kaydın notu da kaybolmaz');
    assert.equal(satirlar(sirala(notlu('x'.repeat(500), 'x'.repeat(500)), tasi))[0]!.note.length, 500, 'aynı not bir kez yazılır');
    // Kullanıcının kısalttığı hâli ikisinin yerine geçer.
    const kisa = satirlar(sirala(tasan, { ...tasi, mergedNote: `${A} ve kalanı` }));
    assert.deepEqual(kisa.map((e) => [e.id, e.note]), [[a.created, `${A} ve kalanı`]]);
    assert.throws(() => yap(tasan, { ...tasi, mergedNote: 'z'.repeat(501) }), /En çok 500 harf/);
  }
  assert.throws(() => yap(s0, { type: 'work.add', day: SALI, title: 'Uzun', note: 'n'.repeat(501) }), /En çok 500 harf/, 'tek başına uzun not da sessizce kesilmez');
});

// GitLab bağı

test('birkaç kayıt aynı işe tek adımda bağlanır: tarih, süre ve GitLab kutusu değişmez', () => {
  const s0 = onGun(), secilen = [satir(s0, CARSAMBA, 'Saha testine hazırlık'), satir(s0, SALI, 'Saha testine hazırlık')], ids = secilen.map((e) => e.id);
  const islem = pztYap(s0, { type: 'work.link', ids: [...ids, ids[0]!], link: bag(18) }, cagi(CARSAMBA, '19:00'));
  assert.deepEqual(islem.changes.map((c) => [c.t, c.id, Object.keys(c.a!).sort()]), ids.map((id) => ['workEntries', id, ['link', 'updatedAt']]));
  for (const once of secilen) {
    const { link, updatedAt, ...geri } = islem.state.workEntries[once.id]!, { link: _, updatedAt: __, ...oncesi } = once;
    assert.equal(link?.iid, 18);
    assert.deepEqual(geri, oncesi);
  }
  assert.equal(satirlar(islem.state).filter((e) => e.link?.iid === 18).length, 2, 'adı aynı da olsa seçilmeyen satır bağlanmaz');
  assert.deepEqual(applyChanges(islem.state, revert(islem.state, islem.changes)), s0, 'tek geri alma ikisini de çözer');
  assert.deepEqual(yap(islem.state, { type: 'work.link', ids, link: bag(18) }).changes, [], 'zaten bağlı satır geçmişe yazılmaz');
  assert.equal(yap(islem.state, { type: 'work.link', ids: [ids[0]!], link: null }).state.workEntries[ids[0]!]!.link, null);
  assert.throws(() => yap(s0, { type: 'work.link', ids: [], link: bag(18) }), Refusal);
  assert.throws(() => yap(s0, { type: 'work.link', ids: ['yok'], link: bag(18) }), Refusal);
});

test('aynı işin öbür günleri: görevi ya da adı aynı, işi seçilmemiş satırlar, en yakın gün önce', () => {
  const { s: s0, id, projectId } = gorevli(), KABLO = 'Kablo demetini yeniledim';
  const s1 = yap(s0, { type: 'project.add', name: 'Batarya', color: '#8a97a6', icon: 'battery' });
  const s = sirala(
    s1.state,
    { type: 'work.add', day: CARSAMBA, title: KABLO, minutes: 150, projectId }, { type: 'work.add', day: SALI, title: 'kablo demetini yeniledim.', minutes: 120 },
    { type: 'work.add', day: PZT, title: KABLO, projectId }, { type: 'work.add', day: '2026-12-10', title: KABLO, minutes: 60, projectId },
    { type: 'work.add', day: CARSAMBA, title: KABLO, minutes: 30, projectId: s1.created! }, { type: 'work.add', day: SALI, title: KABLO, minutes: 45, projectId: s1.created! },
    { type: 'work.add', day: '2026-12-18', title: KABLO, projectId, link: bag(18) }, { type: 'work.add', day: SALI, title: 'Kablo demetini söktüm', projectId },
    { type: 'work.log', id, day: CARSAMBA, minutes: 60 }, { type: 'work.log', id, day: SALI, minutes: 60 }, { type: 'work.add', day: PZT, title: 'Saha testine hazırlık', projectId },
  );
  const oteki = (day: Day, title: string, minutes: number | null) => sameWorks(s, satirlar(s).find((e) => e.day === day && e.title === title && e.minutes === minutes)!).map((e) => [e.day, e.minutes]);
  assert.deepEqual(oteki(CARSAMBA, KABLO, 150), [[SALI, 120], [PZT, null], ['2026-12-10', 60]], 'başka projenin ve başka bir işe bağlı olanın satırı gelmez, süreler ayrı kalır');
  assert.deepEqual(oteki(CARSAMBA, KABLO, 30), [[SALI, 120], [SALI, 45]], 'projesi yazılmamış satır iki projeyle de aynı iş olabilir');
  const bagsiz = sirala(s, ...satirlar(s).filter((e) => e.taskId === id).map((e): Command => ({ type: 'work.link', ids: [e.id], link: null })));
  const gorevin = satirlar(bagsiz).find((e) => e.taskId === id && e.day === CARSAMBA)!;
  assert.deepEqual(sameWorks(bagsiz, gorevin).map((e) => [e.day, e.taskId === id]), [[SALI, true], [PZT, false]], 'görevden yazılmayan aynı adlı satır da gelir');
  assert.equal(sameWorks(s, satirlar(s).find((e) => e.title === KABLO)!, 1).length, 1);
});

// GitLab işareti

test('kutu yalnız kullanıcının beyanıdır: görev, iş ve süre değişmez', () => {
  const { s: s0, id } = gorevli(), s1 = yap(s0, { type: 'work.finish', id, day: CARSAMBA, minutes: 120 }), e = s1.created!;
  assert.equal(markOf(s1.state.workEntries[e]!), 'open', 'görev bitince kutu kendiliğinden işaretlenmez');
  const { state: s, changes } = yap(s1.state, { type: 'work.mark', id: e, done: true });
  assert.deepEqual(changes.map((c) => [c.t, Object.keys(c.a!)]), [['workEntries', ['markedAt', 'markedMinutes']]]);
  const issuesuz = yap(onGun(), { type: 'work.add', day: CARSAMBA, title: 'Bağsız' });
  assert.equal(markOf(sirala(issuesuz.state, { type: 'work.mark', id: issuesuz.created!, done: true }).workEntries[issuesuz.created!]!), 'done', 'iş, proje ve süre olmadan da işaretlenir');
  assert.equal(markOf(sirala(s, { type: 'work.mark', id: e, done: false }).workEntries[e]!), 'open');
});

test('işaretlendikten sonra değişen süre yeniden kontrol ister, eski hâline dönünce uyarı kalmaz', () => {
  const isaretli = (minutes: number | null, sonra: number | null) => {
    const s = onGun(), a = yap(s, { type: 'work.add', day: CARSAMBA, title: 'İş', minutes }), id = a.created!;
    const son = sirala(a.state, { type: 'work.mark', id, done: true }, { type: 'work.edit', id, minutes: sonra });
    return { s: son, id, e: son.workEntries[id]! };
  };
  const { s, id, e } = isaretli(120, 300);
  assert.equal(markNote(e), '2 sa olarak işaretledin · Şimdi 5 sa · +3 sa · GitLab’ı kontrol et');
  assert.equal(markNote(isaretli(300, 120).e), '5 sa olarak işaretledin · Şimdi 2 sa · −3 sa · GitLab’ı kontrol et');
  assert.equal(markNote(isaretli(null, 120).e), 'Süresizken işaretledin · Şimdi 2 sa · Süre değişti · GitLab’ı kontrol et', 'bilinmeyen süre sıfır sayılmaz');
  assert.equal(markNote(isaretli(120, null).e), '2 sa olarak işaretledin · Şimdi süresi yok · Süre değişti · GitLab’ı kontrol et');
  const onay = sirala(s, { type: 'work.mark', id, done: true }).workEntries[id]!;
  assert.deepEqual([markOf(onay), onay.markedMinutes, markNote(onay)], ['done', 300, null]);
  assert.equal(markOf(sirala(s, { type: 'work.edit', id, minutes: 120 }).workEntries[id]!), 'done');
});

test('kutu satırla birlikte düzeltilirse yeni süreyle işaretlenir, ikisi tek işlemdir', () => {
  const s = onGun(), id = satir(s, CARSAMBA, 'Saha testine hazırlık').id, islem = yap(s, { type: 'work.edit', id, minutes: 300, marked: true });
  assert.deepEqual([markOf(islem.state.workEntries[id]!), islem.state.workEntries[id]!.markedMinutes], ['done', 300]);
  assert.deepEqual(applyChanges(islem.state, revert(islem.state, islem.changes)), s);
  const kaldir = sirala(islem.state, { type: 'work.edit', id, marked: false });
  assert.deepEqual([markOf(kaldir.workEntries[id]!), kaldir.workEntries[id]!.minutes], ['open', 300]);
  // Süresi aynı kalan işaretin ne zaman konduğu korunur.
  const sonra = pztYap(islem.state, { type: 'work.edit', id, note: 'Fren hattı söküldü', marked: true }, cagi(CARSAMBA, '19:00')).state;
  assert.equal(sonra.workEntries[id]!.markedAt, islem.state.workEntries[id]!.markedAt);
});

test('bekleyenlerin süresi değişmiş kaydı içermez, süresizler ayrı sayılır', () => {
  const s0 = onGun();
  assert.deepEqual(waitingOf(satirlar(s0)), { count: 5, known: 675, unknown: 1, changed: 0 });
  const id = satir(s0, CARSAMBA, 'Saha testine hazırlık').id;
  const s = sirala(s0, { type: 'work.mark', id, done: true }, { type: 'work.edit', id, minutes: 300 });
  assert.deepEqual(waitingOf(satirlar(s)), { count: 4, known: 555, unknown: 1, changed: 1 });
  assert.equal(dayStatus(gunluk(s, CARSAMBA)).text, 'Tamam');
});

test('atanmamış iki günlük iş ve farklı günlerin işaretleri birbirinden bağımsızdır', () => {
  const s0 = emptyState(), ekle = (s: State, day: Day, title: string, minutes: number, no: number) => sirala(s, { type: 'work.add', day, title, minutes, link: bag(no) });
  let s = ekle(ekle(ekle(s0, PZT, 'İş #1', 345, 1), '2026-12-15', 'İş #2', 195, 2), PZT, 'İş #2', 85, 2);
  assert.equal(shortSpan(gunluk(s, PZT).known), '7 sa 10 dk');
  const ikinci = satirlar(s).filter((e) => e.link!.iid === 2);
  assert.deepEqual([ikinci.map((e) => e.day), shortSpan(ikinci.reduce((n, e) => n + e.minutes!, 0)), shortSpan(satirlar(s).reduce((n, e) => n + e.minutes!, 0))], [['2026-12-15', PZT], '4 sa 40 dk', '10 sa 25 dk']);
  s = sirala(s, { type: 'work.mark', id: ikinci[0]!.id, done: true });
  assert.deepEqual(ikinci.map((e) => markOf(s.workEntries[e.id]!)), ['done', 'open']);
});

// Toplantı

test('toplantı günlüğe bir kez yazılır, tekrarın her günü ayrıdır, katılım tek başına süre değildir', () => {
  const s0 = sirala(emptyState(), { type: 'meeting.add', title: 'Haftalık', projectId: null, day: '2026-12-16', start: 600, duration: 45, repeat: 'weekly' });
  const m = Object.values(s0.meetings)[0]!.id, katildi = sirala(s0, { type: 'meeting.attend', id: m, day: CARSAMBA, done: true });
  assert.deepEqual(katildi.workEntries, {});
  const ilk = yap(katildi, { type: 'work.meet', id: m, from: CARSAMBA, minutes: 45 }), ikinci = yap(ilk.state, { type: 'work.meet', id: m, from: CARSAMBA, minutes: 60 });
  assert.equal(ikinci.created, ilk.created);
  const s = sirala(ikinci.state, { type: 'work.meet', id: m, from: '2026-12-16', day: '2026-12-17', minutes: 30 });
  assert.deepEqual(satirlar(s).map((e) => [e.day, e.meetingDay, e.minutes, e.title]), [[CARSAMBA, CARSAMBA, 60, 'Haftalık'], ['2026-12-17', '2026-12-16', 30, 'Haftalık']]);
  assert.throws(() => yap(s, { type: 'work.meet', id: m, from: PZT, minutes: 45 }), /o gün yok/);
  // Toplantı taşınınca ya da silinince kayıt durur, aynı gün ikinci kez de yazılmaz.
  const kaydi = sirala(s, { type: 'meeting.edit', id: m, from: CARSAMBA, day: SALI });
  assert.deepEqual(satirlar(kaydi).map((e) => [e.day, e.meetingDay]), [[CARSAMBA, SALI], ['2026-12-17', '2026-12-15']]);
  const tek = yap(s, { type: 'meeting.edit', id: m, from: CARSAMBA, only: true, start: 660 });
  assert.equal(tek.state.workEntries[ilk.created!]!.meetingId, tek.created);
  const silindi = sirala(s, { type: 'meeting.remove', id: m });
  assert.deepEqual(satirlar(silindi).map((e) => [e.title, e.minutes, e.meetingId, e.meetingDay]), [['Haftalık', 60, null, null], ['Haftalık', 30, null, null]]);
});

// Kayıt bütünlüğü

const iyilesmis = (s: State) => applyChanges(s, heal(s));

test('görevi yeniden açmak, taşımak, silmek ve projeyi kaldırmak geçmiş süreyi yok etmez', () => {
  const { s: s0, id, projectId } = gorevli(), s = sirala(s0, { type: 'work.finish', id, day: SALI, minutes: 180 });
  const kayit = (x: State) => satirlar(iyilesmis(x)).map((e) => [e.title, e.minutes, e.day]);
  const once = [['Saha testine hazırlık', 180, SALI]];
  for (const k of [
    { type: 'task.done', id, done: false }, { type: 'task.edit', id, title: 'Başka ad', projectId: null }, { type: 'project.archive', id: projectId, archived: true },
    { type: 'task.remove', id }, { type: 'project.remove', id: projectId },
  ] as Command[]) assert.deepEqual(kayit(sirala(s, k)), once, k.type);
  assert.equal(satirlar(iyilesmis(sirala(s, { type: 'task.remove', id })))[0]!.taskId, null);
  const projesiz = satirlar(iyilesmis(sirala(s, { type: 'project.edit', id: projectId, name: 'Motor Kontrol' }, { type: 'project.remove', id: projectId })))[0]!;
  assert.deepEqual([projesiz.projectId, projesiz.projectName, projesiz.taskId], [null, 'Motor Kontrol', null], 'projenin son adı kayıtta kalır');
  const silinen = sirala(s, { type: 'work.remove', id: satirlar(s)[0]!.id });
  assert.ok(silinen.tasks[id], 'günlük satırını silmek görevi silmez');
});

test('ay ve yıl sınırını aşan günler doğru sırada ve bir kez gelir', () => {
  let s = emptyState();
  const yilbasi = (day: Day, title: string) => (s = yap(s, { type: 'work.add', day, title, minutes: 60 }, '2027-01-03').state);
  yilbasi('2027-01-02', 'Ocak');
  yilbasi('2026-12-30', 'Aralık');
  const gunler = worksBetween(s, '2026-12-28', '2027-01-03');
  assert.deepEqual(gunler.map((w) => w.day), ['2027-01-03', '2027-01-02', '2027-01-01', '2026-12-31', '2026-12-30', '2026-12-29', '2026-12-28']);
  assert.deepEqual(gunler.flatMap((w) => w.entries.map((e) => `${w.day} ${e.title}`)), ['2027-01-02 Ocak', '2026-12-30 Aralık']);
  assert.deepEqual(recordedDays(s), ['2027-01-02', '2026-12-30']);
});

test('satırlar yazıldıkları sırada durur, görevden gelen en üste girer', () => {
  const s = onGun(), sirali: WorkEntry[] = entriesByDay(s, CARSAMBA, CARSAMBA).get(CARSAMBA)!;
  assert.deepEqual([...entriesByDay(s, SALI, CARSAMBA).keys()].sort(), [SALI, CARSAMBA], 'aralığın dışındaki gün gelmez');
  assert.deepEqual([...sirali].sort(byPos), sirali);
  const { s: s1, id } = gorevli();
  const son = sirala(s1, { type: 'work.add', day: CARSAMBA, title: 'İlk' }, { type: 'work.add', day: CARSAMBA, title: 'İkinci' }, { type: 'work.finish', id, day: CARSAMBA, minutes: 30 });
  assert.deepEqual(adlar(son, CARSAMBA), ['Saha testine hazırlık', 'İlk', 'İkinci']);
});

test('günlük komutlarının tersi durumu birebir geri getirir', () => {
  const { s: s0, id, projectId } = gorevli();
  const s = sirala(s0, { type: 'work.log', id, day: SALI, minutes: 180 }, { type: 'work.log', id, day: CARSAMBA, minutes: 60 }, { type: 'work.day', day: SALI, kind: 'work', start: 510, end: 1110, rest: 60 }, { type: 'meeting.add', title: 'Toplantı', projectId, day: SALI, start: 600, duration: 30 });
  const e = satirlar(s).find((x) => x.day === CARSAMBA)!.id, m = Object.values(s.meetings)[0]!.id;
  for (const k of [
    { type: 'work.finish', id, day: CARSAMBA, minutes: 90 }, { type: 'work.finish', id, day: addDays(PZT, -60), minutes: null }, { type: 'work.log', id, day: SALI, minutes: 45 }, { type: 'work.meet', id: m, from: SALI, minutes: 30 },
    { type: 'work.add', day: PZT, title: 'Serbest', projectId }, { type: 'work.edit', id: e, day: PZT, title: 'Başka' }, { type: 'work.edit', id: e, day: SALI, merge: 'add' },
    { type: 'work.mark', id: e, done: true }, { type: 'work.remove', id: e }, { type: 'work.day', day: SALI, kind: 'holiday' }, { type: 'work.day', day: PZT, kind: 'work', start: 480, end: null, rest: 30 },
    { type: 'work.day', day: SALI, kind: null }, { type: 'work.edit', id: e, minutes: 75, marked: true },
  ] as Command[]) {
    const { state, changes } = yap(s, k);
    assert.ok(changes.length > 0, k.type);
    assert.deepEqual(applyChanges(state, revert(state, changes)), s, k.type);
  }
});

test('eski görevlerden kayıt üretilmez', () => {
  const s0 = ornek(), s = pztSirala(s0, { type: 'task.done', id: bul(s0, 'Eda ile şemayı incele').id, done: true });
  assert.deepEqual([Object.keys(s.workEntries).length, projeId(s, 'Motor ECU').length > 0], [Object.keys(s0.workEntries).length, true]);
});
