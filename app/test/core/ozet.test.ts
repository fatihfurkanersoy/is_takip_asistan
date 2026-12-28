import { test } from 'node:test';
import assert from 'node:assert/strict';
import { oneSentence, parseAnswer, questions, tidy, type Question } from '../../src/core/brief.ts';
import { applyChanges, type State } from '../../src/core/model.ts';
import { projectStatus } from '../../src/core/status.ts';
import { an, baglam, bul, gun, ornek, projeId, PZT, sirala, yap } from './yardim.ts';

const ACIK = { status: true, day: true, tasks: true };
const sor = (s: State, izin: Partial<typeof ACIK> = ACIK, day = PZT, saat = '15:00') =>
  questions(s, { status: false, day: false, tasks: false, ...izin }, baglam(day, saat));
const kabul = (s: State, q: Question, cevap: unknown) => q.accept(s, cevap, baglam(PZT, '15:00'));
const cevapla = (s: State, q: Question, cevap: unknown) => applyChanges(s, kabul(s, q, cevap));
/** 40 A testinde iki adım işaretlenmiş hâl. */
function calisilmis() {
  const s = ornek(), t = bul(s, '40 A koruma testini yap'), [a, b] = t.steps[1]!.items;
  const s1 = yap(s, { type: 'step.done', id: t.id, step: a!.id, done: true }, baglam(PZT, '11:00')).state;
  return { s: yap(s1, { type: 'step.done', id: t.id, step: b!.id, done: true }, baglam(PZT, '11:20')).state, batarya: projeId(s, 'Batarya') };
}

test('kullanıcının son cümlesinden sonra hareket yoksa hiçbir şey sorulmaz', () => {
  assert.deepEqual(sor(ornek(), { status: true }), []);
  const { s, batarya } = calisilmis();
  const yazilmis = yap(s, { type: 'project.note', id: batarya, text: 'Sınır doğrulandı.' }, baglam(PZT, '12:00')).state;
  assert.deepEqual(sor(yazilmis, { status: true }), []);
});

test('iki ve daha çok yeni hareket tek soruda toplanır', () => {
  const { s } = calisilmis(), [q, ...kalan] = sor(s, { status: true });
  assert.equal(kalan.length, 0);
  for (const parca of ['Akım sınırı 40 A olarak belirlendi.', '20 A ölçümünü al', '40 A sınırını doğrula', 'Sıcaklık eğrisini kaydet']) assert.ok(q!.user.includes(parca), parca);
  assert.equal(sor(s, { status: true })[0]!.key, q!.key, 'hareket değişmedikçe aynı soru');
  const t = bul(s, '40 A koruma testini yap');
  const yeni = yap(s, { type: 'step.done', id: t.id, step: t.steps[1]!.items[2]!.id, done: true }, baglam(PZT, '11:40')).state;
  assert.notEqual(sor(yeni, { status: true })[0]!.key, q!.key);
});

test('cevap kullanıcının izinin yanında durur, yeni bir hareketle kendiliğinden kalkar', () => {
  const { s, batarya } = calisilmis(), [q] = sor(s, { status: true });
  const s1 = cevapla(s, q!, { cumle: 'Sınır 40 A’da doğrulandı, sıcaklık eğrisi kaldı.' }), d = projectStatus(s1, batarya, an(PZT, '15:00'));
  assert.deepEqual([d.source, d.text], ['steps', 'Sonraki adım → Sıcaklık eğrisini kaydet']);
  assert.deepEqual([d.aside!.kind, d.aside!.text], ['ai', 'Sınır 40 A’da doğrulandı, sıcaklık eğrisi kaldı.']);
  const t = bul(s1, '40 A koruma testini yap');
  const s2 = yap(s1, { type: 'step.done', id: t.id, step: t.steps[1]!.items[2]!.id, done: true }, baglam(PZT, '15:30')).state;
  assert.equal(projectStatus(s2, batarya, an(PZT, '16:00')).aside, null);
});

test('uydurma sayı, uzun ya da boş cevap gösterilmez', () => {
  const { s } = calisilmis(), [q] = sor(s, { status: true });
  for (const kotu of [{ cumle: 'Sınır 45 A’da doğrulandı.' }, { cumle: '' }, {}, null, 7, { cumle: 'çok uzun '.repeat(20) }, { cumle: 'Bir yapay zekâ modeli olarak yorum yapamam.' }]) {
    assert.deepEqual(kabul(s, q!, kotu), [], JSON.stringify(kotu));
  }
});

test('modelin süslemeleri atılır, yalnız ilk cümle kalır', () => {
  assert.equal(oneSentence('“Filtre düzeldi, test kaldı.”'), 'Filtre düzeldi, test kaldı.');
  assert.equal(oneSentence('**Filtre** düzeldi. Bundan sonra şunu öneririm: …'), 'Filtre düzeldi.');
  assert.equal(oneSentence('- Filtre düzeldi'), 'Filtre düzeldi.');
  assert.equal(oneSentence('Sürüm 2.4 hazır, saat 14.30’da denenecek.'), 'Sürüm 2.4 hazır, saat 14.30’da denenecek.');
  // Sıra sayısındaki nokta cümleyi bitirmez.
  assert.equal(oneSentence('Batarya testinin 2. Fazı bitti, rapor kaldı.'), 'Batarya testinin 2. Fazı bitti, rapor kaldı.');
  assert.equal(oneSentence('1. Kart tamam. 2. Kart kaldı.'), '1. Kart tamam.');
  assert.equal(oneSentence('Sürüm 2.4. 3 test kaldı.'), 'Sürüm 2.4.');
});

