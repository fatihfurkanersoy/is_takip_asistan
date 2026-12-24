import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clearMatch, groupLabels, groupOf, isMeaningful, isPartial, issueIn, keywords, labelName, leadOf, normalText, rank, sameWord, searchIssues, shortlist, usualLead, wordsOf, type Pool, type PoolIssue, type Tie } from '../../src/core/match.ts';
import type { Pref } from '../../src/core/ai-memory.ts';
import type { Project } from '../../src/core/model.ts';
import { deniz, type OrnekIs } from '../ekip-ornek.ts';
import { EKIP, KENDI, oneriIsleri, YAKIN, YENI } from '../oneri-ornek.ts';

const bag = (i: OrnekIs): Tie => (i.assignees.includes(deniz) ? 'assigned' : i.description?.includes('@deniz') ? 'mentioned' : 'team');
const aday = (i: OrnekIs): PoolIssue => ({
  iid: i.iid, title: i.title, labels: i.labels ?? [], link: { project: 'ekip/isler', iid: i.iid, url: i.web_url }, tie: bag(i),
  people: i.assignees.map(({ username, name }) => ({ username, name })), done: i.state !== 'opened' || i.iid === 53, at: Date.parse(i.updated_at), projectId: null,
});
const havuz = (isler = oneriIsleri().map(aday)): Pool => ({ scope: 'deneme', issues: isler, at: 0 });
const yalin = (iid: number, title: string, tie: Tie = 'assigned', ek: Partial<PoolIssue> = {}): PoolIssue =>
  ({ iid, title, labels: [], link: { project: 'ekip/isler', iid, url: `https://git.test/ekip/isler/-/issues/${iid}` }, tie, people: [], done: false, at: iid, projectId: null, ...ek });
const tercih = (terms: string[], iid: number, ek: Partial<Pref> = {}): Pref => ({ id: `p${iid}`, kind: 'issue', terms, text: '', iid, projectId: null, uses: 1, pinned: false, made: 0, at: 0, ...ek });
const sor = (metin: string, p = havuz(), ek: { prefs?: Pref[]; projects?: Project[]; projectId?: string | null } = {}) => rank(metin, p, { projects: [], projectId: null, prefs: [], ...ek });
const acik = (metin: string, p = havuz(), prefs: Pref[] = []) => clearMatch(metin, sor(metin, p, { prefs }))?.issue.iid ?? null;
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
  for (const metin of ['toplantı', 'haftalık toplantıya katıldım', 'koordinasyon toplantısı yaptık', 'geliştirme yaptım', 'sürücü yazılımı geliştirdim', 'Pompa sürücüsü toplantısı', 'pompa sürücüsünü test ettim', 'S3 Sürücü', 'yazılım']) {
    const r = sor(metin), ekip = shortlist(r).filter((x) => x.issue.tie === 'team');
    assert.deepEqual([acik(metin), ekip.map((x) => x.issue.iid)], [null, []], metin);
  }
  assert.deepEqual(shortlist(sor('basınç sensörünü kalibre ettim')).filter((x) => x.issue.tie === 'team').map((x) => x.issue.iid), [31], 'aynı özel çalışma güçlü kanıttır');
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
  assert.equal(acik('ABC güç kartının ısı testini yaptım', p), null, 'ikincisi de çok yakın');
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

test('sözcük: ekler ayrılır, kısaltma ve rakamlı ad koddur', () => {
  for (const [a, b] of [['kaydı', 'kayıt'], ['mesajları', 'mesaj'], ['metni', 'metin'], ['kartı', 'kart'], ['devresini', 'devre'], ['ayarları', 'ayarı'], ['ışığı', 'ışık'], ['kalibrasyonunu', 'kalibrasyon'], ['KTR’nin', 'ktr'], ['ktrnin', 'KTR']])
    assert.ok(ayni(a!, b!), `${a} ~ ${b}`);
  for (const [a, b] of [['mesai', 'mesaj'], ['kartal', 'kart'], ['devir', 'devre'], ['ölçek', 'ölçüm'], ['akış', 'akım'], ['CAN', 'canlı'], ['bağlantı', 'bağlam'], ['A12', 'A13']])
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
