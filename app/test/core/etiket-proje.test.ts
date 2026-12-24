// GitLab etiketlerinden proje: tablo, tek onayla ekleme ve modelin verdiği adların denetimi.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULTS, systemOf, withTexts } from '../../src/core/ai-prompts.ts';
import { Refusal } from '../../src/core/commands.ts';
import { distance } from '../../src/core/color.ts';
import { projectOfIssue } from '../../src/core/gitlab.ts';
import { ASK_MAX, labelQuestions, labelRows, withNames, type LabelRow } from '../../src/core/label-projects.ts';
import { applyChanges, emptyState, heal, type State } from '../../src/core/model.ts';
import { projeId, sirala, yap } from './yardim.ts';

const e = (name: string, open: number | null = 1) => ({ name, open });
const projeler = (s: State) => Object.values(s.projects);
const ozet = (rows: LabelRow[]) => rows.map((r) => [r.label, r.name, r.projectId, r.on]);
const satir = (name: string, label: string | null = null, projectId: string | null = null) => ({ name, label, projectId });
const ekle = (s: State, ...rows: ReturnType<typeof satir>[]) => yap(s, { type: 'project.import', rows });
const bos = () => sirala(emptyState(), { type: 'project.add', name: 'Batarya', color: '#ffd052', icon: 'battery' });

test('yalnız S3 etiketleri aday olur: ad etiketten okunur, çok işi olan önce, iş türü olabilecekler sonda ve seçimsiz gelir', () => {
  const rows = labelRows([], [e('S1::Yazılım', 40), e('Acil', 9), e('S3::Test', 31), e('S3::Batarya', 7), e('S3::Motor ECU', 12), e('S3_Türbin_Kartı', 3), e('S3::Toplantı', null), e('S3::🚀', 5), e('s3 - RS-485 köprüsü', null)]);
  assert.deepEqual(ozet(rows), [
    ['S3::Motor ECU', 'Motor ECU', null, true], ['S3::Batarya', 'Batarya', null, true], ['S3_Türbin_Kartı', 'Türbin Kartı', null, true], ['s3 - RS-485 köprüsü', 'RS-485 köprüsü', null, true],
    ['S3::Test', 'Test', null, false], ['S3::Toplantı', 'Toplantı', null, false],
  ]);
  assert.deepEqual(rows.map((r) => [r.open, r.kind, r.own]).slice(3), [[null, false, false], [31, true, false], [null, true, false]]);
});

test('eşlenmiş etiket yeniden önerilmez, aynı addaki proje bağlanmak üzere seçili gelir', () => {
  let s = bos();
  assert.deepEqual(ozet(labelRows(projeler(s), [e('S3::batarya'), e('S3_Batarya'), e('S3::Motor ECU')])), [['S3::batarya', 'Batarya', projeId(s, 'Batarya'), true], ['S3::Motor ECU', 'Motor ECU', null, true]], 'yazılışı farklı aynı etiket bir kez görünür');
  s = ekle(s, satir('Batarya', 'S3::batarya', projeId(s, 'Batarya'))).state;
  assert.deepEqual(ozet(labelRows(projeler(s), [e('S3::Batarya'), e('S3_BATARYA')])), []);
  // Genel bir ad da olsa kullanıcının o adda projesi varsa proje sayılır.
  const test = sirala(s, { type: 'project.add', name: 'Test', color: '#ff7b61', icon: 'chip' });
  assert.deepEqual(ozet(labelRows(projeler(test), [e('S3::Test')])), [['S3::Test', 'Test', projeId(test, 'Test'), true]]);
});

test('seçilenler tek işlemde eklenir: etiket saklanır, renk ve simge birbirinden ayrılır, işler projesini bulur', () => {
  const r = ekle(emptyState(), satir('Motor ECU', 'S3::Motor ECU'), satir('Türbin Kartı', 'S3_Türbin_Kartı'), satir('Batarya', 'S3::Batarya'), satir('Elle yazılan'));
  assert.equal(r.notice, '4 proje eklendi.');
  const all = projeler(r.state).sort((a, b) => a.pos - b.pos);
  assert.deepEqual(all.map((p) => [p.name, p.labels]), [['Motor ECU', ['S3::Motor ECU']], ['Türbin Kartı', ['S3_Türbin_Kartı']], ['Batarya', ['S3::Batarya']], ['Elle yazılan', []]]);
  assert.equal(new Set(all.map((p) => p.icon)).size, 4);
  for (const [i, a] of all.entries()) for (const b of all.slice(i + 1)) assert.ok(distance(a.color, b.color) > 10, `${a.name} ile ${b.name}`);
  assert.equal(projectOfIssue(all, 'Isıl test', ['S1::Yazılım', 'S3::Motor ECU'])?.name, 'Motor ECU');
  assert.equal(projectOfIssue(all, 'Isıl test', ['S3::Türbin_Kartı'])?.name, 'Türbin Kartı');
});

