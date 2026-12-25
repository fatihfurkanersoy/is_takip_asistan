import { test } from 'node:test';
import assert from 'node:assert/strict';
import { guess, judge } from '../../src/core/assist.ts';
import { clearMatch, groupLabels, groupOf, isAskable, isMeaningful, isPartial, issueIn, keywords, labelName, leadOf, normalText, rank, sameWord, searchIssues, searchWords, shortlist, usualLead, wordsOf, type Pool, type PoolIssue, type Tie } from '../../src/core/match.ts';
import type { Pref } from '../../src/core/ai-memory.ts';
import type { Project } from '../../src/core/model.ts';
import { deniz, type OrnekIs } from '../ekip-ornek.ts';
import { gorevOrnekleri, isler, kapaliOrnekler, ornekler, projeler, uzunIsler, uzunKapaliOrnekler, uzunOrnekler, uzunProjeler, type Ornek } from '../eslesme-ornek.ts';
import { EKIP, KENDI, oneriIsleri, YAKIN, YENI } from '../oneri-ornek.ts';

const bag = (i: OrnekIs): Tie => (i.assignees.includes(deniz) ? 'assigned' : i.description?.includes('@deniz') ? 'mentioned' : 'team');
const aday = (i: OrnekIs): PoolIssue => ({
  iid: i.iid, title: i.title, labels: i.labels ?? [], link: { project: 'ekip/isler', iid: i.iid, url: i.web_url }, tie: bag(i),
  people: i.assignees.map(({ username, name }) => ({ username, name })), done: i.state !== 'opened' ? 'closed' : i.iid === 53 ? 'finished' : null, due: i.due_date, at: Date.parse(i.updated_at), projectId: null,
});
const havuz = (isler = oneriIsleri().map(aday)): Pool => ({ scope: 'deneme', issues: isler, at: 0 });
const yalin = (iid: number, title: string, tie: Tie = 'assigned', ek: Partial<PoolIssue> = {}): PoolIssue =>
  ({ iid, title, labels: [], link: { project: 'ekip/isler', iid, url: `https://git.test/ekip/isler/-/issues/${iid}` }, tie, people: [], done: null, due: null, at: iid, projectId: null, ...ek });
const tercih = (terms: string[], iid: number, ek: Partial<Pref> = {}): Pref => ({ id: `p${iid}`, kind: 'issue', terms, text: '', iid, projectId: null, uses: 1, pinned: false, made: 0, at: 0, ...ek });
const sor = (metin: string, p = havuz(), ek: { prefs?: Pref[]; projects?: Project[]; projectId?: string | null } = {}) => rank(metin, p, { projects: [], projectId: null, prefs: [], ...ek });
const acik = (metin: string, p = havuz(), prefs: Pref[] = []) => clearMatch(sor(metin, p, { prefs }))?.issue.iid ?? null;
const ayni = (a: string, b: string) => sameWord(wordsOf(a)[0]!, wordsOf(b)[0]!);

test('açık eşleşme modele sorulmadan bulunur: kendi işi de, aynı bileşende aynı çalışmayı anlatan ekip işi de', () => {
  assert.equal(acik(KENDI), 12);
  assert.equal(acik('AKIM ÖLÇÜM DEVRESİ DOĞRULAMASI'), 12, 'büyük harfle de');
  assert.equal(acik('akim olcum devresini dogruladim'), 12, 'Türkçe işaretsiz de');
  assert.equal(acik(EKIP), 31);
  assert.equal(acik('kablo demeti'), null, 'başlığın yarısı yetmez');
  assert.equal(acik(YAKIN), null);
  assert.equal(acik(YENI), null);
});

