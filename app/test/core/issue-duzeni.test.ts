// Yeni issue’nun etiketleri, şablonu ve adresi. Adlar uydurmadır: S3 motor, S2 araç, S1 işin türü.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { issueForm, labelLine, likeTemplate, lastTemplate, missingLabels, pickTemplate, quickLabels, URL_MAX, versionOf, type Template } from '../../src/core/issue-form.ts';
import { kindFor, mentioned, noPlan, notesFor, pairsOf, patchPlan, platformsFor, productFor, readPlan, teamOf, templateKey, templateOwner, type LabelPlan } from '../../src/core/label-plan.ts';
import type { PoolIssue } from '../../src/core/match.ts';

let sira = 0;
const is = (labels: string[], tie: PoolIssue['tie'] = 'assigned'): PoolIssue => ({ iid: ++sira, title: `İş ${sira}`, labels, link: { project: 'ekip/isler', iid: sira, url: `https://git.test/${sira}` }, tie, people: [], done: null, due: null, at: sira, projectId: null });
const cok = (n: number, labels: string[]) => Array.from({ length: n }, () => is(labels));
const S2 = ['S2::Kuzey', 'S2::Güney', 'S2::Doğu', 'S2::Batı', 'S2::Ada'], S3 = ['S3::XYZ', 'S3::XYZ Mini', 'S3::KTR'], S1 = ['S1::Yazılım', 'S1::Arayüz', 'S1::Doküman'];
const eski = [...cok(4, ['S1::Yazılım', 'S2::Güney', 'S3::XYZ', 'Takım A']), ...cok(2, ['S1::Arayüz', 'S2::Kuzey', 'S3::XYZ', 'Takım A']), ...cok(1, ['S2::Doğu', 'S3::XYZ']), ...cok(1, ['S2::Ada', 'S3::XYZ']), ...cok(3, ['S2::Batı', 'S3::KTR', 'Takım A'])];
const duzen = (ek: Partial<LabelPlan> = {}): LabelPlan => ({ ...noPlan(), ...ek });

test('ürünün platformları eski issue’lardan sıklığa göre çıkar, kullanıcının listesi onun yerine geçer', () => {
  const p = pairsOf(eski, duzen());
  assert.deepEqual(p['S3::XYZ'], { labels: ['S2::Güney', 'S2::Kuzey', 'S2::Ada', 'S2::Doğu'], firm: false, own: false });
  assert.deepEqual(p['S3::KTR'], { labels: ['S2::Batı'], firm: true, own: false });
  assert.equal(pairsOf(cok(1, ['S2::Batı', 'S3::Yeni']), duzen())['S3::Yeni']!.firm, false, 'tek örnek yetmez');
  assert.deepEqual(pairsOf(eski, duzen({ pairs: { 'S3::XYZ': ['S2::Doğu'] } }))['S3::XYZ'], { labels: ['S2::Doğu'], firm: true, own: true });
});

test('platform: çok aday üçe iner ve boş kalır; yazılan ya da tek olan sorulmadan seçilir', () => {
  const p = pairsOf(eski, duzen()), sec = (s3: string | null, metin: string, ipucu: string | null = null, notlar = {}) => platformsFor(p, s3, S2, metin, notlar, ipucu);
  assert.deepEqual(sec('S3::XYZ', 'XYZ ölçüm yazılımı'), { choices: ['S2::Güney', 'S2::Kuzey', 'S2::Ada'], sure: null });
  assert.deepEqual(sec('S3::XYZ', 'XYZ ölçüm yazılımı', 'S2::Doğu'), { choices: ['S2::Doğu', 'S2::Güney', 'S2::Kuzey'], sure: null }, 'modelin dediği öne geçer, seçilmez');
  assert.deepEqual(sec('S3::XYZ', 'XYZ ölçüm yazılımı', 'S2::Batı').choices, ['S2::Güney', 'S2::Kuzey', 'S2::Ada'], 'bu üründe hiç geçmeyen öne geçmez');
  assert.deepEqual(sec('S3::XYZ', 'XYZ’nin Kuzey aracındaki yazılımı'), { choices: ['S2::Kuzey', 'S2::Güney', 'S2::Ada'], sure: 'S2::Kuzey' });
  assert.deepEqual(sec('S3::XYZ', 'XYZ Kuzey ve Doğu için arayüz').sure, null, 'iki platform yazıyorsa kullanıcı seçer');
  assert.deepEqual(sec('S3::KTR', 'KTR yazılımı'), { choices: ['S2::Batı'], sure: 'S2::Batı' });
  assert.deepEqual(sec('S3::XYZ', 'kzy aracında deneme', null, { 'S2::Kuzey': 'kzy, k aracı' }).sure, 'S2::Kuzey', 'kullanıcının yazdığı öbür ad da tanınır');
  assert.deepEqual([sec(null, 'ölçüm').choices, sec(null, 'ölçüm').sure], [S2.slice(0, 3), null], 'ürün bilinmiyorsa en sık geçenler');
  const bos = pairsOf(eski, duzen({ pairs: { 'S3::KTR': [] } }));
  assert.deepEqual(platformsFor(bos, 'S3::KTR', S2, 'KTR yazılımı', {}), { choices: [], sure: null }, 'kullanıcı platformsuz dediyse aday da yoktur');
});

