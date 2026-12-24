// Modele giden sistem metni: bölümler, birlikte sorulan işler, değişen metnin sürümü ve eski ayarın korunması.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULTS, isEdited, lostFields, noPrompts, PROMPT_IDS, promptVersion, SHAPE, shapeOf, systemOf, textOf, textsOf, withTexts, type PromptId } from '../../src/core/ai-prompts.ts';
import { questions, trialQuestion } from '../../src/core/brief.ts';
import { noteQuestions } from '../../src/core/notes.ts';
import { defaultSettings, patchSettings, readSettings } from '../../src/core/settings.ts';
import { emptyState, type State } from '../../src/core/model.ts';

const UCU: PromptId[] = ['match', 'issue', 'text'];
const satirlar = (metin: string) => metin.split('\n');

test('metin yalnız üç bölümden kurulur: kod cümle eklemez, bölümlerdeki hiçbir satır kaybolmaz', () => {
  for (const id of PROMPT_IDS) {
    const { start, own, end } = DEFAULTS[id], beklenen = [start, own, end].filter(Boolean).join('\n').replaceAll(SHAPE, shapeOf([id]));
    assert.equal(systemOf(undefined, [id]), beklenen, id);
  }
  // Birlikte sorulunca aynı olan satır bir kez yazılır, ortak son satır en sonda bir kez durur ve bütün alanları söyler.
  const hepsi = satirlar(systemOf(undefined, UCU)), kaynak = new Set(UCU.flatMap((id) => Object.values(DEFAULTS[id]).flatMap(satirlar)).map((l) => l.replaceAll(SHAPE, shapeOf(UCU))));
  assert.deepEqual(new Set(hepsi), kaynak);
  assert.equal(hepsi.length, kaynak.size, 'yinelenen satır yok');
  assert.equal(hepsi.at(-1), `Yalnız istenen JSON nesnesini yaz, açıklama ekleme. Biçim: ${shapeOf(UCU)}`);
  assert.deepEqual(['İş eşleştirme:', 'Yeni iş:', 'Yazım:', 'Yanıt kuralları:'].map((x) => hepsi.indexOf(x)).toSorted((a, b) => a - b), ['İş eşleştirme:', 'Yeni iş:', 'Yazım:', 'Yanıt kuralları:'].map((x) => hepsi.indexOf(x)));
});

test('eşleştirme varsayılanı uyan, uymayan ve belirsiz örneği söyler', () => {
  const { own } = DEFAULTS.match;
  for (const parca of ['“XYZ proje toplantısı” ile “XYZ | Toplantı&Destek”', '“XYK | Toplantı&Destek”', 'yalnız “toplantı” ya da yalnız “XYZ”', 'yazım hatası', 'açık olanı seç']) assert.ok(own.includes(parca), parca);
});

test('her bölüm değişir; değişen metin olduğu gibi gider, öbür bölümler ve yönergeler yerinde kalır', () => {
  const benim = withTexts({}, 'match', { start: '  Yalnız Türkçe düşün.  ', own: 'İlk satır.\n\nBoş satırdan sonra.', end: 'Yanıt: {{ bicim }}' });
  assert.equal(systemOf(benim, ['match']), `Yalnız Türkçe düşün.\nİlk satır.\n\nBoş satırdan sonra.\nYanıt: ${shapeOf(['match'])}`);
  assert.equal(systemOf(benim, ['text']), systemOf(undefined, ['text']));
  assert.deepEqual([isEdited(benim, 'match'), isEdited(benim, 'match', ['own']), isEdited(benim, 'text')], [true, true, false]);
  assert.deepEqual(textsOf(benim, 'issue'), DEFAULTS.issue);
  // Bölüm tek tek varsayılana döner. Varsayılanla aynı metin boş saklanır, sonraki sürümün varsayılanı ona da gelir.
  const donen = withTexts(benim, 'match', { ...textsOf(benim, 'match'), start: `${DEFAULTS.match.start}\n` });
  assert.deepEqual([donen.promptStarts.match, textOf(donen, 'match', 'start'), donen.promptEnds.match], ['', DEFAULTS.match.start, 'Yanıt: {{ bicim }}']);
  assert.deepEqual([isEdited(donen, 'match', ['start']), isEdited(donen, 'match')], [false, true]);
});

test('sürüm: hangi bölüm değişirse değişsin yenilenir, ilgisiz yönergeyle değişmez', () => {
  const ilk = promptVersion(undefined, UCU), degisen = (['start', 'own', 'end'] as const).map((x) => promptVersion(withTexts({}, 'match', { ...DEFAULTS.match, [x]: 'Başka.' }), UCU));
  assert.equal(new Set([ilk, ...degisen]).size, 4);
  const notlar = withTexts({}, 'notes', { ...DEFAULTS.notes, own: 'Başka.' });
  assert.equal(promptVersion(notlar, UCU), ilk);
  assert.equal(promptVersion(withTexts({}, 'match', { ...DEFAULTS.match, own: ` ${DEFAULTS.match.own}\n` }), UCU), ilk, 'varsayılanı geri yazmak değiştirmez');
});