test('genel sözcük, ortak etiket ya da yalnız ürün adı ekip işini aday yapmaz', () => {
  for (const metin of ['toplantı', 'haftalık toplantıya katıldım', 'geliştirme yaptım', 'sürücü yazılımı geliştirdim', 'Pompa sürücüsü toplantısı', 'pompa sürücüsünü test ettim', 'S3 Sürücü', 'yazılım']) {
    const r = sor(metin), ekip = shortlist(r).filter((x) => x.issue.tie === 'team');
    assert.deepEqual([acik(metin), ekip.map((x) => x.issue.iid)], [null, []], metin);
  }
  assert.deepEqual(shortlist(sor('basınç sensörünü kalibre ettim')).filter((x) => x.issue.tie === 'team').map((x) => x.issue.iid), [31], 'aynı özel çalışma güçlü kanıttır');
  const r = sor('koordinasyon toplantısı yaptık');
  assert.deepEqual([shortlist(r)[0]!.issue.iid, clearMatch(r)], [40, null], 'özel sözcük ile tür adayı getirir, ürünü bilinmeyen ekip işini seçmeye yetmez');
});

test('kapalı ve tamamlanmış iş aday olmaz, son tarihi olmayan iş olur', () => {
  const nolar = (m: string) => sor(m).map((r) => r.issue.iid);
  assert.ok(!nolar('KTR seri port sürücüsü').some((n) => n === 51 || n === 53));
  assert.equal(acik('KTR kablo demeti çizimi'), 18);
});

test('yakın iki iş arasında seçim yapılmaz', () => {
  const p = havuz([yalin(1, 'ABC | Güç kartı ısı testi'), yalin(2, 'XYZ | Güç kartı ısı testi'), yalin(3, 'Kablo çizimi')]);
  assert.equal(acik('güç kartı ısı testini yaptım', p), null);
  assert.deepEqual(sor('güç kartı ısı testini yaptım', p).filter((r) => r.strong).map((r) => r.issue.iid), [2, 1]);
  assert.equal(acik('ABC güç kartının ısı testini yaptım', p), 1, 'ürünün adı ikisini ayırır');
  assert.equal(acik('güç kartının ısı testini yaptım', havuz([yalin(1, 'ABC | Güç kartı ısı testi'), yalin(2, 'ABC | Güç kartı ısı testi, ikinci tur')])), null, 'ikincisi de çok yakın');
  const uzak = havuz([yalin(1, 'ABC | Güç kartı ısı ölçümü'), yalin(2, 'Kablo çizimi')]);
  assert.equal(acik('ABC güç kartı ısı ölçümü', uzak), 1);
});

test('başka bir işi de anlatan uzun metinde tek iş açık sayılmaz', () => {
  assert.equal(acik('Akım ölçüm devresi doğrulaması, tedarikçi görüşmesi, bütçe sunumu ve pil seçimi'), null);
});

test('modele en çok on beş aday gider, kullanıcının işleri önce gelir', () => {
  const isler = [...Array.from({ length: 24 }, (_, i) => yalin(i + 1, `Konu ${String.fromCharCode(65 + i)}${i} belgesi`)), yalin(90, 'Pompa sürücüsü | Basınç sensörü kalibrasyonu', 'team'), yalin(91, 'Bambaşka bir konu', 'team')];
  const liste = shortlist(sor(EKIP, havuz(isler))).map((r) => r.issue.iid);
  assert.equal(liste.length, 15);
  assert.equal(liste[0], 90);
  assert.ok(!liste.includes(91));
  assert.deepEqual(liste.slice(1, 4), [24, 23, 22], 'kalan yere en son değişen kendi işleri');
});