test('ürün: yazılan önce, sonra projenin etiketi, en son modelin dediği', () => {
  const proje = (name: string, labels: string[] = []) => ({ name, labels });
  assert.deepEqual(mentioned('XYZ Mini kartını çizdim', S3), ['S3::XYZ Mini'], 'uzun adın içindeki kısa ad ayrıca sayılmaz');
  assert.equal(productFor('XYZ ölçüm yazılımı', S3, null, {}), 'S3::XYZ');
  assert.equal(productFor('XYZ ile KTR toplantısı', S3, proje('KTR', ['S3::KTR']), {}), 'S3::KTR', 'ikisi de yazıyorsa seçili proje ayırır');
  assert.equal(productFor('ölçüm yazılımı', S3, proje('Benim projem', ['S3::KTR']), {}, 'S3::XYZ'), 'S3::KTR');
  assert.equal(productFor('ölçüm yazılımı', S3, proje('xyz'), {}), 'S3::XYZ', 'adı etiketle aynı olan proje');
  assert.equal(productFor('ölçüm yazılımı', S3, null, {}, 'S3::KTR'), 'S3::KTR');
  assert.equal(productFor('ölçüm yazılımı', S3, null, {}, 'S3::Uydurma'), null);
  assert.equal(productFor('XYZ ölçümü', S3, null, {}, 'S3::KTR'), 'S3::XYZ', 'model yazılanın yerine geçmez');
});

test('işin türü notlara bakarak bulunur, eşitse boş kalır; takım etiketi kendi işlerinden çıkar', () => {
  const notlar = { 'S1::Yazılım': 'kod, derleme, hata', 'S1::Doküman': 'rapor, kılavuz' };
  assert.equal(kindFor('XYZ derleme hatasını giderdim', S1, notlar), 'S1::Yazılım');
  assert.equal(kindFor('XYZ kılavuzunu yazdım', S1, notlar), 'S1::Doküman');
  assert.equal(kindFor('XYZ hata raporu', S1, notlar), null);
  assert.equal(kindFor('XYZ arayüzünü çizdim', S1, {}), 'S1::Arayüz');
  assert.equal(teamOf(eski, duzen()), 'Takım A');
  assert.equal(teamOf(eski, duzen({ team: null })), null, 'kullanıcı istemediyse eklenmez');
  assert.equal(teamOf(eski, duzen({ team: 'Başka' })), 'Başka');
  assert.equal(teamOf([...cok(2, ['Acil']), ...cok(3, [])], duzen()), null, 'azınlıktaki etiket takım sayılmaz');
  assert.equal(teamOf(eski.map((i) => ({ ...i, tie: 'team' as const })), duzen()), null, 'başkalarının etiketine bakılmaz');
  assert.deepEqual(notesFor(notlar, { S1: ['S1::Yazılım'], S2: [], S3: [] }), { 'S1::Yazılım': 'kod, derleme, hata' });
});

