import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULTS, systemOf } from '../../src/core/ai-prompts.ts';
import type { Pref } from '../../src/core/ai-memory.ts';
import { compose, fits, guess, guessTokens, judge, readAnswer, type Part, type Subject, type Verdict } from '../../src/core/assist.ts';
import { issueForm } from '../../src/core/issue-form.ts';
import { groupLabels, rank, type PoolIssue } from '../../src/core/match.ts';
import { changedIn, safeFix } from '../../src/core/wording.ts';

const is = (iid: number, title: string, tie: PoolIssue['tie'] = 'assigned', labels: string[] = []): PoolIssue =>
  ({ iid, title, labels, link: { project: 'ekip/isler', iid, url: `https://git.test/ekip/isler/-/issues/${iid}` }, tie, people: [{ username: 'deniz', name: 'Deniz' }], done: null, due: null, at: iid, projectId: null });
const isler = [is(12, 'KTR | Kablo demeti çizimi', 'assigned', ['S1::Donanım', 'S3::Mekanik']), is(31, 'Pompa sürücüsü | Basınç sensörü kalibrasyonu', 'team', ['S1::Yazılım', 'S2::Geliştirme'])];
const tercih = (n: number): Pref => ({ id: `p${n}`, kind: 'issue', terms: [`terim${n}`], text: '', iid: 12, projectId: null, uses: 1, pinned: false, made: 0, at: 0 });
const konu = (ek: Partial<Subject> = {}): Subject => ({ text: 'KTR için yedek pil kartını tasarladım', project: 'KTR', issues: isler, labels: groupLabels(isler), prefs: [], ...ek });
const HEPSI: Part[] = ['match', 'issue', 'text'], GENIS = { capacity: 200_000, shortenAt: 80 };
const oku = (yanit: object | string, ek: Partial<Subject> = {}, parts = HEPSI) => readAnswer(typeof yanit === 'string' ? yanit : JSON.stringify(yanit), parts, konu(ek));
const yok = { eslesme: 'yok', is: null, baslik: null, s1: null, s2: null, s3: null, metin: null };

test('tek istek: yönergeler, sabit kurallar ve yalnız gereken veri', () => {
  const c = compose(HEPSI, konu(), undefined, GENIS), veri = JSON.parse(c.user);
  assert.deepEqual(Object.keys(veri), ['calisma', 'proje', 'isler', 'etiketler']);
  assert.deepEqual(veri.isler[0], { no: 12, baslik: 'KTR | Kablo demeti çizimi', kimin: 'bana atanmış', kisiler: ['@deniz'], etiketler: ['S1::Donanım', 'S3::Mekanik'] });
  assert.deepEqual(veri.etiketler, { S1: ['S1::Donanım', 'S1::Yazılım'], S2: ['S2::Geliştirme'], S3: ['S3::Mekanik'] });
  assert.ok(!c.user.includes('http'), 'adres modele gitmez');
  assert.equal(c.system, systemOf(undefined, HEPSI), 'sistem metni yönergelerden kurulur, başka cümle eklenmez');
  assert.deepEqual([fits(c), c.cuts], [true, []]);
  assert.deepEqual((c.schema as { required: string[] }).required, ['eslesme', 'is', 'baslik', 's1', 's2', 's3', 'metin']);
  assert.equal(c.tokens, guessTokens(c.system) + guessTokens(c.user));
});

test('istenmeyen bölüm ne sorulur ne de verisi gider', () => {
  const bul = compose(['match'], konu(), undefined, GENIS), yazim = compose(['text'], konu(), undefined, GENIS);
  assert.deepEqual((bul.schema as { required: string[] }).required, ['eslesme', 'is']);
  assert.ok(!('etiketler' in JSON.parse(bul.user)) && !bul.system.includes(DEFAULTS.issue.own));
  assert.deepEqual(JSON.parse(yazim.user), { calisma: konu().text, proje: 'KTR' });
});