test('onaylanan seçim sonraki aynı çalışmada açık eşleşmedir, daha iyi uyan iş varsa değildir', () => {
  const metin = 'Filtre ayarını yaptım', p = havuz([...oneriIsleri().map(aday), yalin(70, 'Analog giriş iyileştirmesi')]);
  assert.equal(acik(metin, p), null);
  assert.equal(acik(metin, p, [tercih(['Filtre', 'ayarını'], 70)]), 70);
  assert.equal(acik('Yedek filtreyi söktüm', p, [tercih(['filtre'], 70)]), null, 'tek sözcüklük, bir kez kullanılmış tercih yetmez');
  assert.equal(acik('Yedek filtreyi söktüm', p, [tercih(['filtre'], 70, { uses: 2 })]), 70);
  assert.equal(acik(`${KENDI}, filtre ayarı`, p, [tercih(['Filtre', 'ayarı'], 70)]), null, 'başka iş daha açık anlatılıyor');
  assert.equal(acik(metin, p, [tercih(['Filtre', 'ayarını'], 51)]), null, 'kapanan işin tercihi eşleşmez');
});

test('seçili proje ve adı yazılan kişi sıralamayı etkiler', () => {
  const p = havuz([yalin(1, 'Isı ölçümü', 'assigned', { projectId: 'a' }), yalin(2, 'Isı ölçümü', 'assigned', { projectId: 'b', people: [{ username: 'eda', name: 'Eda Su' }] })]);
  assert.equal(sor('ısı ölçümü', p, { projectId: 'a' })[0]!.issue.iid, 1);
  assert.equal(sor('ısı ölçümü', p, { projectId: 'b' })[0]!.issue.iid, 2);
  assert.equal(sor('ısı ölçümünü Eda ile yaptım', p)[0]!.issue.iid, 2);
});

// Birbirine benzeyen ürünler (eslesme-ornek.ts)

type Ek = Partial<Parameters<typeof rank>[2]>;
const ORNEK: Pool = { scope: 'örnek', issues: isler, at: 0 };
const bak = (metin: string, ek: Ek = {}, p = ORNEK) => rank(metin, p, { projects: projeler, projectId: null, prefs: [], ...ek });
/** Modele giden işler. */
const giden = (metin: string, ek: Ek = {}) => shortlist(bak(metin, ek)).map((r) => r.issue.iid);
const kesin = (metin: string, ek: Ek = {}) => clearMatch(bak(metin, ek))?.issue.iid ?? null;
/** Model bu işi kesin buldu dediğinde çıkan karar. */
const denirse = (metin: string, iid: number, ek: Ek = {}) => { const v = judge({ match: 'strong', iid }, bak(metin, ek)); return { is: v.issue?.iid ?? null, yakin: v.near.map((i) => i.iid), kesin: v.sure }; };

test('bilinen ürünün toplantısı, atanmamış ve etiketlenmemiş “Toplantı&Destek” işine ulaşır', () => {
  assert.equal(isler.find((i) => i.iid === 1)!.tie, 'team');
  for (const metin of ['XYZ proje toplantısı', 'XYZ toplantısına katıldım', 'xyz destek verdim']) assert.deepEqual([bak(metin)[0]!.issue.iid, giden(metin).includes(1), kesin(metin)], [1, true, 1], metin);
  assert.equal(kesin('XYZ proje toplantısı', { projects: [] }), 1, 'ürünün adı işlerin başından da bilinir, projenin Asistan’da olması gerekmez');
  // Başka sözcükle yazılan aynı tür çalışma aday olur, seçim modele ya da kullanıcıya kalır.
  for (const [metin, iid] of [['XYZ ekibiyle görüştük', 1], ['XYK için yardım ettim', 6]] as const) assert.deepEqual([giden(metin).includes(iid), kesin(metin), denirse(metin, iid).is], [true, null, iid], metin);
});

test('yalnız süre, gün ya da bağlaç yazılınca sorulmaz; numara tek başına yeter', () => {
  assert.deepEqual(['a', '2 saat', 'dün sabah', '3 sa 15 dk', '12.12.2026', 'bugün için', ''].filter(isAskable), []);
  assert.deepEqual(['#31', 'KTR kartı', 'toplantı', 'kabloyu çizdim', '2 saat KTR testi'].filter((x) => !isAskable(x)), []);
});