test('düzen kaydı: değişiklik birleşir, null siler, bozuk kayıt elenir', () => {
  const a = patchPlan(noPlan(), { team: 'Takım A', notes: { 'S1::Yazılım': ' kod  yazma ' }, pairs: { 'S3::XYZ': ['S2::Doğu'] }, templates: { [templateKey({ S1: 'S1::Yazılım', S2: null })]: 'Yazılım' } });
  assert.deepEqual([a.team, a.notes, a.pairs], ['Takım A', { 'S1::Yazılım': 'kod yazma' }, { 'S3::XYZ': ['S2::Doğu'] }]);
  const b = patchPlan(a, { notes: { 'S1::Yazılım': null }, pairs: { 'S3::XYZ': null }, team: null });
  assert.deepEqual([b.team, b.notes, b.pairs, Object.keys(b.templates).map(templateOwner)], [null, {}, {}, ['Yazılım']]);
  assert.equal('team' in patchPlan(b, { ownTeam: false }), false, 'otomatik seçime dönülür');
  assert.deepEqual(readPlan({ team: 3, notes: { a: 1, b: 'iyi' }, pairs: { x: 'y', z: ['S2::Ada'] }, templates: null }), { notes: { b: 'iyi' }, pairs: { z: ['S2::Ada'] }, templates: {} });
  assert.deepEqual([readPlan(undefined), readPlan('x'), readPlan([])], [noPlan(), noPlan(), noPlan()]);
});

const bilinen = { S1, S2, S3 };
const sablon = (name: string, text = `## ${name}\n`): Template => ({ name, text });

test('etiket satırı: tırnaklı ve tırnaksız okunur, şablonda olan yinelenmez', () => {
  assert.deepEqual(quickLabels('Metin ~değil\n/label ~"S1::Yazılım" ~ekip\n  /labels ~"Takım A"\n/assign @me'), ['S1::Yazılım', 'ekip', 'Takım A']);
  assert.deepEqual(missingLabels(['S1::Yazılım', null, 'S2::Kuzey', 'S2::Kuzey', 'takım a'], '/label ~"S1::Yazılım" ~"Takım A"'), ['S2::Kuzey']);
  assert.deepEqual([labelLine(['S1::Yazılım', 'Takım A']), labelLine([])], ['/label ~"S1::Yazılım" ~"Takım A"', '']);
});

test('şablon: kullanıcının seçtiği, sonra etiketi ya da adı uyan; başka tür için olan hiç seçilmez', () => {
  const sec = (liste: Template[], s1: string | null, s2: string | null, plan = noPlan()) => pickTemplate(liste, { S1: s1, S2: s2, S3: null }, bilinen, plan);
  const adli = [sablon('Yazılım'), sablon('Arayüz'), sablon('Dokuman_Kuzey'), sablon('Genel')];
  assert.deepEqual(sec(adli, 'S1::Yazılım', 'S2::Kuzey'), { name: 'Yazılım', by: 'label', close: [] });
  assert.deepEqual(sec(adli, 'S1::Doküman', 'S2::Kuzey').name, 'Dokuman_Kuzey');
  assert.deepEqual(sec(adli, 'S1::Doküman', 'S2::Güney'), { name: null, by: null, close: ['Genel'] }, 'başka platformun şablonu seçilmez');
  const icli = [sablon('a', '/label ~"S1::Yazılım" ~"S2::Kuzey"'), sablon('b', '/label ~"S1::Yazılım" ~"S2::Güney"')];
  assert.equal(sec(icli, 'S1::Yazılım', 'S2::Güney').name, 'b');
  assert.deepEqual(sec(icli, 'S1::Yazılım', null).close, ['a', 'b'], 'platform seçilmeden ikisi denktir');
  const plan = duzen({ templates: { [templateKey({ S1: 'S1::Yazılım', S2: 'S2::Kuzey' })]: 'Genel' } });
  assert.deepEqual([sec(adli, 'S1::Yazılım', 'S2::Kuzey', plan).name, sec(adli, 'S1::Yazılım', 'S2::Güney', plan).name], ['Genel', 'Yazılım']);
  assert.equal(sec(adli.slice(0, 3), 'S1::Yazılım', 'S2::Kuzey', plan).name, 'Yazılım', 'silinen şablon seçilmiş kalmaz');
  assert.deepEqual([lastTemplate(['Genel']), lastTemplate(['a', 'Default']).name, lastTemplate(['a', 'b']).name, lastTemplate([]).name], [{ name: 'Genel', by: 'only', close: ['Genel'] }, 'Default', null, null]);
});