test('yanıtın alanları silinirse söylenir; yer tutucu ya da alanın adı durdukça sorun yoktur', () => {
  assert.deepEqual(PROMPT_IDS.flatMap((id) => lostFields(DEFAULTS[id], id)), []);
  assert.deepEqual(lostFields({ start: '', own: 'Bul.', end: 'JSON yaz.' }, 'match'), ['eslesme', 'is']);
  assert.deepEqual(lostFields({ start: '', own: 'Bul.', end: '“eslesme” alanını doldur.' }, 'match'), ['is']);
  assert.deepEqual(lostFields({ start: '', own: 'Bul.', end: '{"eslesme": "yok", "is": null}' }, 'match'), []);
});

test('özet, not ve iş önerisi de aynı yerden kurulur; hangi bölüm değişirse değişsin yeniden sorulur', () => {
  const s = emptyState() as { [K in keyof State]: Record<string, State[K][string]> }, ctx = { now: Date.UTC(2026, 11, 23, 12), today: '2026-12-23', id: () => 'x' } as const;
  s.projects.p = { id: 'p', name: 'Fan', color: '#ff7b61', icon: 'fan' as never, pos: 0, note: { text: 'Kablo sipariş edilecek', at: ctx.now - 5 * 3_600_000 }, labels: [], repos: [], wiki: null, archivedAt: null, createdAt: 0 };
  for (const n of [1, 2]) s.activities[`g${n}`] = { id: `g${n}`, projectId: 'p', kind: 'push', text: `dal${n}: değişiklik`, url: null, at: ctx.now - n * 3_600_000 };
  const sor = (kitap = {}) => questions(s, { status: true, day: false, tasks: true, ...kitap }, ctx), ilk = sor();
  assert.deepEqual(ilk.map((q) => [q.job, q.system === systemOf(undefined, [q.job])]), [['status', true], ['ideas', true]]);
  for (const x of ['start', 'own', 'end'] as const) {
    const yeni = sor(withTexts({}, 'status', { ...DEFAULTS.status, [x]: 'Başka.' }));
    assert.notEqual(yeni[0]!.key, ilk[0]!.key, x);
    assert.equal(yeni[1]!.key, ilk[1]!.key, 'öbür soru yeniden sorulmaz');
    assert.ok(yeni[0]!.system.includes('Başka.'));
  }
  assert.equal(sor()[0]!.key, ilk[0]!.key, 'aynı kayıt ve aynı yönerge yeniden sorulmaz');
  // Deneme, gerçek sorunun kurduğu metni kullanır.
  const deneme = trialQuestion('status', 'dal1: değişiklik', {}), gercek = ilk[0]!;
  assert.equal(deneme.system, gercek.system);
  assert.deepEqual([satirlar(gercek.user)[0], satirlar(gercek.user)[1], deneme.user], ['Son not: Kablo sipariş edilecek', 'Nottan sonra yapılanlar:', 'Nottan sonra yapılanlar:\n- dal1: değişiklik']);
  const not = { id: 'n', projectId: 'p', title: '', text: 'Kablo siparişini ver', day: ctx.today, meetingId: null, createdAt: 0 };
  assert.equal(noteQuestions(s, not)[0]!.system, systemOf(undefined, ['notes']));
  assert.equal(noteQuestions(s, not, withTexts({}, 'notes', { ...DEFAULTS.notes, end: 'Liste yaz.' }))[0]!.system, `${DEFAULTS.notes.start}\n${DEFAULTS.notes.own}\nListe yaz.`);
});

test('1.6.2’nin kaydettiği özel metin ortadaki bölümde durur, yeni bölümler varsayılanla gelir', () => {
  const eski = { ...defaultSettings, ai: { ...defaultSettings.ai, prompts: { match: 'Yalnız bana atananlara bak.', issue: '', text: '', status: '', day: '', notes: '', ideas: '' } } } as Record<string, unknown>;
  const { promptStarts, promptEnds, ...ai } = eski.ai as Record<string, unknown>;
  assert.ok(promptStarts && promptEnds);
  const s = readSettings({ ...eski, ai });
  assert.deepEqual(textsOf(s.ai, 'match'), { ...DEFAULTS.match, own: 'Yalnız bana atananlara bak.' });
  assert.deepEqual([s.ai.prompts.probe, s.ai.promptStarts, s.ai.promptEnds], ['', noPrompts(), noPrompts()]);
  // Uzun metin kesilmez: sınırı aşan bölüm kaydedilmez, eskisi kalır.
  const yaz = (n: number) => patchSettings(s, { ai: withTexts(s.ai, 'match', { ...DEFAULTS.match, end: 'x'.repeat(n) }) }).ai.promptEnds.match.length;
  assert.deepEqual([yaz(4000), yaz(4001)], [4000, 0]);
});