test('tek başına “toplantı” ya da ürün adı iş seçtirmez, model emin olsa da', () => {
  for (const metin of ['toplantı', 'Toplantıya katıldım', 'Destek verdim', 'XYZ', 'Motor ECU']) {
    assert.equal(kesin(metin), null, metin);
    for (const iid of [1, 6, 9, 13, 15, 20, 21]) assert.equal(denirse(metin, iid).is, null, `${metin} → #${iid}`);
    assert.deepEqual([guess(bak(metin)).issue, guess(bak(metin)).sure], [null, false]);
  }
});

test('XYZ ile XYK ayrı ürünlerdir: birinin çalışması öbürünün işine bağlanamaz', () => {
  const urunu = (iid: number) => isler.find((i) => i.iid === iid)!.projectId;
  for (const [metin, urun, oburu] of [['XYZ proje toplantısı', 'xyz', 6], ['XYK proje toplantısı', 'xyk', 1], ['XYK güç kartının ısı ölçümü', 'xyk', 28]] as const) {
    assert.ok(giden(metin).every((n) => urunu(n) === urun || urunu(n) === null || isler.find((i) => i.iid === n)!.tie !== 'team'), metin);
    assert.deepEqual([bak(metin).some((r) => r.issue.iid === oburu), denirse(metin, oburu).is], [false, null], 'öbür ürünün işi sıralanmaz, model söylese de seçilmez');
  }
  // Bilinmeyen kod, tek harfi ayrılan bir ürünün yanlış yazılmışı da olabilir, başka bir ürün de.
  assert.deepEqual([giden('XYQ toplantısı').filter((n) => [1, 6].includes(n)), kesin('XYQ toplantısı')], [[], null]);
  const benzer = denirse('XYQ güç kartı ısı ölçümü', 29);
  assert.deepEqual([kesin('XYQ güç kartı ısı ölçümü'), benzer.is, benzer.kesin], [null, null, false], 'ortak çalışma yalnız seçenek getirir');
});

test('uzun ad kısa olanı da içerse karışmaz; projeye eşlenen ad ürünün adıdır', () => {
  assert.deepEqual([kesin('Motor ECU toplantısı'), kesin('Motor toplantısına girdim')], [15, 13]);
  assert.deepEqual([kesin('Kontrol kartı toplantısı'), kesin('Kontrol kartının akım ölçüm devresi doğrulaması')], [9, 10], 'GitLab’da KTR yazar');
  assert.equal(bak('KTR kablo demeti', { projects: projeler.map((p) => ({ ...p, labels: [] })) })[0]!.issue.iid, 11);
});

test('yazım hatası adayı getirir, tek başına seçtirmez', () => {
  for (const [metin, iid] of [['Pompa sürcüsü toplantısı', 20], ['KTR kablo demti çizimi', 11], ['XYZ toplntısı', 1], ['Motor ECU kalibrsyon tablosu', 16]] as const) assert.ok(giden(metin).includes(iid), metin);
  assert.equal(kesin('Pompa sürcüsü toplantısı'), null);
});

test('formda seçili proje başka bir ürünün işini tek başına önerdirmez', () => {
  const xyk = { projectId: 'xyk' };
  const v = denirse('XYZ proje toplantısı', 1, xyk);
  assert.deepEqual([kesin('XYZ proje toplantısı', xyk), v.is, v.yakin[0], v.kesin], [null, null, 1, false], 'model dese de yalnız seçenektir');
  assert.equal(kesin('proje toplantısı', xyk), 6, 'ürün yazılmadıysa formdaki proje ürünü söyler');
  assert.equal(kesin('XYK proje toplantısı', xyk), 6);
});

