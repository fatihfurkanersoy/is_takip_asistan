// Proje renkleri: bakışta ayrılmalı, yeni projeye kullanılmayan bir ton önerilmeli.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { distance, freshColor } from '../../src/core/color.ts';
import { COLORS, ICON_NAMES, ICONS } from '../../src/core/model.ts';
import { defaultSettings } from '../../src/core/settings.ts';
import { ornek } from './yardim.ts';

const TASARIM = ['#ff7b61', '#ffd052', '#aa8aff', '#41d9ee', '#fc75d5', '#94dc58'];
/** Yazının zeminden ayrılma oranı (WCAG). Küçük yazıda en az 4,5 aranır. */
const parlaklik = (hex: string) =>
  [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((s, c, i) => s + c * [0.2126, 0.7152, 0.0722][i]!, 0);
const karsitlik = (a: string, b: string) => {
  const [acik, koyu] = [parlaklik(a), parlaklik(b)].sort((x, y) => y - x) as [number, number];
  return (acik + 0.05) / (koyu + 0.05);
};
const ciftler = (renkler: readonly string[]) => renkler.flatMap((a, i) => renkler.slice(i + 1).map((b) => [a, b] as const));

test('tasarımın altı rengi önde gelir, hiçbir ikili birbirine karışmaz', () => {
  assert.deepEqual(COLORS.slice(0, 6), TASARIM);
  for (const [a, b] of ciftler(TASARIM)) assert.ok(distance(a, b) > 14, `${a} ile ${b}`);
  for (const [a, b] of ciftler(COLORS)) assert.ok(distance(a, b) > 11, `${a} ile ${b}`);
  for (const c of COLORS) assert.ok(distance(c, defaultSettings.accent) > 10, `${c} arayüzün çelik mavisine karışıyor`);
});

test('proje rengi hem panelde yazı hem düğmede zemin olarak okunur', () => {
  for (const c of COLORS) {
    assert.ok(karsitlik(c, '#171c25') >= 4.5, `${c} panelde`);
    assert.ok(karsitlik(c, '#1f1a22') >= 4.5, `${c} İşi bitir düğmesinde`);
  }
});

test('ilk altı proje tasarımdaki sırayla altı ayrı renk alır', () => {
  const kullanilan: string[] = [];
  while (kullanilan.length < 6) kullanilan.push(freshColor(kullanilan));
  assert.deepEqual(kullanilan, TASARIM);
});

test('önceki sürümün renkleri de dolu sayılır', () => {
  // Eski somon mercana, kehribar altın sarısına, lila mora göze aynı gelecek kadar yakın.
  assert.equal(freshColor(['#ff9984', '#f6c477', '#b99afe']), '#41d9ee');
  assert.equal(freshColor(['#6de9c0', '#f6c477', '#b99afe', '#84baff']), '#ff7b61');
});

test('proje sayısı renk sayısını geçince en az kullanılan ton yine önerilir', () => {
  assert.equal(freshColor([...COLORS]), COLORS[0]);
  assert.equal(freshColor([...COLORS, COLORS[0], COLORS[1]]), COLORS[2]);
});

test('örnek projeler tasarımdaki renk ve simgelerle gelir', () => {
  assert.deepEqual(Object.values(ornek().projects).map((p) => [p.name, p.color, p.icon]), [
    ['Motor ECU', '#ff7b61', 'chip'], ['Batarya', '#ffd052', 'battery'], ['Telemetri', '#aa8aff', 'radio'], ['Sensör Kartı', '#41d9ee', 'wave'],
  ]);
});

test('simge seçicide motorlar başta, işlemciler ardından gelir, eski simgeler durur', () => {
  assert.deepEqual(ICONS.slice(0, 4).map((x) => ICON_NAMES[x]), ['Türbin', 'Türbinli motor', 'Piston', 'Motor']);
  const sira = (ad: string) => ICONS.findIndex((x) => ICON_NAMES[x] === ad);
  assert.ok(sira('Pervane') < sira('İşlemci') && sira('İşlemci ailesi') < sira('Batarya'));
  // 1.1.0 ile kaydedilmiş projeler bu adları kullanıyor.
  for (const eski of ['chip', 'battery', 'radio', 'wave', 'gauge', 'plug', 'layers', 'code', 'screen', 'home', 'car', 'book', 'cube', 'bolt'] as const) assert.ok(ICONS.includes(eski), eski);
  assert.equal(new Set(Object.values(ICON_NAMES)).size, ICONS.length, 'her simgenin adı ayrı');
});
