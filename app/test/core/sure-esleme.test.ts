// GitLab’daki süreler ile günlüğün karşılaştırılması: toplam kuralı, kesin ve belirsiz eşleşmeler, eklenen satırlar, düzeltmeler ve silinen kayıtlar.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Refusal, type Command } from '../../src/core/commands.ts';
import { applyChanges, emptyState, revert, type State } from '../../src/core/model.ts';
import { fixPlan } from '../../src/core/time-plan.ts';
import { keepBacked, noNews, reconcile, written } from '../../src/core/time-sync.ts';
import { askedOf, gapText, markOf, troublesOf } from '../../src/core/time-view.ts';
import { dayOfTime, sortTimes, timesSpan, type RawTime } from '../../src/core/timelogs.ts';
import { recordedDays, worksBetween } from '../../src/core/work.ts';
import { waitingOf, workStats } from '../../src/core/work-stats.ts';
import { workMarkdown } from '../../src/core/work-markdown.ts';
import { adres, bag, bul, ctx, esitle, gunluk, kisa, oku, satirlar, sorunlar, sure, SUNUCU, yaz, YER } from './sure-ornek.ts';
import { projeId, yap } from './yardim.ts';

const G = '2026-12-24', testVeRapor = () => gunluk([G, 'Test', 30, 31], [G, 'Rapor', 45, 31]);
/** Aynı okuma ikinci kez hiçbir şeyi değiştirmez. */
function kez(s: State, kayitlar: RawTime[], yer = {}) {
  const bir = esitle(s, kayitlar, yer), iki = esitle(bir.state, kayitlar, yer);
  assert.deepEqual(iki.changes, [], 'ikinci okuma değişiklik çıkarmaz');
  return bir;
}

test('gün: tarihiyle yazılan süre o günündür, saatiyle gelen bu bilgisayarın gününe düşer', () => {
  const onceki = process.env.TZ;
  process.env.TZ = 'Europe/Istanbul';
  try {
    assert.equal(dayOfTime('2026-12-20T00:00:00Z'), '2026-12-20');
    assert.equal(dayOfTime('2026-12-20T00:00:00-05:00'), '2026-12-20');
    assert.equal(dayOfTime('2026-12-20T20:59:59Z'), '2026-12-20');
    assert.equal(dayOfTime('2026-12-20T21:00:01Z'), '2026-12-21');
    assert.equal(dayOfTime('2026-12-20T23:30:00.123+03:00'), '2026-12-20');
    // Yeni sürümün takvimi, tarayıcının gece yarısını gönderir.
    assert.equal(dayOfTime('2026-12-19T21:00:00Z'), '2026-12-20');
  } finally {
    if (onceki === undefined) delete process.env.TZ;
    else process.env.TZ = onceki;
  }
  for (const kotu of ['', 'dün', '2026-12-20', '2026-13-01T10:00:00Z', '2026-02-30T00:00:00Z', '2026-12-20T25:00:00Z', '2026-12-20T10:00:00']) assert.equal(dayOfTime(kotu), null, kotu);
});
test('aralık iki takvim ayıdır, kısa ayda ayın son gününden başlar', () => {
  assert.deepEqual(['2026-12-25', '2026-12-31', '2026-04-30', '2027-01-15'].map((g) => timesSpan(g)[0]), ['2026-10-25', '2026-10-31', '2026-02-28', '2026-11-15']);
});

test('başkasının süresi, başka projenin aynı numaralı işi ve birleştirme isteği alınmaz', () => {
  const r = oku([
    sure(1, 31, G, 60), sure(2, 31, G, 480, '', { username: 'ece' }), sure(3, 31, G, 60, '', { issue: { iid: 31, title: 'Yan iş', url: adres(31, 'baska/isler'), labels: [] } }),
    sure(4, 31, G, 60, '', { issue: { iid: 31, title: 'Benzer yol', url: adres(31, 'ust/ekip/isler'), labels: [] } }), sure(5, 5, G, 60, '', { issue: null, merge: true }), sure(6, 31, '2026-10-24', 60), sure(7, 31, '2026-12-26', 60), sure(8, 31, G, 0),
  ]);
  assert.deepEqual([r.logs.map((t) => t.no), r.blind, r.whole, r.site, r.scope], [[1], [], true, 'git.test', 'ekip/isler|deniz']);
  // Sunucunun kendine verdiği ad ve kurulduğu klasör farklı olabilir, projenin yolu aynı olmalıdır.
  const yolu = (server: string, url: string) => sortTimes({ times: [sure(1, 31, G, 60, '', { issue: { iid: 31, title: 'A', url, labels: [] } })], unread: 0, total: 1 }, { ...YER, server }).logs.length;
  assert.deepEqual([yolu('http://10.0.0.5', 'https://git.sirket.test/Ekip/Isler/-/work_items/31'), yolu('https://sirket.test/gitlab', 'https://sirket.test/gitlab/ekip/isler/-/issues/31'), yolu('https://sirket.test/gitlab', 'https://sirket.test/ekip/isler/-/issues/31')], [1, 1, 0]);
});