test('açık olmayan iş yalnız günlükte ve durumuyla bulunur; denk iki işten açık olan önce gelir', () => {
  const gunluk = { closed: true };
  for (const { metin, dogru } of kapaliOrnekler) assert.deepEqual([bak(metin).some((r) => r.issue.done), kesin(metin, gunluk), guess(bak(metin, gunluk)).sure], [false, dogru, false], `${metin}: bulunur ama kendiliğinden seçilmez`);
  assert.equal(denirse('XYZ seri port sürücüsünü düzelttim', 25, gunluk).kesin, false);
  const iki = (tie: Tie) => bak('ABC pil yuvası çizimi', gunluk, { ...ORNEK, issues: [yalin(1, 'ABC | Pil yuvası çizimi', 'assigned', { done: 'closed', at: 9 }), yalin(2, 'ABC | Pil yuvası çizimi', tie, { at: 1 })] });
  assert.deepEqual([iki('assigned').map((r) => r.issue.iid), clearMatch(iki('assigned'))!.issue.iid], [[2, 1], 2]);
  assert.deepEqual([clearMatch(iki('team')), guess(iki('team')).near.map((i) => i.iid)], [null, [1, 2]], 'benim kapanan işim ile başkasının açık işi arasında kullanıcı seçer');
});

/** Doğru işin modele ulaştığı, modelsiz bulunduğu ve yanlış işin seçildiği örnek sayısı. */
function olc(...listeler: [Ornek[], closed: boolean][]) {
  const sayi = { var: 0, ulasan: 0, yerelde: 0, yanlis: 0, yanlisOneri: 0 };
  for (const [liste, closed] of listeler) for (const { metin, dogru } of liste) {
    const r = bak(metin, { closed }), sent = shortlist(r).map((x) => x.issue.iid), tek = guess(r);
    if (dogru) { sayi.var++; sayi.ulasan += Number(sent.includes(dogru)); }
    if (tek.issue) sayi[tek.issue.iid === dogru ? 'yerelde' : 'yanlis']++;
    // Model gönderilen her yanlış iş için “bu iş” derse.
    for (const iid of sent) if (iid !== dogru) {
      const v = judge({ match: 'strong', iid }, r);
      if (v.sure) sayi.yanlis++;
      if (v.issue) sayi.yanlisOneri++;
    }
  }
  return sayi;
}
test('örnek metinlerde doğru iş modele ulaşır; yerelde ve en yanıltıcı modelle bile yanlış iş kendiliğinden bağlanmaz', () => {
  const gunluk = olc([ornekler, false], [kapaliOrnekler, true]), gorev = olc([gorevOrnekleri, false]);
  assert.deepEqual([gunluk.var, gunluk.ulasan, gunluk.yanlis], [35, 35, 0], JSON.stringify(gunluk));
  assert.ok(gunluk.yerelde >= 24, `${gunluk.yerelde} iş modelsiz bulundu`);
  assert.deepEqual([gorev.var, gorev.ulasan, gorev.yanlis], [18, 18, 0], JSON.stringify(gorev));
  assert.ok(gorev.yerelde >= 16, `${gorev.yerelde} görevin işi modelsiz bulundu`);
});