test('sığmayan istek kısalır: önce ayrıntı, sonra tercih; çalışma ve iş numaraları kalır', () => {
  const uzun = Array.from({ length: 15 }, (_, i) => is(i + 1, `KTR | ${'Uzun bir iş adı '.repeat(8)}${i}`, 'assigned', ['S1::Donanım', 'Çok uzun bir etiket adı']));
  const s = konu({ issues: uzun, prefs: [1, 2, 3, 4, 5].map(tercih) }), genis = compose(HEPSI, s, undefined, GENIS);
  assert.deepEqual([genis.cuts, genis.prefs.length], [[], 5]);
  const boy = genis.tokens + 900, dar = compose(HEPSI, s, undefined, { capacity: boy, shortenAt: 80 });
  assert.ok(fits(dar) && dar.tokens + 900 <= boy * 0.8, `${dar.tokens}`);
  assert.deepEqual([dar.cuts, dar.system], [['işlerin kişileri ve etiketleri', '5 tercih', '15 iş adının 50 harften sonrası'], genis.system], 'ne çıktığı söylenir, yönergeler kısalmaz');
  assert.deepEqual(compose(HEPSI, s, undefined, { capacity: boy, shortenAt: 95 }).cuts, ['işlerin kişileri ve etiketleri'], 'yetince durur');
  const cok = compose(HEPSI, s, undefined, { capacity: 3000, shortenAt: 80 }), veri = JSON.parse(cok.user);
  assert.deepEqual([fits(cok), cok.cuts], [true, ['işlerin kişileri ve etiketleri', '5 tercih', '15 iş adının 50 harften sonrası']]);
  assert.deepEqual([veri.isler.map((i: { no: number }) => i.no), veri.calisma, cok.prefs], [uzun.map((i) => i.iid), s.text, []]);
  assert.equal(fits(compose(HEPSI, s, undefined, { capacity: 2048, shortenAt: 80 })), false, 'sığmıyorsa istek yok');
  assert.ok(fits(compose(HEPSI, s, undefined, { capacity: boy, shortenAt: 0 })));
  assert.equal(fits(compose(HEPSI, s, undefined, { capacity: boy - 1, shortenAt: 0 })), false, 'kısaltma kapalıysa sığmayan istek gönderilmez');
  assert.ok(fits(compose(HEPSI, konu(), undefined, { capacity: 0, shortenAt: 80 })), 'kapasite bilinmiyorken de çalışır');
});

test('yanıt: yalnız gönderilen iş, yalnız bilinen etiket', () => {
  assert.deepEqual(oku({ ...yok, eslesme: 'guclu', is: 12 }), { match: 'strong', iid: 12, title: null, labels: { S1: null, S2: null, S3: null }, mates: null, text: null });
  assert.equal(oku({ ...yok, eslesme: 'guclu', is: 99 }), null, 'gönderilmeyen numara');
  assert.equal(oku({ ...yok, eslesme: 'belirsiz', is: 99 }), null);
  assert.equal(oku({ ...yok, eslesme: 'guclu' }), null, 'numarasız güçlü eşleşme');
  assert.equal(oku({ ...yok, is: 12 })!.match, 'unsure', 'hem yok hem numara');
  const y = oku({ ...yok, baslik: 'KTR | Yedek Pil Kartı Tasarımı', s1: 's1::donanım', s2: 'S2::Uydurma', s3: null })!;
  assert.deepEqual([y.match, y.title, y.labels], ['none', 'KTR | Yedek Pil Kartı Tasarımı', { S1: 'S1::Donanım', S2: null, S3: null }]);
});

test('bozuk yanıttan karar çıkmaz', () => {
  for (const y of ['', 'Uygun iş yok.', '[]', 'null', '{"eslesme": 3}', '{"is": 12}', '{"eslesme": "yok", "baslik": {"x": 1}}', '{"eslesme": "guclu", "is": "https://kotu.test/12"}']) assert.equal(oku(y), null, y);
  assert.equal(oku('```json\n{"eslesme": "guclu", "is": 12}\n```')!.iid, 12, 'kod bloğu içindeki JSON okunur');
  assert.equal(oku('{}', {}, ['text']), null);
  assert.equal(oku('{"metin": null}', {}, ['text'])!.text, null);
});

test('başlık: tek satır, adressiz ve metne dayanır', () => {
  const baslik = (b: string, ek: Partial<Subject> = {}) => oku({ ...yok, baslik: b }, ek)!.title;
  assert.equal(baslik('  “KTR | Yedek Pil\n Kartı”  '), 'KTR | Yedek Pil Kartı');
  assert.equal(baslik('KTR | Yedek Pil https://kotu.test'), null);
  assert.equal(baslik('KTR | Yedek Pil Kartı 2027'), null, 'uydurulmuş sayı');
  assert.equal(baslik('Bambaşka Bir Konu'), null);
  assert.equal(baslik('KTR | Yedek Pil Kartı', { avoid: 'KTR | Yedek Pil Kartı' }), null, 'beğenilmeyen başlık yinelenmez');
});

