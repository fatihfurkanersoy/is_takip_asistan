// Uygulama, onaylanan tasarımla aynı stili ve aynı çizimleri kullanmalı.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { ICONS } from '../../src/core/model.ts';
import { art, LOGO, PATHS } from '../../src/ui/design/cizim.ts';
import { HEDEF, KAYNAK, KOPYA, tasarimCss, taslakHtml } from '../../scripts/tasarim.ts';

const html = fs.readFileSync(KAYNAK, 'utf8').replaceAll('\r', '');
const parca = html.slice(html.indexOf('const paths={'), html.indexOf('const projects=['));
const kaynak = vm.runInNewContext(`${parca};({paths,logo,art})`) as { paths: Record<string, string>; logo: string; art(id: string): string };

test('stil dosyası tasarım kaynağıyla aynı', () => {
  assert.equal(fs.readFileSync(HEDEF, 'utf8').replaceAll('\r', ''), tasarimCss(html));
});

test('çift tıkla açılan taslak kaynakla aynı, ağa çıkmaz', () => {
  const kopya = fs.readFileSync(KOPYA, 'utf8').replaceAll('\r', '');
  assert.equal(kopya, taslakHtml(html));
  assert.ok(kopya.includes(html.trim()));
  assert.match(kopya, /Content-Security-Policy" content="default-src 'none'/);
  assert.doesNotMatch(kopya, /https?:\/\//);
});

test('simgeler tasarımdakilerle aynı', () => {
  for (const [ad, cizim] of Object.entries(kaynak.paths)) assert.equal((PATHS as Record<string, string>)[ad], cizim, ad);
});

test('proje simgelerinin hepsi çizilidir', () => {
  const cizimler = ICONS.map((x) => (PATHS as Record<string, string>)[x]);
  assert.deepEqual(ICONS.filter((_, i) => !cizimler[i]), []);
  assert.equal(new Set(cizimler).size, ICONS.length);
});

test('marka işareti ve işlemci çizimi tasarımdakiyle aynı', () => {
  const sade = (s: string) => s.replace(/\s+/g, ' ').replace(/> </g, '><').trim();
  assert.equal(sade(LOGO), sade(kaynak.logo));
  assert.equal(sade(art('deneme')), sade(kaynak.art('deneme')));
});