test('eksik okuma hiçbir şeyi değiştirmez, işi görünmeyen kaydın günü de olduğu gibi kalır', () => {
  const s = gunluk([G, 'Test', 30, 31, true]);
  for (const ek of [{ unread: 1 }, { total: 9 }]) assert.deepEqual(esitle(s, [sure(1, 32, G, 60, 'Çizim')], {}, ek).changes, []);
  assert.deepEqual(esitle(s, [sure(1, 32, 'dün', 60)]).changes, [], 'günü okunamayan kayıt');
  const kor = [sure(1, 32, G, 60, 'Çizim'), sure(2, 9, G, 60, '', { issue: null }), sure(3, 32, '2026-12-23', 20, 'Kart')];
  assert.deepEqual(kisa(kez(s, kor).state), [['Kart', 20, 'done', 20, null], ['Test', 30, 'hand', null, null]]);
});

test('tek 1 sa 15 dk iki satırı birlikte karşılar: ikisi de işaretlenir, satırlar ve metinler durur', () => {
  const { state, news } = kez(testVeRapor(), [sure(1, 31, G, 75, 'Saha işleri')]);
  assert.deepEqual(kisa(state), [['Test', 30, 'done', 30, null], ['Rapor', 45, 'done', 45, null]]);
  assert.deepEqual([satirlar(state).map((e) => e.source!.ids), news.matched.length, news.added.length, sorunlar(state)], [[[1], [1]], 2, 0, []]);
  assert.deepEqual(waitingOf(state, satirlar(state), (e) => markOf(e, state.timeLogs)), { count: 0, known: 0, unknown: 0, changed: 0 });
});
test('ayrı ayrı girilmiş süreler kendi satırlarına bağlanır, açıklamaları farklı olsa da', () => {
  for (const [a, b] of [['Test', 'Rapor'], ['', ''], ['sabah', 'öğleden sonra']]) {
    const { state } = kez(testVeRapor(), [sure(2, 31, G, 45, b), sure(1, 31, G, 30, a)]);
    assert.deepEqual(satirlar(state).map((e) => [e.title, e.source!.ids, e.markedMinutes]), [['Test', [1], 30], ['Rapor', [2], 45]]);
  }
});
test('hiç giriş yoksa ikisi de bekler, yalnız test girilmişse rapor bekler', () => {
  assert.deepEqual(esitle(testVeRapor(), []).changes, []);
  for (const ad of ['Test', '']) assert.deepEqual(kisa(kez(testVeRapor(), [sure(1, 31, G, 30, ad)]).state), [['Test', 30, 'done', 30, null], ['Rapor', 45, 'open', null, null]]);
});
test('hangi satıra ait olduğu belirsiz süre sorulur, eklenmez ve işaretlemez', () => {
  const s = testVeRapor(), { state, news } = kez(s, [sure(1, 31, G, 60, '')]);
  assert.deepEqual([kisa(state).map((x) => x[2]), sorunlar(state), news], [['open', 'open'], [['ask', '', 'Test', 'Rapor']], noNews()]);
  assert.deepEqual([...askedOf(troublesOf(state)).keys()], satirlar(state).map((e) => e.id), 'sorulan satırlar gönderilmez');
  // Süresi teste, adı rapora uyan kayıt da sorulur.
  assert.deepEqual(sorunlar(esitle(s, [sure(1, 31, G, 30, 'Rapor yazımı')]).state), [['ask', 'Rapor yazımı', 'Test', 'Rapor']]);
  const log = troublesOf(state)[0]!.key, secilen = yaz(state, { type: 'time.match', log, entry: bul(state, 'Rapor').id });
  assert.deepEqual([kisa(secilen), sorunlar(secilen)], [[['Test', 30, 'open', null, null], ['Rapor', 45, 'changed', 60, 'over']], [['over', 'Rapor']]]);
  assert.deepEqual(esitle(secilen, [sure(1, 31, G, 60, '')]).changes, []);
  const ayri = yaz(state, { type: 'time.apart', log });
  assert.deepEqual([kisa(ayri).at(-1), sorunlar(ayri)], [['Motor ECU — Termokapül okuma', 60, 'done', 60, null], []]);
  assert.deepEqual(esitle(ayri, [sure(1, 31, G, 60, '')]).changes, []);
  assert.throws(() => yaz(ayri, { type: 'time.match', log, entry: bul(ayri, 'Test').id }), (e: unknown) => e instanceof Refusal && /zaten eşleşmiş/.test(e.message));
});