test('başlık yolda eksilmez: geçerli olan forma harfi harfine gider, yapılan işi yazmayan önerilmez', () => {
  const baslik = (b: string | null, ek: Partial<Subject> = {}) => oku({ ...yok, baslik: b }, ek)!.title, yer = { url: 'https://git.test', project: 'ekip/isler' };
  const uzun = (n: number) => `KTR | Yedek pil kartı ${'ğ'.repeat(n)}`.slice(0, n);
  for (const tam of [
    'KTR | Yedek pil kartı tasarımı', 'KTR | Yedek pil & şarj | güç kartı', 'KTR | Çığ, İĞÜŞÖÇ ığüşöç: yedek pil + %10 #3?', '[KTR] Yedek pil kartı', 'Yedek pil kartı', '“Yedek” pil “kartı”', uzun(255),
  ]) {
    assert.equal(baslik(tam, { text: 'KTR için 10 yedek pil kartını tasarladım, 3 kez denedim' }), tam);
    assert.equal(new URL(issueForm(yer, { title: tam, template: null, labels: [], version: null }).url).searchParams.get('issue[title]'), tam);
  }
  assert.equal(baslik('KTR | 3*3 tuş takımı', { text: 'KTR 3*3 tuş takımını denedim' }), 'KTR | 3*3 tuş takımı');
  assert.deepEqual(['**KTR | Yedek pil kartı**', '*KTR | Yedek pil kartı*', '`KTR` | Yedek pil kartı …'].map((b) => baslik(b)), Array(3).fill('KTR | Yedek pil kartı'), 'yalnız biçim işaretleri atılır');
  assert.equal(baslik(uzun(256)), null, 'sığmayan başlık kesilip önerilmez');
  for (const yarim of [null, '', '  ', 'KTR', 'KTR |', 'KTR | …', 'KTR | ...', 'KTR|', 'KTR:', 'KTR —', '[KTR]', '[KTR] [Yedek pil]', 'KTR | Yedek pil |', '**KTR |**', '“KTR |”']) assert.equal(baslik(yarim), null, JSON.stringify(yarim));
  assert.equal(baslik('Pompa sürücüsü', { text: 'Pompa sürücüsünü denedim', project: 'Pompa sürücüsü' }), null, 'projenin adı tek başına başlık değildir');
});

test('karar: modelin güveni tek başına yetmez, yerelde güçlü iş varken “yok” sayılmaz', () => {
  const sira = (metin: string) => rank(metin, { scope: '', issues: isler, at: 0 }, { projects: [], projectId: null, prefs: [] });
  const karar = (metin: string, match: 'strong' | 'unsure' | 'none', iid: number | null = null) => {
    const v = judge({ match, iid }, sira(metin));
    return { is: v.issue?.iid ?? null, yakin: v.near.map((i) => i.iid), yok: v.none };
  };
  assert.deepEqual(karar('Kablo demetini çizdim', 'strong', 12), { is: 12, yakin: [], yok: false });
  assert.deepEqual(karar('Basınç sensörünü kalibre ettim', 'strong', 31), { is: 31, yakin: [], yok: false });
  assert.deepEqual(karar('Pompa toplantısına katıldım', 'strong', 31).is, null, 'ekip işinde yerel kanıt şart');
  assert.deepEqual(karar('Raporu yazdım', 'strong', 12), { is: null, yakin: [12], yok: false }, 'metinle ortak yanı yok');
  assert.deepEqual(karar('Pil kartını tasarladım', 'none'), { is: null, yakin: [], yok: true });
  assert.deepEqual(karar('Pompa sürücüsü basınç sensörü kalibrasyonu', 'none'), { is: null, yakin: [31], yok: false });
  assert.deepEqual(karar('Kablo demetini çizdim', 'unsure', 12), { is: null, yakin: [12], yok: false });
});