test('aynı ad ya da eşleme ikinci proje açmaz, ikinci kez eklemek hiçbir şeyi değiştirmez', () => {
  const ilk = ekle(bos(), satir('Motor ECU', 'S3::Motor ECU'), satir('motor ecu', 'S3::ECU'), satir('BATARYA', 'S3::Batarya'));
  assert.deepEqual(projeler(ilk.state).map((p) => [p.name, p.labels]), [['Batarya', ['S3::Batarya']], ['Motor ECU', ['S3::Motor ECU', 'S3::ECU']]]);
  assert.equal(ilk.notice, '1 proje eklendi, 2 etiket var olan projeye bağlandı.');
  // Kullanıcı bu arada projenin adını değiştirse de etiketi onu gösterir.
  const adli = sirala(ilk.state, { type: 'project.edit', id: projeId(ilk.state, 'Motor ECU'), name: 'Sürücü' });
  const iki = ekle(adli, satir('Motor ECU', 'S3::Motor ECU'), satir('Motor ECU', 'S3_Motor_ECU'), satir('Batarya', 'S3::Batarya'));
  assert.deepEqual([iki.changes, iki.notice], [[], 'Bu projeler zaten vardı, bir şey değişmedi.']);
});

test('satır seçilen projeye bağlanır, etiket başka projedeyse ondan alınır', () => {
  const s = ekle(bos(), satir('Motor ECU', 'S3::Motor ECU')).state, r = ekle(s, satir('Motor ECU', 'S3::Motor ECU', projeId(s, 'Batarya')));
  assert.deepEqual(projeler(r.state).map((p) => [p.name, p.labels]), [['Batarya', ['S3::Motor ECU']], ['Motor ECU', []]]);
  assert.equal(r.notice, '1 etiket var olan projeye bağlandı.');
});

test('geçersiz satır hiçbir şey yazdırmaz', () => {
  assert.throws(() => ekle(emptyState()), Refusal);
  assert.throws(() => ekle(emptyState(), satir('Motor ECU'), satir('  ')), (x) => x instanceof Refusal && /başlık/.test(x.message));
  assert.throws(() => ekle(emptyState(), satir('Motor ECU', 'S3::Motor ECU', 'yok')), /artık yok/);
});

test('bekleyen öneri, başlığındaki ada göre yeni projesine hemen yerleşir', () => {
  const s = emptyState() as { [K in keyof State]: Record<string, State[K][string]> };
  s.suggestions['gl:is:x#1'] = {
    id: 'gl:is:x#1', kind: 'task', source: 'gitlab', projectId: null, taskId: null, title: 'Motor ECU — ısıl test', reason: '#1', due: null, steps: [], state: 'open', createdAt: 0,
    link: { project: 'x', iid: 1, url: 'https://git.test/x/-/issues/1', state: 'opened', due: null, spent: 0, estimate: 0 },
  };
  const { state } = ekle(s, satir('Motor ECU', 'S3::Motor ECU')), x = state.suggestions['gl:is:x#1']!;
  assert.deepEqual([x.projectId, x.title], [projeId(state, 'Motor ECU'), 'Isıl test']);
  // Eklenen proje geri alınınca GitLab önerisi projesiz kalır, geçildiği unutulmaz. Yapay zekânınki gider.
  const yetim = { ...state, projects: {}, suggestions: { a: { ...x, id: 'a', state: 'skipped' }, b: { ...x, id: 'b', source: 'ai' } } } as State;
  assert.deepEqual(Object.values(applyChanges(yetim, heal(yetim)).suggestions).map((y) => [y.id, y.projectId, y.state]), [['a', null, 'skipped']]);
});

// Yapay zekâ ile

const sor = (labels: string[], projects: string[] = []) => labelQuestions(labels, projects)[0]!;