test('günlük boşsa her kayıt kendi açıklamasıyla ayrı ve işaretli bir satır olur', () => {
  const s = yaz(emptyState(), { type: 'project.add', name: 'Motor ECU', color: '#ff7b61', icon: 'chip' }), kayitlar = [sure(1, 31, G, 30, 'Test'), sure(2, 31, G, 45, 'Rapor'), sure(3, 31, '2026-12-23', 20)];
  const { state, news } = kez(s, kayitlar);
  assert.deepEqual(kisa(state), [['Termokapül okuma', 20, 'done', 20, null], ['Test', 30, 'done', 30, null], ['Rapor', 45, 'done', 45, null]]);
  assert.deepEqual([news.added.length, satirlar(state).map((e) => e.projectId === projeId(s, 'Motor ECU')), satirlar(state)[1]!.link, satirlar(state)[1]!.source], [3, [true, true, true], bag(31), { site: 'git.test', scope: 'ekip/isler|deniz', ids: [1], day: G, iid: 31, minutes: 30 }]);
  assert.deepEqual(Object.keys(state.workDays), [], 'giriş, çıkış ve mola uydurulmaz');
});
test('ada sığmayan açıklamanın tamamı notta durur, 24 saati aşan kayıt eklenmez', () => {
  const uzun = 'Uzun açıklama '.repeat(17).trim(), { state } = kez(emptyState(), [sure(1, 31, G, 30, uzun), sure(2, 32, G, 1441, 'Bayram')]);
  assert.deepEqual([satirlar(state).length, satirlar(state)[0]!.title.length <= 200, satirlar(state)[0]!.note], [1, true, uzun]);
  assert.deepEqual(sorunlar(state), [['long', 'Bayram']]);
  assert.deepEqual(sorunlar(yaz(state, { type: 'time.leave', id: 'git.test/2' })), []);
});

test('90 dakikalık iş GitLab’da 60 ise 30 dakika eksiktir, toplamlar eşit olsa da iki fark iki satırdadır', () => {
  const s = gunluk([G, 'Kayıtları inceleme', 90, 31], [G, 'Rapor', 30, 32]), { state } = kez(s, [sure(1, 31, G, 60, 'Kayıtları inceleme'), sure(2, 32, G, 60)]);
  assert.deepEqual(kisa(state), [['Kayıtları inceleme', 90, 'changed', 60, 'short'], ['Rapor', 30, 'changed', 60, 'over']]);
  assert.equal(troublesOf(state).length, 2);
  // Süreyi düzeltmek farkı okuma beklemeden kaldırır.
  const duzgun = yaz(state, { type: 'work.edit', id: bul(state, 'Rapor').id, minutes: 60 });
  assert.deepEqual(kisa(duzgun)[1], ['Rapor', 60, 'done', 60, null]);
  // GitLab’a elle eklenen 30 dakika ayrı bir çalışma olarak alınmaz.
  const tam = kez(state, [sure(1, 31, G, 60, 'Kayıtları inceleme'), sure(2, 32, G, 60), sure(3, 31, G, 30, 'ek')]).state;
  assert.deepEqual([kisa(tam)[0], bul(tam, 'Kayıtları inceleme').source!.ids], [['Kayıtları inceleme', 90, 'done', 90, null], [1, 3]]);
});
test('süresi de adı da başka olan kayıt ayrı bir çalışmadır, süresi yazılmamış satır sıfır sayılmaz', () => {
  const { state } = kez(gunluk([G, 'Rapor', 45, 31]), [sure(1, 31, G, 60, 'Kart çizimi')]);
  assert.deepEqual(kisa(state), [['Rapor', 45, 'open', null, null], ['Kart çizimi', 60, 'done', 60, null]]);
  const bos = kez(gunluk([G, 'Rapor', null, 31], [G, 'Test', 30, 31]), [sure(1, 31, G, 30, 'Test'), sure(2, 31, G, 20, 'Rapor')]).state;
  assert.deepEqual(kisa(bos), [['Rapor', null, 'changed', 20, 'blank'], ['Test', 30, 'done', 30, null]]);
});

test('elle atılmış işaretler: karşılığı bulunan doğrulanır, bulunmayan silinmez, kontrol istenir', () => {
  const s = gunluk([G, 'Test', 30, 31, true], [G, 'Rapor', 45, 31], ['2026-12-23', 'Kart', 60, 32, true], ['2026-12-22', 'Bağsız iş', 15, null, true]);
  const { state } = kez(s, [sure(1, 31, G, 30, 'başka sözcükler')]);
  assert.deepEqual(kisa(state), [['Bağsız iş', 15, 'hand', null, null], ['Kart', 60, 'changed', 0, 'gone'], ['Test', 30, 'done', 30, null], ['Rapor', 45, 'open', null, null]]);
  assert.equal(bul(state, 'Kart').markedAt, bul(s, 'Kart').markedAt);
  // Okunan aralığın dışındaki satıra dokunulmaz.
  assert.deepEqual(esitle(s, [], { from: '2026-12-24' }).state.workEntries[bul(s, 'Kart').id], bul(s, 'Kart'));
  // “Böyle kalsın” denince sayılmaz, sonra GitLab’a girilirse yine bulunur.
  const kalan = yaz(state, { type: 'time.leave', id: bul(state, 'Kart').id });
  assert.deepEqual([sorunlar(kalan), kisa(kalan)[1]![2]], [[], 'changed']);
  assert.deepEqual(kisa(kez(kalan, [sure(1, 31, G, 30, 'başka sözcükler'), sure(2, 32, '2026-12-23', 60)]).state)[1], ['Kart', 60, 'done', 60, null]);
});
test('“Böyle kalsın” süre değişince yeniden sorulur', () => {
  const { state } = esitle(gunluk([G, 'Test', 90, 31]), [sure(1, 31, G, 60)]), id = bul(state, 'Test').id, kalan = yaz(state, { type: 'time.leave', id });
  assert.deepEqual([sorunlar(state), sorunlar(kalan), kisa(kalan)[0]!.at(-1)], [[['short', 'Test']], [], 'short']);
  assert.deepEqual(sorunlar(yaz(kalan, { type: 'work.edit', id, minutes: 120 })), [['short', 'Test']]);
});