test('karar: yakın iki iş varsa en çok üç seçenek çıkar, tek ve açık iş bile yalnız açıksa kesindir', () => {
  const coz = ({ issue, near, none, sure }: Verdict) => ({ is: issue?.iid ?? null, yakin: near.map((i) => i.iid), yok: none, kesin: sure });
  const sira = (metin: string, liste: PoolIssue[], closed = false) => rank(metin, { scope: '', issues: liste, at: 0 }, { projects: [], projectId: null, prefs: [], closed });
  const benzer = [1, 2, 3, 4].map((n) => is(n, `KTR | Güç kartı ısı ölçümü ${['', 'tekrarı', 'raporu', 'hazırlığı'][n - 1]}`.trim())), metin = 'KTR güç kartı ısı ölçümü';
  for (const v of [guess(sira(metin, benzer)), judge({ match: 'unsure', iid: 1 }, sira(metin, benzer))]) assert.deepEqual([v.issue, v.near.length, v.sure, v.none], [null, 3, false, false]);
  const iki = [is(1, 'ABC | Güç kartı ısı testi'), is(2, 'DEF | Güç kartı ısı testi')];
  assert.deepEqual(coz(judge({ match: 'strong', iid: 1 }, sira('Güç kartının ısı testini yaptım', iki))), { is: null, yakin: [1, 2], yok: false, kesin: false }, 'model birini seçse de ikisi de sorulur');
  assert.deepEqual(coz(judge({ match: 'strong', iid: 1 }, sira('ABC güç kartının ısı testini yaptım', iki))), { is: 1, yakin: [], yok: false, kesin: true });
  // Model yokken eldeki bilgi: açık olan kesindir, zayıf ortaklık hiç gösterilmez, “uygun iş yok” denmez.
  assert.deepEqual(coz(guess(sira('Kablo demeti çizimi', isler))), { is: 12, yakin: [], yok: false, kesin: true });
  assert.deepEqual(coz(guess(sira('Yıllık izin planı', isler))), { is: null, yakin: [], yok: false, kesin: false });
  const kapali = isler.map((i) => ({ ...i, done: 'closed' as const }));
  assert.deepEqual([coz(guess(sira('Kablo demeti çizimi', kapali, true))), coz(judge({ match: 'strong', iid: 12 }, sira('Kablo demetini çizdim', kapali, true))).kesin], [{ is: 12, yakin: [], yok: false, kesin: false }, false]);
});

test('açık olmayan işin durumu modele de söylenir', () => {
  const durumlar = (['closed', 'finished', 'gone', null] as const).map((done, n) => ({ ...is(n + 1, `KTR | İş ${n}`), done })), veri = JSON.parse(compose(['match'], konu({ issues: durumlar }), undefined, GENIS)!.user);
  assert.deepEqual(veri.isler.map((i: { durum?: string }) => i.durum), ['Kapalı', '%100 tamamlandı', 'Son okumada yok', undefined]);
});

test('yazım düzeltmesi: anlamı, kodu, sayıyı ya da adı değiştiren gösterilmez', () => {
  const dene = (once: string, sonra: unknown) => safeFix(once, sonra);
  assert.equal(dene('Karttaki hatalari düzeltim', 'Karttaki hataları düzelttim'), 'Karttaki hataları düzelttim');
  assert.equal(dene('ktr kartında ki hatayı buldum', 'KTR kartındaki hatayı buldum'), 'KTR kartındaki hatayı buldum', 'kısaltma büyüyebilir');
  assert.equal(dene('rs-485 ve can-fd hattını ölçtüm', 'RS-485 ve CAN-FD hattını ölçtüm'), 'RS-485 ve CAN-FD hattını ölçtüm', 'tireli ve rakamlı olanı da');
  assert.equal(dene('Sensör-KTR kablosunu taktim', 'Sensör-KTR kablosunu taktım'), 'Sensör-KTR kablosunu taktım');
  assert.equal(dene('Sensör/KTR hattını ölctüm', 'Sensör/KTR hattını ölçtüm'), 'Sensör/KTR hattını ölçtüm');
  assert.equal(dene('Kartı test ettim', '“Kartı test ettim.”'), null, 'yalnız nokta');
  assert.equal(dene('kartı test ettim', 'Kartı test ettim'), null, 'yalnız ilk harf');
  assert.equal(dene('Kartı test ettim', null), null);
  assert.equal(dene('3 kartı test etim', '4 kartı test ettim'), null, 'sayı');
  assert.equal(dene('KTR kartını test etim', 'Ktr kartını test ettim'), null, 'kod');
  assert.equal(dene('RS-485 hattını test etim', 'rs-485 hattını test ettim'), null, 'küçülen kod');
  assert.equal(dene('rs-485 hattını test etim', 'RS-422 hattını test ettim'), null, 'başka kod');
  assert.equal(dene('Kartı test etim', 'KTR kartını test ettim'), null, 'eklenen kod');
  assert.equal(dene('Kartı Ayşe ile test etim', 'Kartı Aysel ile test ettim'), null, 'ad');
  assert.equal(dene('Ölçümü yapmadim', 'Ölçümü yaptım'), null, 'olumsuzluk');
  assert.equal(dene('Kartı test etim', 'Kart doğrulama faaliyetleri kapsamında testler icra edilmiştir'), null, 'kurumsal dil');
  assert.equal(dene('@ahmet ile kartı test etim', '@Ahmet ile kartı test ettim'), null, 'kullanıcı adı');
  assert.deepEqual(changedIn('Masada ki vidaları değiştirdm', 'Masadaki vidaları değiştirdim'), [{ text: 'Masadaki', changed: true }, { text: 'vidaları', changed: false }, { text: 'değiştirdim', changed: true }]);
});