test('eski issue’lar hangi şablonla yazılmış: doldurulmuş hâli de tanınır, yakınsa seçilmez', () => {
  const yazilim = sablon('y', '## Amaç\n\n## Kabul ölçütü\n\n## Deneme\n'), belge = sablon('b', '**Kapsam:**\n\n**Okuyan:**\n\n| Bölüm | Durum |\n|---|---|\n');
  assert.equal(likeTemplate([yazilim, belge], ['## Amaç\nÖlçümü hızlandırmak\n\n## Kabul ölçütü\n- 5 ms\n\n## Deneme\nMasada', '## Amaç\nx\n## Deneme\ny']), 'y');
  assert.equal(likeTemplate([yazilim, belge], ['**Kapsam:** motor\n**Okuyan:** ekip\n| Bölüm | Durum |\n|---|---|\n| 1 | bitti |']), 'b');
  assert.equal(likeTemplate([yazilim, belge], ['Kısa not.', '']), null);
  assert.equal(likeTemplate([yazilim, { ...yazilim, name: 'z' }], ['## Amaç\n## Kabul ölçütü\n## Deneme']), null, 'aynı iskeletli iki şablon ayırt edilmez');
});

test('yeni iş formu: taban yolu ve alt grup korunur, şablon ve etiketler sunucunun sürümüne göre konur', () => {
  const yer = { url: 'https://git.test/kod', project: 'ekip/alt grup/isler' }, baslik = 'KTR | A&B #1?\n“ığüşöç”', bos = { title: '', template: null, labels: [], version: null };
  const oku = (url: string) => Object.fromEntries(new URL(url).searchParams);
  assert.deepEqual(issueForm(yer, bos), { url: 'https://git.test/kod/ekip/alt%20grup/isler/-/issues/new', paste: null });
  assert.deepEqual(oku(issueForm(yer, { ...bos, title: baslik }).url), { 'issue[title]': 'KTR | A&B #1? “ığüşöç”' });
  const template = sablon('Yazılım & kod', '## Amaç\n\n/label ~"Takım A"\n'), istek = { title: 'X', template, labels: ['S1::Yazılım', 'Takım A'] };
  // 18.6’dan önce açıklama şablonun sonuna eklenir, sonra onun yerine geçer.
  for (const v of ['14.9.0', '17.4.2-ee', '18.5.1']) assert.deepEqual(oku(issueForm(yer, { ...istek, version: versionOf(v) }).url), { 'issue[title]': 'X', issuable_template: 'Yazılım & kod', 'issue[description]': '\n\n/label ~"S1::Yazılım"\n' }, v);
  for (const v of ['14.8.6', '18.6.0', '19.1', null]) assert.deepEqual(oku(issueForm(yer, { ...istek, version: versionOf(v) }).url), { 'issue[title]': 'X', 'issue[description]': '## Amaç\n\n/label ~"Takım A"\n\n/label ~"S1::Yazılım"\n' }, String(v));
  assert.deepEqual(oku(issueForm(yer, { ...istek, labels: ['Takım A', null], version: null }).url), { 'issue[title]': 'X', issuable_template: 'Yazılım & kod' }, 'eklenecek etiket yoksa şablon olduğu gibi gelir');
  assert.deepEqual(oku(issueForm(yer, { ...bos, title: 'X', labels: ['S1::Yazılım'] }).url), { 'issue[title]': 'X', 'issue[description]': '\n\n/label ~"S1::Yazılım"\n' });
  // Uzun şablon adrese sığmaz: şablonu GitLab koyar, etiket satırı panoya gider.
  const uzun = issueForm(yer, { ...istek, template: sablon('Uzun', 'ş'.repeat(600)), version: null });
  assert.deepEqual([oku(uzun.url), uzun.paste], [{ 'issue[title]': 'X', issuable_template: 'Uzun' }, '/label ~"S1::Yazılım" ~"Takım A"']);
  const eskide = issueForm(yer, { ...istek, template: sablon('Uzun', 'ş'.repeat(600)), version: [17, 4] });
  assert.ok(eskide.paste === null && eskide.url.length <= URL_MAX, 'şablonun metni adrese girmeyen sunucuda uzunluğu önemli değildir');
});