test('uzun başlıklı ekip işi ve kapanmış iş, başlığın küçük bir bölümü yazılsa da modele gider; seçerse önerilir ama kendiliğinden bağlanmaz', () => {
  const p: Pool = { scope: '', issues: uzunIsler, at: 0 }, sirala = (metin: string, closed: boolean, projectId: string | null = null) => rank(metin, p, { projects: uzunProjeler, projectId, prefs: [], closed });
  for (const [liste, closed] of [[uzunOrnekler, false], [uzunOrnekler, true], [uzunKapaliOrnekler, true]] as const) for (const { metin, dogru } of liste) {
    const r = sirala(metin, closed), aday = shortlist(r), giden = aday.map((x) => x.issue.iid);
    assert.ok(aday.length <= 15, metin);
    if (dogru) assert.deepEqual([giden.includes(dogru), judge({ match: 'strong', iid: dogru }, r).issue?.iid], [true, dogru], `${metin}: ${giden}`);
    // En yanıltıcı modelle bile, benzediği için gönderilen iş kendiliğinden seçilmez.
    for (const { issue, akin } of aday) if (akin) assert.equal(judge({ match: 'strong', iid: issue.iid }, r).sure, false, `${metin} #${issue.iid}`);
    // Model yokken bu işlerden biri tek başına önerilmez.
    if (r.find((x) => x.issue.iid === dogru)?.akin) assert.notEqual(guess(r).issue?.iid, dogru, metin);
  }
  // Boş yere önce benzeyen işler, sonra kullanıcının son işleri girer.
  const sira = shortlist(sirala('kontrol kartı titreşim testi', false)).map((r) => r.issue.iid);
  assert.deepEqual([sira.slice(0, 3).sort((a, b) => a - b), sira[3]! >= 100, sira.length], [[1, 3, 8], true, 15]);
  // Yeni göreve kapanmış iş yine gönderilmez.
  assert.ok(!shortlist(sirala('konnektör seçimi', false)).some((r) => r.issue.done));
  // Yazılanın çoğu başka bir şeyi anlatıyorsa model emin olsa da iş, açılıp bakılan seçenektir.
  const uzak = judge({ match: 'strong', iid: 3 }, sirala('titreşim masası için tedarikçiyle fiyat görüşmesi', false));
  assert.deepEqual([uzak.issue, uzak.near.map((i) => i.iid)], [null, [3]]);
  // Formda başka proje seçiliyse o işler hiç gitmez.
  assert.ok(!shortlist(sirala('titreşim verisi topladım', false, 'def')).some((r) => r.issue.iid === 3));
});

test('GitLab’da aranacak sözcükler: en belirleyici iki tanesi, eki olmadan; genel sözcük en sonda', () => {
  assert.deepEqual(['Basınç sensörünün kalibrasyonunu yaptım', 'KTR seri port sürücüsünü düzelttim', 'RS-485 hattı', 'XYZ toplantısı', 'pil', 'ile için', ''].map(searchWords),
    [['kalib', 'sensö'], ['sürüc', 'seri'], ['hatt', 'RS-485'], ['XYZ', 'topla'], ['pil'], [], []]);
});

test('sözcük: ekler ayrılır, kısaltma ve rakamlı ad koddur', () => {
  for (const [a, b] of [['kaydı', 'kayıt'], ['mesajları', 'mesaj'], ['metni', 'metin'], ['kartı', 'kart'], ['devresini', 'devre'], ['ayarları', 'ayarı'], ['ışığı', 'ışık'], ['kalibrasyonunu', 'kalibrasyon'], ['KTR’nin', 'ktr'], ['ktrnin', 'KTR'],
    ['ölç', 'ölçümü'], ['çiz', 'çizimleri'], ['tasarla', 'tasarımı'], ['tasarım', 'tasarla']])
    assert.ok(ayni(a!, b!), `${a} ~ ${b}`);
  for (const [a, b] of [['mesai', 'mesaj'], ['kartal', 'kart'], ['devir', 'devre'], ['ölçek', 'ölçüm'], ['akış', 'akım'], ['CAN', 'canlı'], ['bağlantı', 'bağlam'], ['A12', 'A13'], ['kar', 'karton'], ['basla', 'basım']])
    assert.ok(!ayni(a!, b!), `${a} ≠ ${b}`);
  assert.deepEqual(wordsOf('RS-485 hattı, v2.1 KTR’nin').map((w) => [w.raw, w.code]), [['RS485', true], ['hattı', false], ['v21', true], ['KTR', true]]);
  assert.deepEqual(keywords('KTR için toplantıda yeni kablo ve kablolar').map((w) => w.raw), ['KTR', 'kablo']);
});

