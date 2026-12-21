import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { diffStates } from '../../src/core/model.ts';
import { Mirror } from '../../src/main/mirror.ts';
import { Records } from '../../src/main/records.ts';
import { an, gun, ornek, projeId, PZT } from '../core/yardim.ts';

const temizlik: (() => void)[] = [];
after(() => temizlik.forEach((is) => is()));
function kur() {
  const klasor = fs.mkdtempSync(path.join(os.tmpdir(), 'asistan-md-')), hedef = path.join(klasor, 'kasa'), saat = { simdi: an(PZT, '09:50') };
  fs.mkdirSync(hedef);
  const records = new Records(path.join(klasor, 'veri'), () => saat.simdi);
  records.own.external(diffStates(records.own.state, ornek()));
  const kopya = new Mirror({ records, now: () => saat.simdi });
  temizlik.push(() => { kopya.stop(); records.close(); fs.rmSync(klasor, { recursive: true, force: true }); });
  const yol = (ad: string) => path.join(hedef, 'Asistan', ad), oku = (ad: string) => fs.readFileSync(yol(ad), 'utf8');
  return { records, kopya, hedef, saat, yol, oku };
}

test('kapalıyken tek dosya yazılmaz', () => {
  const { kopya, hedef } = kur();
  kopya.write();
  assert.deepEqual(fs.readdirSync(hedef), []);
});

test('klasör seçilince hafta ve projeler yazılır, değişiklikle yenilenir', () => {
  const { records, kopya, hedef, oku } = kur();
  kopya.connect(hedef);
  assert.match(oku('Haftalar/2026-12-21.md'), /Dünkü testin raporunu yaz/);
  assert.match(oku('Projeler/Batarya.md'), /# Batarya/);
  records.own.run({ type: 'project.note', id: projeId(records.own.state, 'Batarya'), text: 'Hücreler geldi.' });
  kopya.write();
  assert.match(oku('Projeler/Batarya.md'), /Hücreler geldi\./);
  assert.deepEqual([kopya.status.ready, kopya.status.problem], [true, null]);
});

test('kullanıcının kendi dosyasına dokunulmaz', () => {
  const { records, kopya, hedef, yol, oku } = kur();
  fs.mkdirSync(yol('Projeler'), { recursive: true });
  fs.writeFileSync(yol('Projeler/Batarya.md'), 'Benim notum');
  fs.writeFileSync(yol('Projeler/Günlük.md'), 'Benim günlüğüm');
  kopya.connect(hedef);
  assert.equal(oku('Projeler/Batarya.md'), 'Benim notum');
  assert.match(kopya.status.problem!, /Batarya\.md sana ait/);
  records.own.run({ type: 'project.remove', id: projeId(records.own.state, 'Batarya') });
  kopya.write();
  assert.deepEqual([oku('Projeler/Batarya.md'), oku('Projeler/Günlük.md')], ['Benim notum', 'Benim günlüğüm']);
});

test('adı değişen ya da silinen projenin eski dosyası kalkar, eski haftalar durur', () => {
  const { records, kopya, hedef, saat, yol } = kur();
  kopya.connect(hedef);
  records.own.run({ type: 'project.edit', id: projeId(records.own.state, 'Batarya'), name: 'Pil' });
  records.own.run({ type: 'project.remove', id: projeId(records.own.state, 'Telemetri') });
  saat.simdi = an(gun(28));
  kopya.write();
  assert.deepEqual(fs.readdirSync(yol('Projeler')).sort(), ['Motor ECU.md', 'Pil.md', 'Sensör Kartı.md']);
  assert.ok(fs.existsSync(yol('Haftalar/2026-12-21.md')) && fs.existsSync(yol('Haftalar/2027-01-18.md')));
});

test('yalnız harf büyüklüğü değişen projenin dosyası silinmez', () => {
  const { records, kopya, hedef, oku } = kur();
  kopya.connect(hedef);
  records.own.run({ type: 'project.edit', id: projeId(records.own.state, 'Batarya'), name: 'BATARYA' });
  kopya.write();
  assert.match(oku('Projeler/BATARYA.md'), /# BATARYA/);
});

test('aynı içerik yeniden yazılmaz', () => {
  const { kopya, hedef, yol } = kur();
  kopya.connect(hedef);
  const eski = new Date(2020, 1, 1);
  fs.utimesSync(yol('Projeler/Batarya.md'), eski, eski);
  kopya.write();
  assert.equal(fs.statSync(yol('Projeler/Batarya.md')).mtimeMs, eski.getTime());
});

test('klasör yoksa oluşturulmaz, sorun söylenir ve dönünce düzelir', () => {
  const { kopya, hedef, oku } = kur();
  kopya.connect(hedef);
  fs.renameSync(hedef, `${hedef}-yok`);
  kopya.write();
  assert.equal(fs.existsSync(hedef), false);
  assert.match(kopya.status.problem!, /Klasör bulunamadı/);
  fs.renameSync(`${hedef}-yok`, hedef);
  kopya.tick();
  assert.equal(kopya.status.problem, null);
  assert.match(oku('Projeler/Batarya.md'), /# Batarya/);
});

test('kapanırken bekleyen değişiklik de yazılır', () => {
  const { records, kopya, hedef, oku } = kur();
  kopya.connect(hedef);
  records.own.run({ type: 'project.note', id: projeId(records.own.state, 'Batarya'), text: 'Son dakika notu.' });
  kopya.stop();
  assert.match(oku('Projeler/Batarya.md'), /Son dakika notu\./);
});