test('modele yalnız etiketler ve proje adları gider, çok etiket birkaç isteğe bölünür', () => {
  const q = sor(['S3::Motor_ECU', 'S3::Test'], ['Batarya']);
  assert.equal(q.user, 'Etiketler:\n1. S3::Motor_ECU\n2. S3::Test\nVar olan projeler:\n- Batarya');
  assert.equal(q.system, systemOf(undefined, ['projects']));
  assert.ok(labelQuestions(['S3::X'], [], withTexts({}, 'projects', { ...DEFAULTS.projects, own: 'Kısa yaz.' }))[0]!.system.includes('Kısa yaz.'));
  const cok = labelQuestions(Array.from({ length: 300 }, (_, i) => `S3::Kart ${i}`), []);
  assert.deepEqual(cok.map((x) => x.records), [40, 40, 40]);
  assert.equal(cok.reduce((n, x) => n + x.records, 0), ASK_MAX);
  assert.ok(cok[1]!.user.startsWith('Etiketler:\n1. S3::Kart 40\n'), 'her istek kendi içinde birden sayar');
});

test('modelin adı ancak etiketteki sözcüklerden kuruluysa alınır', () => {
  const q = sor(['S3::Motor_ECU', 'S3::olcum masasi v2', 'S3::Test', 'S3::RS-485', 'S3::Türbin kartı projesi', 'S3::XT-7'], ['Ölçüm Masası v2', 'Batarya']);
  const oku = (...x: [number, string | null][]) => q.read({ projeler: x.map(([no, ad]) => ({ no, ad })) });
  assert.deepEqual(oku([1, 'Motor ECU'], [2, 'Ölçüm Masası v2'], [3, null], [4, 'RS485'], [5, 'Türbin Kartı'], [6, '“XT-7”']), [
    { label: 'S3::Motor_ECU', name: 'Motor ECU' }, { label: 'S3::olcum masasi v2', name: 'Ölçüm Masası v2' }, { label: 'S3::Test', name: null }, { label: 'S3::RS-485', name: 'RS485' },
    { label: 'S3::Türbin kartı projesi', name: 'Türbin Kartı' }, { label: 'S3::XT-7', name: 'XT-7' },
  ]);
  // Uydurulan sözcük, değişen kod, ilgisiz proje, listede olmayan numara ve ikinci kez söylenen ad alınmaz.
  assert.deepEqual(oku([1, 'Motor Kontrol ECU'], [4, 'RS-486'], [6, 'XT-8'], [3, 'Batarya'], [9, 'Motor ECU'], [0, 'Motor ECU'], [2, '  ']), []);
  assert.deepEqual(oku([1, 'Motor ECU'], [1, null]), [{ label: 'S3::Motor_ECU', name: 'Motor ECU' }]);
  for (const bozuk of [null, 'Motor ECU', {}, { projeler: 'Motor ECU' }, [1]]) assert.equal(q.read(bozuk), null);
  assert.deepEqual(q.read({ projeler: [null, 3, { no: 'x', ad: 'Motor ECU' }, { no: 1 }, { no: 1, ad: 7 }] }), []);
});

test('modelin söyledikleri tabloya işlenir, kullanıcının değiştirdiği satıra dokunulmaz', () => {
  const s = bos(), rows = labelRows(projeler(s), [e('S3::motor_ecu', 5), e('S3::Saha', 4), e('S3::Destek', 3), e('S3::bat', 2), e('S3::Kart', 1)]);
  const kart = rows.find((r) => r.label === 'S3::Kart')!;
  Object.assign(kart, { name: 'Sürücü kartı', own: true });
  const sonra = withNames(rows, [
    { label: 'S3::motor_ecu', name: 'Motor ECU' }, { label: 'S3::Saha', name: null }, { label: 'S3::Destek', name: 'Destek' }, { label: 'S3::bat', name: 'Batarya' }, { label: 'S3::Kart', name: null },
  ], projeler(s));
  const nasil = (label: string) => { const r = sonra.find((x) => x.label === label)!; return [r.name, r.projectId, r.on, r.kind]; };
  assert.deepEqual(nasil('S3::motor_ecu'), ['Motor ECU', null, true, false]);
  assert.deepEqual(nasil('S3::Saha'), ['Saha', null, false, true]);
  assert.deepEqual(nasil('S3::Destek'), ['Destek', null, false, true], 'genel ad, model proje dese de seçilmez');
  assert.deepEqual(nasil('S3::bat'), ['Batarya', projeId(s, 'Batarya'), true, false]);
  assert.deepEqual(nasil('S3::Kart'), ['Sürücü kartı', null, true, false]);
});