test('kendi gününde bağsız yazılmış aynı çalışma olabilecek kayıt sorulur, ayrı satır açılmaz', () => {
  const { state } = kez(gunluk([G, 'Şarj eğrisi raporu', 40]), [sure(2, 32, G, 45, 'Şarj eğrisi raporu')]);
  assert.deepEqual([satirlar(state).length, sorunlar(state)], [1, [['ask', 'Şarj eğrisi raporu', 'Şarj eğrisi raporu']]]);
  const son = yaz(state, { type: 'time.match', log: 'git.test/2', entry: bul(state, 'Şarj eğrisi raporu').id });
  assert.deepEqual([kisa(son), bul(son, 'Şarj eğrisi raporu').link], [[['Şarj eğrisi raporu', 40, 'changed', 45, 'over']], bag(32)]);
  assert.deepEqual(esitle(son, [sure(2, 32, G, 45, 'Şarj eğrisi raporu')]).changes, []);
  // Adı da süresi de tutmayan bağsız satır soru çıkarmaz.
  assert.deepEqual(sorunlar(esitle(gunluk([G, 'Lehim', 60]), [sure(1, 31, G, 45, 'Çizim')]).state), []);
});

test('başka günün satırıyla hiçbir kayıt eşleşmez: süresi aynı ve tikli olsa da kendi gününe eklenir, uyarı çıkmaz', () => {
  for (const [dk, isaretli, ozet] of [[60, false, 'Bu bir testtir.'], [20, true, 'Bu bir testtir.'], [60, true, ''], [45, false, 'Rastgele ad']] as const) {
    const { state, news } = kez(gunluk(['2026-12-24', 'Rastgele ad', dk, 31, isaretli]), [sure(1, 31, '2026-12-21', 60, ozet)]);
    assert.deepEqual([satirlar(state).map((e) => e.day), news.added.length], [['2026-12-21', '2026-12-24'], 1], `${dk} ${ozet}`);
    assert.deepEqual(sorunlar(state).filter(([t]) => t !== 'gone'), [], `${dk} ${ozet}`);
    assert.deepEqual(satirlar(state)[1]!.source?.ids ?? [], [], 'öbür günün satırına dokunulmaz');
  }
});

test('adı da süresi de aynı olan başka günün satırı yalnız haber verilir: kayıt kendi günündedir, “Sorun yok, kalsın” ikisini de bırakır', () => {
  const kayitlar = [sure(1, 31, '2026-12-21', 300, 'Kart ölçümü')], { state } = kez(gunluk(['2026-12-24', 'kart ölçümü', 300]), kayitlar), [t] = troublesOf(state), satir = satirlar(state)[1]!;
  assert.deepEqual([satirlar(state).map((e) => [e.day, markOf(e, state.timeLogs)]), sorunlar(state)], [[['2026-12-21', 'done'], ['2026-12-24', 'open']], [['twin', 'Kart ölçümü', 'kart ölçümü']]]);
  assert.ok(askedOf(troublesOf(state)).has(satir.id), 'karar verilene kadar öbür satır gönderilmez, aynı süre iki kez yazılmasın');
  const kalan = yaz(state, { type: 'time.leave', id: t!.key });
  assert.deepEqual([satirlar(kalan).length, sorunlar(kalan), askedOf(troublesOf(kalan)).size, esitle(kalan, kayitlar).changes], [2, [], 0, []]);
  // Fazla olan silinince, süresi ya da adı değişince uyarı kendiliğinden kalkar.
  for (const k of [{ type: 'work.remove', id: satir.id }, { type: 'work.edit', id: satir.id, minutes: 240 }, { type: 'work.edit', id: satir.id, title: 'Rapor' }] as const) assert.deepEqual(sorunlar(yaz(state, k)), [], k.type);
  // Kendi kaydını bulan satır da artık aynısı değildir. Başka işin satırı hiç aday olmaz.
  assert.deepEqual(sorunlar(esitle(yaz(state, { type: 'work.edit', id: satir.id, link: bag(31) }), [...kayitlar, sure(2, 31, '2026-12-24', 300, 'Kart ölçümü')]).state), []);
  assert.deepEqual(sorunlar(esitle(gunluk(['2026-12-24', 'Kart ölçümü', 300, 32]), kayitlar).state), []);
});

test('1.11.0’ın başka günle sorduğu kayıt, ilk eşitlemede kendi gününe geçer', () => {
  const kayitlar = [sure(1, 31, '2026-12-21', 300, 'Yeni yazılan')], s = gunluk(['2026-12-24', 'Rastgele ad', 300, 31]), okunan = esitle(s, kayitlar).state;
  // Önceki sürümün bıraktığı hâl: satır yok, kayıt 24 Aralık için soruluyor.
  const kalan = bul(okunan, 'Rastgele ad'), log = Object.values(okunan.timeLogs)[0]!, eski: State = { ...okunan, workEntries: { [kalan.id]: kalan }, timeLogs: { [log.id]: { ...log, ask: [kalan.id], leftAt: null } } };
  assert.deepEqual(sorunlar(eski), [['ask', 'Yeni yazılan', 'Rastgele ad']]);
  const { state } = kez(eski, kayitlar);
  assert.deepEqual([satirlar(state).map((e) => [e.day.slice(8), e.title]), sorunlar(state)], [[['21', 'Yeni yazılan'], ['24', 'Rastgele ad']], []]);
});