test('metin: eşdeğer yazım aynıdır, tek harf ve boşluk anlamlı sayılmaz', () => {
  assert.equal(normalText('  Kabloyu   çizdim. '), normalText('Kabloyu çizdim'));
  assert.equal(normalText('Kabloyu çizdim'), 'Kabloyu çizdim', 'birleşik harf ayrık yazılmış olabilir');
  assert.notEqual(normalText('ktr'), normalText('KTR'), 'harfin büyüklüğü yazım önerisini değiştirir');
  assert.deepEqual(['', ' ', 'a', 'ab', '12:30', '...', 'pil', 'ş ç ğ'].map(isMeaningful), [false, false, false, false, false, false, true, true]);
});

test('açık numara ve adres metnin neresinde olursa olsun bulunur', () => {
  assert.deepEqual(['#142 işi', 'kart (#142).', 'ekip/isler#7 bak', 'https://git.test/a/ekip/isler/-/issues/9 yaptım', 'git.test/ekip/isler/-/work_items/9', 'renk #fff', 'a#12', '#12a', '142 işi'].map(issueIn),
    ['#142', '#142', 'ekip/isler#7', 'https://git.test/a/ekip/isler/-/issues/9', 'git.test/ekip/isler/-/work_items/9', null, null, null, null]);
});

test('etiketler: üç grup ayrıdır, yalnız işlerde geçenler vardır', () => {
  assert.deepEqual(['S1::Donanım', 's2_Test', 'S3 - Arayüz', 'S4::Yok', 'S1', 'Acil'].map(groupOf), ['S1', 'S2', 'S3', null, null, null]);
  assert.equal(labelName('S3_Alt_Sistem'), 'Alt Sistem');
  assert.deepEqual(groupLabels(havuz().issues), { S1: ['S1::Yazılım', 'S1::Donanım'], S2: ['S2::Belge', 'S2::Doğrulama', 'S2::Geliştirme'], S3: ['S3::Sürücü', 'S3::Analog', 'S3::Mekanik'] });
  assert.deepEqual(groupLabels([]), { S1: [], S2: [], S3: [] });
});

test('başlığın başı projenin işlerinden öğrenilir', () => {
  assert.deepEqual(['KTR | Kablo', 'KTR — Kablo', '[KTR] Kablo', 'KTR: Kablo', 'Kablo çizimi', 'RS-485 sürücüsü'].map(leadOf), ['KTR | ', 'KTR — ', '[KTR] ', 'KTR: ', null, null]);
  const p = havuz(oneriIsleri().map(aday).map((i) => ({ ...i, projectId: i.title.startsWith('KTR') ? 'k' : null })));
  assert.equal(usualLead(p, { id: 'k', name: 'Kontrol kartı' }), 'KTR | ');
  assert.equal(usualLead(p, { id: 'x', name: 'Yeni ürün' }), 'Yeni ürün | ');
  assert.equal(usualLead(p, null), '');
  for (const lead of ['KTR | ', 'KTR — ', '[KTR] ', 'KTR: ', 'Yeni ürün | ', '']) assert.ok(isPartial(lead) && isPartial(lead.trimEnd()), `“${lead}” tek başına başlık değildir`);
  for (const t of ['KTR|', '[KTR] [Güç]', 'KTR | Güç |', 'KTR — Güç —', 'ktr']) assert.ok(isPartial(t, 'KTR'), t);
  for (const t of ['KTR | Kablo', '[KTR] Kablo', 'KTR: Kablo', 'Kablo çizimi', 'KTR | Kablo:', 'KTR | RS-485']) assert.equal(isPartial(t, 'KTR'), false, t);
});

test('elle arama: numara, sözcük ve kişi; kapalı iş sonda durur', () => {
  const { issues } = havuz(), ara = (t: string) => searchIssues(t, issues).map((i) => i.iid);
  assert.deepEqual(ara('#3'), [31, 33]);
  assert.deepEqual(ara('33'), [33]);
  assert.deepEqual(ara('ktr'), [12, 18, 25, 51, 53]);
  assert.deepEqual(ara('surucu ahmet'), [31, 40]);
  assert.deepEqual(ara('bulunmayan'), []);
  assert.equal(ara('').length, issues.length);
});