test('yazım düzeltmesi olumsuzluğu, kişiyi, zamanı, bağlacı, yönü ve sayıyı çevirmez', () => {
  const ayri = (ciftler: string) => ciftler.split('\n').map((x) => x.split('→').map((y) => y.trim()) as [string, string]);
  for (const [once, sonra] of ayri(`Gönderme → Gönder
    Ölçüm yok → Ölçüm var
    Raporu göndermem → Raporu gönderirim
    Kartları yeniden test etme → Kartları yeniden test et
    Ayşe raporu yazdı → Ayça raporu yazdı
    Test ettim ve gönderdim → Test ettim veya gönderdim
    RAPORU GÖNDERME → RAPORU GÖNDER
    raporu gonderme → raporu gönder
    Raporu göndermeyin → Raporu gönderin
    Raporu gönder → Raporu gönderme
    Sensör çalışmıyor → Sensör çalışıyor
    Sensör çalışıyor → Sensör çalışmıyor
    Raporu yazamadım → Raporu yazdım
    Raporu yazmadım → Raporu yazamadım
    Kartı takmadan ölçtüm → Kartı takarak ölçtüm
    Toplantı iptal değil → Toplantı iptal
    Kablolu bağlantıyı denedim → Kablosuz bağlantıyı denedim
    Raporu ayşe yazdı → Raporu ayça yazdı
    Selin raporu yazdı → Selim raporu yazdı
    raporu selin yazdı → raporu Selim yazdı
    Tuna kartı söktü → Tuana kartı söktü
    Ölçtüm ama yazmadım → Ölçtüm ve yazmadım
    Kartı ya da kabloyu değiştir → Kartı ve kabloyu değiştir
    Fren hariç hepsini test ettim → Fren dahil hepsini test ettim
    Testten önce ölçtüm → Testten sonra ölçtüm
    Yarın test edeceğim → Bugün test edeceğim
    Cuma günü ölçtüm → Cumartesi günü ölçtüm
    Test ettim → Test edeceğim
    Test ediyorum → Test ediyordum
    Raporu gönderirim → Raporu gönderdim
    Kartı test etti → Kartı test ettim
    Kartı test ettik → Kartı test ettim
    Rapor gönderildi → Rapor gönderdi
    İki kartı test ettim → Üç kartı test ettim
    On kartı test ettim → Ön kartı test ettim
    Kartları test ettim → Kartı test ettim
    Kartınızı test ettim → Kartımızı test ettim
    Kabloyu sensöre bağladım → Kabloyu sensörde bağladım
    Kabloyu kartta denedim → Kabloyu karta denedim
    Kabloyu sensörden söktüm → Kabloyu sensöre söktüm
    Akım ölçümü yaptım → Akış ölçümü yaptım
    Kabloyu güncelledim → Tabloyu güncelledim
    Motoru söktüm → Rotoru söktüm
    Sensörü soktum → Sensörü söktüm
    Yazılımı yükledim → Yazılımı yükseldim
    Raporu gönderin → Raporu gönderen
    Masada vidaları değiştirdim → Masa da vidaları değiştirdim
    Saha da ölçüm yaptım → Sahada ölçüm yaptım
    Test bitti → Test bitti mi
    Raporu yazdım → Raporu hemen yazdım
    Raporu hemen yazdım → Raporu yazdım
    Toplantı iptal → Toplantı iptal?`)) assert.equal(safeFix(once, sonra), null, `${once} → ${sonra}`);
  // Gerçek yazım hataları düzelmeye devam eder.
  for (const [once, sonra] of ayri(`Raporun notlarnı yazdım → Raporun notlarını yazdım
    Kabloyu kaydetim → Kabloyu kaydettim
    herşeyi test ettim → her şeyi test ettim
    Yanlız kartı test ettim → Yalnız kartı test ettim
    Klibrasyon yaptım → Kalibrasyon yaptım
    toplatıya katıldım → toplantıya katıldım
    raporu hazıladım → raporu hazırladım
    ölçümelri tamamladım → ölçümleri tamamladım
    kontorl kartını taktım → kontrol kartını taktım
    kartın tesitni yaptım → kartın testini yaptım
    Raporu gondermedim → Raporu göndermedim
    Sensör çalışmyor → Sensör çalışmıyor
    Kartı yarın denicem → Kartı yarın deneyeceğim
    Raporu yarın yapıcam → Raporu yarın yapacağım
    Kapağı açdım → Kapağı açtım
    Sözlükü güncelledim → Sözlüğü güncelledim
    sensdörü bağladım → sensörü bağladım
    bende test ettim → ben de test ettim
    Test bittimi → Test bitti mi
    Raporu yada notu yaz → Raporu ya da notu yaz
    aysel raporu yazdi → Aysel raporu yazdı
    Kartı test test ettim → Kartı test ettim
    Ankarada test ettim → Ankara’da test ettim
    Toplantı iptal degil → Toplantı iptal değil
    uc kartı test ettim → üç kartı test ettim
    KARTI TEST ETTIM VE GÖNDERDİM → KARTI TEST ETTİM VE GÖNDERDİM
    masada ki kartın testni yaptım → masadaki kartın testini yaptım`)) assert.equal(safeFix(once, sonra), sonra, `${once} → ${sonra}`);
});