test('GitLab’da değişen ve silinen kayıt haberde yazar, önceki süresi satırda durur', () => {
  const ilk = esitle(emptyState(), [sure(1, 31, G, 30, 'Çizim'), sure(2, 31, G, 45, 'Lehim')]), son = esitle(ilk.state, [sure(1, 31, G, 60, 'Çizim')]);
  const [cizim, lehim] = [bul(son.state, 'Çizim'), bul(son.state, 'Lehim')];
  assert.deepEqual([ilk.news.added.length, son.news], [2, { added: [], matched: [], changed: [cizim.id], gone: [lehim.id] }]);
  assert.deepEqual([cizim.minutes, cizim.source!.was?.minutes, lehim.minutes, lehim.source!.was?.minutes, lehim.source!.gone], [60, 30, 45, 45, true]);
  assert.deepEqual(esitle(son.state, [sure(1, 31, G, 60, 'Çizim')]).news, noNews());
});

test('eksi düzeltme: birbirini götüren alınmaz, tek kaydı düzelten ondan düşer, belirsizi sorulur', () => {
  assert.deepEqual(satirlar(kez(emptyState(), [sure(1, 31, '2026-12-23', 60), sure(2, 31, G, -60)]).state), []);
  assert.deepEqual(kisa(kez(emptyState(), [sure(1, 31, G, 120, 'Test'), sure(2, 31, G, -30)]).state), [['Test', 90, 'done', 90, null]]);
  // Sonradan gelen düzeltme, GitLab’dan gelmiş satırın süresini de değiştirir; elle yazılan satırda fark görünür.
  const alinan = esitle(emptyState(), [sure(1, 31, G, 120, 'Test')]).state, yazilan = esitle(gunluk([G, 'Test', 120, 31]), [sure(1, 31, G, 120, 'Test')]).state;
  assert.deepEqual(kisa(kez(alinan, [sure(1, 31, G, 120, 'Test'), sure(2, 31, G, -30)]).state), [['Test', 90, 'done', 90, null]]);
  assert.deepEqual(kisa(kez(yazilan, [sure(1, 31, G, 120, 'Test'), sure(2, 31, G, -30)]).state), [['Test', 120, 'changed', 90, 'over']].map((x) => [x[0], x[1], x[2], x[3], 'short']));
  const iki = kez(emptyState(), [sure(1, 31, G, 60, 'Test'), sure(2, 31, G, 45, 'Rapor'), sure(3, 31, G, -15)]).state;
  assert.deepEqual([kisa(iki).map((x) => x[1]), sorunlar(iki)], [[60, 45], [['minus', '', 'Test', 'Rapor']]]);
  const dusen = yaz(iki, { type: 'time.match', log: 'git.test/3', entry: bul(iki, 'Rapor').id });
  assert.deepEqual([kisa(dusen)[1], sorunlar(dusen)], [['Rapor', 30, 'done', 30, null], []]);
  assert.deepEqual(esitle(dusen, [sure(1, 31, G, 60, 'Test'), sure(2, 31, G, 45, 'Rapor'), sure(3, 31, G, -15)]).changes, []);
  // Toplam eksiyle birlikte tutuyorsa sorulacak bir şey yoktur.
  assert.deepEqual(sorunlar(kez(testVeRapor(), [sure(1, 31, G, 60, 'a'), sure(2, 31, G, 30, 'b'), sure(3, 31, G, -15)]).state), []);
});

test('GitLab’da silinen kayıt günlükten silinmez, işareti de kaldırılmaz; yeni numarayla dönerse bulunur', () => {
  const bir = esitle(emptyState(), [sure(1, 31, G, 30, 'Test'), sure(2, 31, G, 45, 'Rapor')]).state, { state } = kez(bir, [sure(2, 31, G, 45, 'Rapor')]);
  assert.deepEqual(kisa(state), [['Test', 30, 'changed', 0, 'gone'], ['Rapor', 45, 'done', 45, null]]);
  assert.deepEqual(kisa(kez(state, [sure(2, 31, G, 45, 'Rapor'), sure(3, 31, G, 30, 'Test')]).state), [['Test', 30, 'done', 30, null], ['Rapor', 45, 'done', 45, null]]);
  // İki kayıttan biri silinirse satırın payı azalır.
  const cift = esitle(gunluk([G, 'Test', 90, 31]), [sure(1, 31, G, 60), sure(2, 31, G, 30)]).state;
  assert.deepEqual(kisa(kez(cift, [sure(1, 31, G, 60)]).state), [['Test', 90, 'changed', 60, 'short']]);
});

