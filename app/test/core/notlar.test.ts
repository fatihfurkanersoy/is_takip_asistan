import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Refusal } from '../../src/core/commands.ts';
import { applyChanges, heal, revert, type State } from '../../src/core/model.ts';
import { noteLines, noteName, noteQuestions } from '../../src/core/notes.ts';
import { search } from '../../src/core/search.ts';
import { bul, gun, ornek, projeId, PZT, sirala, yap } from './yardim.ts';

const toplanti = (s: State, title = 'CAN test sonuçları') => Object.values(s.meetings).find((m) => m.title === title)!;
/** Örnekteki CAN toplantısına not yazılmış durum. */
function notlu(text = 'Karar: hız 250 kbit') {
  const s0 = ornek(), m = toplanti(s0), r = yap(s0, { type: 'note.add', meetingId: m.id, day: PZT, text });
  return { s: r.state, m, id: r.created!, r };
}

test('toplantı notu satırlarıyla saklanır ve toplantının projesine bağlanır', () => {
  const { s, m, id, r } = notlu('  Karar: hız 250 kbit  \r\n\r\n\r\n\r\n- Rapor cuma günü ');
  assert.deepEqual(s.notes[id], {
    id, projectId: m.projectId, meetingId: m.id, day: PZT, title: '', text: 'Karar: hız 250 kbit\n\n- Rapor cuma günü', createdAt: r.state.notes[id]!.createdAt,
  });
  assert.deepEqual([r.notice, r.text, r.about], [null, 'Not kaydedildi', 'CAN test sonuçları'], 'yazarken bildirim çıkmaz');
});

test('projeye toplantısız not da yazılır, sonra değişir ve silinir', () => {
  const s0 = ornek(), motor = projeId(s0, 'Motor ECU');
  const { state, created } = yap(s0, { type: 'note.add', projectId: motor, day: PZT, title: ' Saha  notu ', text: 'Kablo gevşek' });
  assert.deepEqual([state.notes[created!]!.title, state.notes[created!]!.meetingId], ['Saha notu', null]);
  const s = sirala(state, { type: 'note.edit', id: created!, text: 'Kablo değişti' });
  assert.deepEqual([s.notes[created!]!.title, s.notes[created!]!.text], ['Saha notu', 'Kablo değişti']);
  const silinen = yap(s, { type: 'note.remove', id: created! });
  assert.deepEqual(silinen.state.notes, {});
  assert.deepEqual(applyChanges(silinen.state, revert(silinen.state, silinen.changes)), s);
});

test('boş ve sığmayacak kadar uzun not kaydedilmez, sessizce kısaltılmaz', () => {
  const s = ornek(), projectId = projeId(s, 'Motor ECU');
  assert.throws(() => yap(s, { type: 'note.add', projectId, day: PZT, text: ' \n ' }), Refusal);
  assert.throws(() => yap(s, { type: 'note.add', projectId, day: PZT, text: 'a'.repeat(20_001) }), Refusal);
});

test('toplantının projesi değişince notu da o projeye geçer', () => {
  const { s, m, id } = notlu(), batarya = projeId(s, 'Batarya');
  assert.equal(sirala(s, { type: 'meeting.edit', id: m.id, projectId: batarya }).notes[id]!.projectId, batarya);
});

test('toplantı silinince notu projede kalır ve toplantının adını taşır', () => {
  const { s, m, id } = notlu(), { state, changes } = yap(s, { type: 'meeting.remove', id: m.id });
  assert.deepEqual([state.notes[id]!.projectId, state.notes[id]!.meetingId, state.notes[id]!.title], [m.projectId, null, 'CAN test sonuçları']);
  assert.deepEqual(applyChanges(state, revert(state, changes)), s);
});

test('sahipsiz kalan not kaybolmaz, yalnız bağı kopar', () => {
  const { s, id } = notlu();
  const { [toplanti(s).id]: _, ...meetings } = s.meetings;
  const eksik: State = { ...s, meetings }, sonra = applyChanges(eksik, heal(eksik));
  assert.deepEqual([sonra.notes[id]!.meetingId, sonra.notes[id]!.text], [null, 'Karar: hız 250 kbit']);
});

const NOT = [
  'Kararlar', '- CAN hızı 250 kbit kalacak', '- Rapor cuma gününe kadar gönderilecek', '* [ ] Ahmet kablo siparişini takip edecek',
  '- Yarın 14:00’te Ayşe ile görüş', '- 40 A koruma testini yap',
].join('\n');
/** Batarya projesine yazılmış not. Projede “40 A koruma testini yap” zaten var. */
function projeNotu(text = NOT) {
  const s0 = ornek(), batarya = projeId(s0, 'Batarya'), { state: s, created } = yap(s0, { type: 'note.add', projectId: batarya, day: PZT, title: 'Saha', text });
  return { s, batarya, not: s.notes[created!]! };
}