test('ham cevaptan düşünme metni ve kod çerçevesi ayıklanır', () => {
  assert.deepEqual(parseAnswer('<think>uzun {düşünce}</think>\n```json\n{"cumle":"Filtre düzeldi"}\n```'), { cumle: 'Filtre düzeldi' });
  assert.equal(parseAnswer('Filtre düzeldi.'), 'Filtre düzeldi.');
  assert.equal(parseAnswer('<think>yarım kalan'), null);
  assert.equal(parseAnswer('{"cumle": bozuk}'), null);
});

test('günün cümlesi son çalışılan günü anlatır, hafta sonunu atlar', () => {
  const s0 = ornek(), motor = projeId(s0, 'Motor ECU'), is = bul(s0, 'CAN hattını yükte test et');
  const cuma = yap(s0, { type: 'step.done', id: is.id, step: is.steps[0]!.items[0]!.id, done: true }, baglam(gun(-3), '16:00')).state;
  const s = yap(cuma, { type: 'task.add', title: 'Filtreyi düzelt', projectId: motor }, baglam(gun(-3), '10:00'));
  const s1 = yap(s.state, { type: 'task.done', id: s.created!, done: true }, baglam(gun(-3), '17:00')).state;
  const bos = applyChanges(s1, Object.values(s1.tasks).filter((t) => t.id !== is.id && t.id !== s.created).map((t) => ({ t: 'tasks' as const, id: t.id, b: t, a: null })));
  const [q] = sor(bos, { day: true });
  assert.ok(q!.user.includes('Filtreyi düzelt') && q!.user.includes('Hata sayaçlarını sıfırla') && q!.user.includes('Motor ECU'));
  const s2 = cevapla(bos, q!, { cumle: 'Filtreyi düzeltip sayaçları sıfırladın.' });
  const satir = Object.values(s2.activities).find((x) => x.kind === 'day')!;
  assert.equal(satir.text, 'Cuma: Filtreyi düzeltip sayaçları sıfırladın.');
  assert.deepEqual(projectStatus(s2, motor, an(PZT)).aside, null, 'günün cümlesi proje kartına karışmaz');
});

test('iş fikri yalnız yazılmış bir cümleye dayanıyorsa öneri olur, onaysız eklenmez', () => {
  const s = ornek(), [q] = sor(s, { tasks: true }).filter((x) => x.user.includes('Teklif pazartesi netleşecek.'));
  const kaynak = /(\d+)\. .*Teklif pazartesi netleşecek/.exec(q!.user)![1]!;
  const s1 = cevapla(s, q!, { is: 'Anten teklifinin netleştiğini kontrol et', kaynak: Number(kaynak) });
  const [o] = Object.values(s1.suggestions);
  assert.deepEqual([o!.source, o!.kind, o!.title, o!.reason], ['ai', 'task', 'Anten teklifinin netleştiğini kontrol et', '“Teklif pazartesi netleşecek.”']);
  assert.equal(Object.keys(s1.tasks).length, Object.keys(s.tasks).length);
  const s2 = sirala(s1, { type: 'suggestion.skip', id: o!.id });
  assert.deepEqual(kabul(s2, q!, { is: 'Anten teklifini yeniden iste', kaynak: Number(kaynak) }), [], 'geçilen cümleden yeniden öneri çıkmaz');
  for (const kotu of [
    { is: null, kaynak: 1 }, { is: 'Bütçe toplantısı ayarla', kaynak: Number(kaynak) }, { is: 'Teklifi iste', kaynak: 99 },
    { is: 'Anten seçeneklerini karşılaştır', kaynak: Number(kaynak) }, { is: 'Teklifi 3 gün içinde iste', kaynak: Number(kaynak) },
  ]) assert.deepEqual(kabul(s, q!, kotu), [], JSON.stringify(kotu));
});

test('yazılanın tersini söyleyen iş fikri öneri olmaz', () => {
  const s0 = ornek(), id = projeId(s0, 'Batarya'), s = yap(s0, { type: 'project.note', id, text: 'Teklifi göndermeyin, fiyatı bekliyoruz.' }, baglam(PZT, '14:00')).state;
  const q = sor(s, { tasks: true }).find((x) => x.user.includes('Teklifi göndermeyin'))!, kaynak = Number(/(\d+)\. .*Teklifi göndermeyin/.exec(q.user)![1]);
  assert.deepEqual([kabul(s, q, { is: 'Teklifi gönder', kaynak }), kabul(s, q, { is: 'Teklif fiyatını iste', kaynak }).length], [[], 1]);
});

test('kapatılan bölümün yazdıkları silinir', () => {
  const { s, batarya } = calisilmis(), s1 = cevapla(s, sor(s, { status: true })[0]!, { cumle: 'Sınır doğrulandı.' });
  assert.equal(applyChanges(s1, tidy(s1, ACIK)).activities, s1.activities);
  const s2 = applyChanges(s1, tidy(s1, { ...ACIK, status: false }));
  assert.equal(projectStatus(s2, batarya, an(PZT, '15:00')).aside, null);
  assert.deepEqual(Object.keys(s2.activities), []);
});