test('işareti kaldırılan satırın tiki geri konmaz, kaydı yeniden eklenmez, süresi gönderileceklere katılmaz', () => {
  const kayit = [sure(1, 31, G, 60, 'Test')], bir = esitle(gunluk([G, 'Test', 60, 31]), kayit).state, id = bul(bir, 'Test').id, kalkan = yaz(bir, { type: 'work.mark', id, done: false });
  assert.deepEqual([kisa(kalkan), sorunlar(kalkan), waitingOf(kalkan, satirlar(kalkan), (e) => markOf(e, kalkan.timeLogs)).count], [[['Test', 60, 'kept', 60, 'kept']], [['kept', 'Test']], 0]);
  assert.deepEqual(esitle(kalkan, kayit).changes, []);
  assert.deepEqual(kisa(yaz(kalkan, { type: 'work.mark', id, done: true })), [['Test', 60, 'done', 60, null]]);
  // GitLab’dan da silinince satır yeniden gönderilebilir.
  assert.deepEqual(kisa(kez(kalkan, []).state), [['Test', 60, 'open', null, null]]);
});
test('ortak kayıtta satırın payı kendisinindir: biri değişince yalnız onda fark çıkar, yeni satır eskileri yeniden göndertmez', () => {
  const kayit = [sure(1, 31, G, 75)], bir = esitle(testVeRapor(), kayit).state, degisen = yaz(bir, { type: 'work.edit', id: bul(bir, 'Test').id, minutes: 40 }, { type: 'work.add', day: G, title: 'Kart', minutes: 20, link: bag(31) });
  assert.deepEqual(kisa(degisen), [['Test', 40, 'changed', 30, 'short'], ['Rapor', 45, 'done', 45, null], ['Kart', 20, 'open', null, null]]);
  assert.deepEqual(esitle(degisen, kayit).changes, []);
});

test('gizlenen satır hiçbir hesapta görünmez, kaydı yeniden eklenmez, geri konunca eskisi gibidir', () => {
  const kayit = [sure(1, 31, G, 60, 'Test'), sure(2, 31, G, 45, 'Rapor')], bir = esitle(emptyState(), kayit).state, id = bul(bir, 'Test').id, gizli = yaz(bir, { type: 'work.hide', id });
  assert.deepEqual([kisa(gizli).map((x) => x[0]), worksBetween(gizli, G, G)[0]!.known, recordedDays(gizli), sorunlar(gizli)], [['Rapor'], 45, [G], []]);
  assert.ok(!workMarkdown(gizli, G, G).text.includes('Test'));
  assert.deepEqual(esitle(gizli, kayit).changes, []);
  const { hiddenAt: _, ...eski } = gizli.hiddenWorks[id]!;
  assert.deepEqual(eski, bul(bir, 'Test'));
  const geri = yaz(gizli, { type: 'work.unhide', id });
  assert.deepEqual([kisa(geri).map((x) => x[0]), Object.keys(geri.hiddenWorks)], [['Test', 'Rapor'], []]);
  assert.throws(() => yaz(gunluk([G, 'Elle', 5]), { type: 'work.hide', id: 'yok' }), Refusal);
});

test('günü ya da işi değişen satır GitLab’daki yerini unutmaz', () => {
  const kayit = [sure(1, 31, G, 60, 'Test')], bir = esitle(gunluk([G, 'Test', 60, 31]), kayit).state, id = bul(bir, 'Test').id;
  for (const ek of [{ day: '2026-12-23' }, { link: bag(32) }, { link: null }]) {
    const s = yaz(bir, { type: 'work.edit', id, ...ek });
    assert.deepEqual([sorunlar(s), esitle(s, kayit).changes], [[['moved', 'Test']], []]);
  }
  // Karşılığı zaten bulunamamış işaret, yeni gününde baştan aranır.
  const yok = esitle(gunluk([G, 'Test', 60, 31, true]), []).state, tasinan = yaz(yok, { type: 'work.edit', id: bul(yok, 'Test').id, day: '2026-12-23' });
  assert.deepEqual([bul(yok, 'Test').source!.gone, bul(tasinan, 'Test').source], [true, null]);
  assert.deepEqual(kisa(kez(tasinan, [sure(1, 31, '2026-12-23', 60)]).state), [['Test', 60, 'done', 60, null]]);
});