test('notun satırları görev adayı olur: işaretler ayıklanır, gün son gün olur, listedeki iş gelmez', () => {
  const { s, not } = projeNotu(), adaylar = noteLines(s, not);
  assert.deepEqual(adaylar.map((x) => [x.title, x.due]), [
    ['Kararlar', null], ['CAN hızı 250 kbit kalacak', null], ['Rapor gönderilecek', gun(4)], ['Ahmet kablo siparişini takip edecek', null],
    ['Yarın 14:00’te Ayşe ile görüş', gun(1)],
  ]);
  assert.equal(adaylar[2]!.quote, 'Rapor cuma gününe kadar gönderilecek');
});

test('günü olmayan hafta ve bekleme sözü adaydan düşmez, satır olduğu gibi kalır', () => {
  const { s, not } = projeNotu(['Haftaya raporu yaz', 'SAHAYA GELECEK HAFTA GİT', 'Bekle: tedarikçiden yanıt', 'Tedarikçiden fiyat bekleniyor', 'Haftaya salı kabloyu değiştir', 'Haftaya kadar çizimi bitir', 'Cuma toplantısında alınan karar: hız 250 kbit'].join('\n'));
  assert.deepEqual(noteLines(s, not).map((x) => [x.title, x.due]), [
    ['Haftaya raporu yaz', null], ['SAHAYA GELECEK HAFTA GİT', null], ['Bekle: tedarikçiden yanıt', null], ['Tedarikçiden fiyat bekleniyor', null],
    ['Kabloyu değiştir', gun(8)], ['Çizimi bitir', gun(7)], ['Cuma toplantısında alınan karar: hız 250 kbit', gun(4)],
  ]);
});

test('uzun paragraf cümlelerine bölünür', () => {
  const uzun = 'Ölçümler bitti ve sonuçlar beklenen aralıkta çıktı, ekip memnun kaldı ve devam kararı alındı. Rapor yazılacak. Eğri 3.3V ile yeniden çizilecek.';
  const { s, not } = projeNotu(uzun);
  assert.deepEqual(noteLines(s, not).slice(1).map((x) => x.title), ['Rapor yazılacak', 'Eğri 3.3V ile yeniden çizilecek']);
});

test('modele notun satırları numarasıyla sorulur, cevap satırına dayanıyorsa aday olur', () => {
  const { s, not } = projeNotu(), [soru, ...kalan] = noteQuestions(s, not);
  assert.equal(kalan.length, 0);
  assert.match(soru!.user, /^3\. Rapor cuma gününe kadar gönderilecek$/m);
  assert.match(soru!.user, /Listede zaten olan işler:[\s\S]*- 40 A koruma testini yap/);
  const adaylar = soru!.read({
    isler: [
      { is: 'Raporu gönder.', satir: 3, kim: null },
      { is: 'Kablo siparişini takip et', satir: 4, kim: 'Ahmet' },
      { is: 'Rapor için 12 sayfa yaz', satir: 3, kim: null },
      { is: 'Bütçe toplantısı planla', satir: 2, kim: null },
      { is: 'Raporu Mehmet’e gönder', satir: 3, kim: 'Mehmet' },
      { is: 'Raporu gönder', satir: 3, kim: null },
      { is: '40 A koruma testini yap', satir: 6, kim: null },
      { is: 'Raporu yolla', satir: 99, kim: null },
      { is: 5 }, null,
    ],
  });
  assert.deepEqual(adaylar!.map((x) => [x.title, x.due, x.who]), [
    ['Raporu gönder', gun(4), null], ['Kablo siparişini takip et', null, 'Ahmet'], ['Raporu Mehmet’e gönder', gun(4), null],
  ], 'uydurma sayı, ilgisiz iş, yinelenen ve listede olan iş gelmez');
  assert.deepEqual([soru!.read({ isler: [] }), soru!.read('Notta iş yok.'), soru!.read(null)], [[], null, null]);
});