test('ortak kayıtlar: numarayla sorulur, kimlik gitmez; bilinmeyen numara atılır, başlık onlara da dayanabilir', () => {
  const mates = [{ title: 'KTR şarj devresini çizdim', day: '2026-12-21', project: 'KTR' }, { title: 'KTR haftalık toplantısı', day: '2026-12-20', project: null }], P: Part[] = ['match', 'group', 'issue'];
  const veri = JSON.parse(compose(P, konu({ mates, notes: { 'S1::Donanım': 'kart, devre', 'S1::Silinmiş': 'x' } }), undefined, GENIS).user);
  assert.deepEqual(veri.kayitlar, [{ kayit: 1, is: 'KTR şarj devresini çizdim', gun: '2026-12-21', proje: 'KTR' }, { kayit: 2, is: 'KTR haftalık toplantısı', gun: '2026-12-20' }]);
  assert.deepEqual(veri.etiket_notlari, { 'S1::Donanım': 'kart, devre' }, 'yalnız gönderilen etiketin notu');
  assert.deepEqual(oku({ ...yok, ayni: [1, 7, 0, '1', null] }, { mates }, P)!.mates, [0]);
  assert.deepEqual([oku({ ...yok, ayni: [] }, { mates }, P)!.mates, oku(yok, { mates }, P)!.mates, oku({ ...yok, ayni: 'hepsi' }, { mates }, P)!.mates], [[], null, null]);
  // Yalnız bu soruldu, liste gelmedi: eldeki benzerlik geçerlidir. Bozuk sayılsaydı beklemeye girilir, sonraki kaydın incelemesi de dururdu.
  assert.equal(oku({ ...yok }, { mates }, ['group'])!.mates, null);
  assert.equal(readAnswer('liste yok', ['group'], konu({ mates })), null, 'JSON olmayan yanıt yine bozuktur');
  assert.equal(oku({ ...yok, ayni: [1], baslik: 'KTR | Şarj devresi çizimi' }, { mates }, P)!.title, 'KTR | Şarj devresi çizimi');
  const birlikte = JSON.parse(compose(['issue'], konu({ chosen: ['KTR şarj devresini çizdim'] }), undefined, GENIS).user);
  assert.deepEqual([birlikte.birlikte, 'kayitlar' in birlikte, 'etiket_notlari' in birlikte], [['KTR şarj devresini çizdim'], false, false]);
});