test('iki günün satırı birleşince toplam tutsa da eşleşmiş sayılmaz: GitLab’daki gün durur, farkın üç çıkışı vardır', () => {
  const [SAL, CAR] = ['2026-12-22', '2026-12-23'], kayit = [sure(1, 31, SAL, 30, 'Kalibrasyon'), sure(2, 31, CAR, 60, 'Kalibrasyon')];
  const s0 = yap(emptyState(), { type: 'task.add', title: 'Kalibrasyon', projectId: null, link: { ...bag(31), state: 'opened', due: null, spent: 0, estimate: 0 } }, ctx()), gorev = s0.created!;
  const bir = esitle(yaz(s0.state, { type: 'work.log', id: gorev, day: SAL, minutes: 30 }, { type: 'work.log', id: gorev, day: CAR, minutes: 60 }), kayit).state, [sali, carsamba] = satirlar(bir);
  const { state: s, changes } = yap(bir, { type: 'work.edit', id: carsamba!.id, day: SAL, merge: 'add' }, ctx()), e = satirlar(s)[0]!;
  assert.deepEqual([kisa(s), sorunlar(s), gapText(e, 'moved', s.timeLogs, G)], [[['Kalibrasyon', 90, 'changed', 90, 'moved']], [['moved', 'Kalibrasyon']], 'GitLab’da 1 sa 23 Ara gününde']);
  assert.deepEqual(esitle(s, kayit).changes, [], 'yenilemek farkı ne gizler ne büyütür');
  assert.deepEqual([workStats(s, worksBetween(s, SAL, CAR)).proven, workMarkdown(s, SAL, CAR).text.includes('- [ ] (1 saat 30 dk) Kalibrasyon · GitLab’da 1 sa 23 Ara gününde')], [0, true]);
  // 1. GitLab’a uygula: yerinde duran 30 dakikaya dokunulmaz, 60 dakika bir kez taşınır.
  const plan = fixPlan(s, e);
  assert.deepEqual([plan.remove.map((t) => t.no), plan.add.map((a) => [a.day, a.link.iid, a.minutes])], [[2], [[SAL, 31, 60]]]);
  assert.deepEqual(kisa(esitle(s, [sure(1, 31, SAL, 30, 'Kalibrasyon'), sure(3, 31, SAL, 60, 'Kalibrasyon')]).state), [['Kalibrasyon', 90, 'done', 90, null]]);
  // 2. GitLab’daki dağılıma dön: iki gün, iki satır. Geri alınınca tek satır döner, hiçbir kayıt iki satırda kalmaz.
  const ayri = yap(s, { type: 'time.spread', entry: e.id }, ctx()), geri = applyChanges(ayri.state, keepBacked(ayri.state, revert(ayri.state, ayri.changes)));
  assert.deepEqual([satirlar(ayri.state).map((x) => [x.day, x.minutes, x.taskId, x.source!.ids]), sorunlar(ayri.state), esitle(ayri.state, kayit).changes], [[[SAL, 30, gorev, [1]], [CAR, 60, gorev, [2]]], [], []]);
  assert.deepEqual(geri, s);
  // 3. Böyle kalsın: uyarı sayılmaz, satır yine doğrulanmış olmaz.
  const kalan = yaz(s, { type: 'time.leave', id: e.id }), ozet = workStats(kalan, worksBetween(kalan, SAL, CAR));
  assert.deepEqual([sorunlar(kalan), kisa(kalan)[0]![2], ozet.proven, ozet.waiting.changed], [[], 'changed', 0, 0]);
  // Birleştirmeyi geri almak iki satırı da kendi kaydıyla getirir.
  assert.deepEqual(satirlar(applyChanges(s, keepBacked(s, revert(s, changes)))).map((x) => [x.id, x.source!.ids]), [[sali!.id, [1]], [carsamba!.id, [2]]]);
});

test('ortak kaydı azalan satırlar: kalan 15 dakika kimseye yazılmaz, üç not da durur, eksik 75 dakikadır', () => {
  const uc = [sure(1, 31, G, 75), sure(2, 31, G, 15)], az = [sure(2, 31, G, 15)];
  const bir = esitle(gunluk([G, 'Isı ölçümü', 30, 31], [G, 'Kablo', 30, 31], [G, 'Rapor', 30, 31], ['2026-12-23', 'Gönderilmemiş', 20, 31]), uc).state, { state: s, news } = kez(bir, az), notlar = () => satirlar(s).slice(1);
  assert.deepEqual([notlar().map((e) => [e.minutes, e.source!.minutes]), notlar()[0]!.source!.pool!.total, notlar()[0]!.source!.pool!.was, news.changed.length], [[[30, 0], [30, 0], [30, 0]], 15, 90, 1]);
  assert.deepEqual([kisa(s).map((x) => x[2]), troublesOf(s).map((t) => [t.kind, 'rows' in t && t.rows.length])], [['open', 'changed', 'changed', 'changed'], [['pool', 3]]]);
  assert.equal(workStats(s, worksBetween(s, G, G)).proven, 0);
  // GitLab’ı düzelt: gerçek fark tek ortak kayıttır. Yazılınca da, yanıtı kaybolup sonradan okununca da üç satır tamamlanır.
  const plan = fixPlan(s, notlar()[1]!), [ek] = plan.add;
  assert.deepEqual([plan.remove, plan.add.map((a) => [a.minutes, a.summary])], [[], [[75, 'Isı ölçümü, Kablo, Rapor']]]);
  const yeni = sure(3, 31, G, 75, ek!.summary), yazilan = applyChanges(s, written(s, ek!.entry, oku([yeni]).logs[0]!, ctx(), ek!.mates));
  for (const x of [yazilan, esitle(s, [...az, yeni]).state]) assert.deepEqual([kisa(x).slice(1).map((y) => [y[1], y[2], y[3]]), esitle(x, [...az, yeni]).changes] as const, [[[30, 'done', 30], [30, 'done', 30], [30, 'done', 30]], []]);
  // Yerel değerleri koru: yeniden okununca seçim durur, GitLab yeniden değişince sorulur.
  const kalan = yaz(s, { type: 'time.leave', id: notlar()[0]!.id });
  assert.deepEqual([sorunlar(kalan), esitle(kalan, az).changes, sorunlar(kez(kalan, [sure(4, 31, G, 10)]).state).length], [[], [], 1]);
  // Kalanın kime ait olduğunu kullanıcı söyler: öbürlerinin karşılığı yoktur, yeniden gönderilebilirler.
  const secilen = yaz(s, { type: 'time.claim', entry: bul(s, 'Kablo').id });
  assert.deepEqual([kisa(secilen).slice(1), esitle(secilen, az).changes], [[['Isı ölçümü', 30, 'open', null, null], ['Kablo', 30, 'changed', 15, 'short'], ['Rapor', 30, 'open', null, null]], []]);
  // Süreleri düzelten kullanıcı toplamı tutturunca da dağılım bellidir.
  const elle = yaz(s, ...notlar().map((e): Command => ({ type: 'work.edit', id: e.id, minutes: 5 })));
  assert.deepEqual([kisa(elle).slice(1).map((x) => [x[1], x[2]]), sorunlar(elle)], [[[5, 'done'], [5, 'done'], [5, 'done']], []]);
});
test('ortak kayda eklenen süre dağıtılmadan bekler, yalnız bir satırın olan kayıt silinince pay ondan düşer', () => {
  const bir = esitle(testVeRapor(), [sure(1, 31, G, 75)]).state, cok = kez(bir, [sure(1, 31, G, 90)]).state;
  assert.deepEqual([satirlar(cok).map((e) => e.source!.minutes), satirlar(cok)[0]!.source!.pool!.total, fixPlan(cok, satirlar(cok)[0]!).add.map((a) => a.minutes)], [[30, 45], 90, [30, 45]]);
});