test('notta istenmeyen işi model “yap” diye öneremez; yapılmamış ya da unutulmaması istenen iş önerilebilir', () => {
  const dene = (satir: string, is: string) => { const { s, not } = projeNotu(satir); return noteQuestions(s, not)[0]!.read({ isler: [{ is, satir: 1, kim: null }] })!.length === 1; };
  for (const [satir, is] of [
    ['Raporu göndermeyin', 'Raporu gönder'], ['RAPORU GÖNDERMEYİN', 'Raporu gönder'], ['raporu gondermeyin', 'Raporu gönder'], ['Rapor cuma gönderilmeyecek', 'Raporu gönder'], ['Raporu müşteriye gönderme.', 'Raporu müşteriye gönder'], ['Raporu göndermemize gerek yok', 'Raporu gönder'], ['Raporu göndermemeliyiz', 'Raporun gönderilmesi'],
    ['Kartları değiştirmeyelim, ölçüm yeter', 'Kartları değiştir'], ['Test etmeyin', 'Test et'], ['Saha testi yapılmasın', 'Saha testini yap'], ['Raporu hazırlayın ama müşteriye göndermeyin', 'Raporu gönder'],
  ] as const) assert.equal(dene(satir, is), false, `${satir} → ${is}`);
  for (const [satir, is] of [
    ['Ölçüm yapılmadı', 'Ölçümü yap'], ['Raporu hâlâ göndermedik', 'Raporu gönder'], ['Raporu göndermeyi unutmayın', 'Raporu gönder'], ['Raporu göndermeden önce kontrol edin', 'Raporu kontrol et'], ['Raporu bugün göndermeyin, yarın gönderin', 'Raporu gönder'], ['Ahmet çizimi göndermesin, ben göndereceğim', 'Çizimi gönder'],
    ['Raporu hazırlayın ama müşteriye göndermeyin', 'Raporu hazırla'], ['Kabloyu sökmeyin, etiketini yapıştırın', 'Kablo etiketini yapıştır'], ['Raporu göndermeyin', 'Raporu gönderme'], ['Deneme kartını hazırla', 'Deneme kartını hazırla'],
  ] as const) assert.equal(dene(satir, is), true, `${satir} → ${is}`);
});

test('çok uzun not parça parça sorulur, hiçbir satırı atlanmaz', () => {
  const satirlar = Array.from({ length: 300 }, (_, i) => `Madde ${i + 1} için ölçüm alınacak ve sonuç tabloya yazılacak`);
  const { s, not } = projeNotu(satirlar.join('\n')), sorular = noteQuestions(s, not);
  assert.ok(sorular.length > 1);
  for (const x of satirlar) assert.equal(sorular.filter((q) => q.user.includes(x + '\n') || q.user.endsWith(x)).length, 1, x);
});

test('nottan seçilen işler tek adımda eklenir ve tek adımda geri alınır', () => {
  const { s, not, batarya } = projeNotu(), baslik = yap(s, { type: 'section.add', projectId: batarya, title: 'Saha işleri' });
  const tasks = [{ title: 'Raporu gönder', due: gun(4) }, { title: 'Kabloyu değiştir', due: null }];
  const r = yap(baslik.state, { type: 'note.tasks', id: not.id, tasks, sectionId: baslik.created });
  assert.deepEqual([r.notice, r.about], ['2 görev eklendi', 'Saha']);
  const [ilk, ikinci] = [bul(r.state, 'Raporu gönder'), bul(r.state, 'Kabloyu değiştir')];
  assert.deepEqual([ilk.projectId, ilk.sectionId, ilk.week, ilk.due], [batarya, baslik.created, PZT, gun(4)]);
  assert.ok(ilk.pos < ikinci.pos, 'seçildikleri sırayla durur');
  assert.deepEqual(applyChanges(r.state, revert(r.state, r.changes)), baslik.state);
  assert.equal(bul(yap(s, { type: 'note.tasks', id: not.id, tasks, week: null }).state, 'Kabloyu değiştir').week, null, 'yalnız projeye');
  assert.throws(() => yap(s, { type: 'note.tasks', id: not.id, tasks: [] }), Refusal);
});

test('notun adı: kendi adı, yoksa toplantısı, yoksa ilk satırı', () => {
  const { s, id } = notlu(), n = s.notes[id]!;
  assert.equal(noteName(s, n), 'CAN test sonuçları');
  assert.equal(noteName(s, { ...n, title: 'Kararlar' }), 'Kararlar');
  assert.equal(noteName(s, { ...n, meetingId: null, text: '- İlk satır\nİkinci' }), 'İlk satır');
  const uzun = 'Kablo demetinin uzunluğunu yeniden ölçüp bağlantı noktalarını işaretledikten sonra çizimi güncelle';
  assert.equal(noteName(s, { ...n, meetingId: null, text: uzun }), 'Kablo demetinin uzunluğunu yeniden ölçüp bağlantı noktalarını işaretledikten…', 'uzun satır sözcük bitince kesilir');
});

test('arama notun içindeki sözcüğü de bulur', () => {
  const { s, id, m } = notlu('Kararlar\nTermokapül yeniden bağlanacak');
  assert.deepEqual(search(s, 'termokap', PZT), [{ kind: 'note', id, title: 'CAN test sonuçları', projectId: m.projectId, day: PZT, done: false }]);
});