test('eski sürümden alınan satırların numaraları korunur, projesi ve sahibi ilk okumada dolar', () => {
  const bir = esitle(emptyState(), [sure(1, 31, G, 30, 'a'), sure(2, 31, G, 45, 'b')]).state, e = bul(bir, 'a');
  // 1.10.0 aynı işin aynı gündeki sürelerini tek satırda toplardı.
  const eski: State = { ...emptyState(), workEntries: { [e.id]: { ...e, title: 'Termokapül okuma', minutes: 75, markedMinutes: 75, source: { site: 'git.test', ids: [1, 2], day: G, minutes: 75 } } } };
  const { state, news } = kez(eski, [sure(1, 31, G, 30, 'a'), sure(2, 31, G, 45, 'b')]);
  assert.deepEqual([kisa(state), news, satirlar(state)[0]!.source], [[['Termokapül okuma', 75, 'done', 75, null]], noNews(), { site: 'git.test', ids: [1, 2], day: G, minutes: 75, scope: 'ekip/isler|deniz', iid: 31 }]);
  // Başka hesabın okuması bu satırlara dokunmaz.
  const baska = reconcile(state, sortTimes({ times: [], unread: 0, total: 0 }, { ...YER, user: 'ece' }), ctx()).changes;
  assert.deepEqual([baska.filter((c) => c.t === 'workEntries'), baska.filter((c) => c.t === 'timeLogs' && !c.a).length], [[], 2]);
});
test('projesiz gelen süreler, proje ya da etiketi sonradan eklenince yerini bulur; kullanıcının düzelttiği satıra dokunulmaz', () => {
  const { state } = kez(emptyState(), [sure(1, 31, G, 30), sure(2, 32, G, 45, 'Rapor'), sure(3, 33, G, 60, 'Destek')]);
  const nerede = (s: State) => satirlar(s).map((e) => [e.title, e.projectName]);
  assert.deepEqual(nerede(state), [['Motor ECU — Termokapül okuma', null], ['Rapor', null], ['Destek', null]]);
  const ekle = (s: State, name: string) => yaz(s, { type: 'project.add', name, color: '#e8705a', icon: 'engine' });
  let s = ekle(ekle(state, 'Motor ECU'), 'Hücre');
  assert.deepEqual(nerede(s), [['Termokapül okuma', 'Motor ECU'], ['Rapor', null], ['Destek', null]]);
  s = yaz(s, { type: 'project.label', id: projeId(s, 'Hücre'), label: 'S3::Batarya' });
  assert.deepEqual(nerede(s)[1], ['Rapor', 'Hücre']);
  s = ekle(yaz(s, { type: 'work.edit', id: bul(s, 'Destek').id, title: 'Destek işi' }), 'Toplantı & Destek');
  assert.deepEqual(nerede(s)[2], ['Destek işi', null]);
});
test('aynı iş iki güne bölünmüşse her gün kendi toplamıyla karşılaştırılır, başka projenin aynı numaralı işi karışmaz', () => {
  const s = yaz(gunluk(['2026-12-23', 'Test', 60, 31], [G, 'Test', 90, 31]), { type: 'work.add', day: G, title: 'Yan', minutes: 30, link: bag(31, { project: 'baska/isler', url: adres(31, 'baska/isler') }) });
  const { state } = kez(s, [sure(1, 31, '2026-12-23', 60), sure(2, 31, G, 60)]);
  assert.deepEqual(kisa(state), [['Test', 60, 'done', 60, null], ['Test', 90, 'changed', 60, 'short'], ['Yan', 30, 'open', null, null]]);
  assert.equal(SUNUCU, YER.server);
});
