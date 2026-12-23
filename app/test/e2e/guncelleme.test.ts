// Yeni sürümün ilk açılışı: gerçek Chromium klasörü ve Windows’un kasasıyla.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ANAHTAR, sahteGitLab, sahteIs } from '../sahte-gitlab.ts';
import { ac, type Uygulama } from './yardim.ts';

const cagir = async (u: Uygulama, ad: string, ...x: unknown[]) => {
  const r = await u.p.evaluate(([a, y]) => (window as any).asistan.call(a, ...y), [ad, x] as const);
  if (!r.ok) throw Error(`${ad}: ${r.message}`);
  return r.value;
};
/** Kullanıcının “Çıkış” demesi gibi. Anahtarların şifresi o an diske yazılmamışsa kapanırken yazılır. */
async function cik(u: Uygulama) {
  const kapandi = u.app.waitForEvent('close');
  await u.app.evaluate(({ app }) => app.quit()).catch(() => {});
  await kapandi;
}

test('güncellemeden sonra kayıtlar, ayarlar ve bağlantılar durur, gerisi sıfırdan başlar', async () => {
  const klasor = fs.mkdtempSync(path.join(os.tmpdir(), 'asistan-guncelleme-')), yol = (...x: string[]) => path.join(klasor, ...x);
  const s = await sahteGitLab(), kuruldu = /Asistan \d+\.\d+\.\d+ kuruldu\. Kayıtların ve ayarların duruyor\./;
  s.isler = [sahteIs(s, 1, 'Batarya: Hücre testi')];
  const artik = [['pencere.json'], ['sistem', 'pencere.json'], ['sistem', 'Eski önbellek', 'dosya']];
  const birak = () => artik.forEach((x) => { fs.mkdirSync(path.dirname(yol(...x)), { recursive: true }); fs.writeFileSync(yol(...x), '{}'); });
  const kalan = () => artik.filter((x) => fs.existsSync(yol(...x))).length;
  let u = await ac({ ornek: false, klasor });
  try {
    await cagir(u, 'run', { type: 'project.add', name: 'Batarya', color: '#FFD052', icon: 'battery' });
    await cagir(u, 'settings', { lead: 15, rows: 8 });
    await cagir(u, 'connectGitLab', `${s.url}/ekip/isler`, ANAHTAR);
    const once = await cagir(u, 'boot');
    assert.equal(await u.p.getByText(kuruldu).count(), 0, 'ilk kurulumda bir şey söylenmez');
    await cik(u);

    birak();
    fs.writeFileSync(yol('sistem', 'surum'), '1.0.0');
    u = await ac({ ornek: false, klasor });
    await u.p.getByText(kuruldu).waitFor();
    assert.equal(kalan(), 0);
    const simdi = await cagir(u, 'boot');
    assert.deepEqual([simdi.state.projects, simdi.settings], [once.state.projects, once.settings]);
    s.istekler.length = 0;
    await cagir(u, 'readGitLab');
    const { ready, problem } = (await cagir(u, 'boot')).status.gitlab;
    assert.deepEqual({ ready, problem }, { ready: true, problem: null }, 'saklanan anahtar yeni sürümde de açılır');
    assert.ok(s.istekler.length > 0);
    assert.deepEqual(fs.readdirSync(yol('yedekler')).filter((x) => x.startsWith('guncelleme-oncesi-')).length, 1);
    await cik(u);

    birak();
    u = await ac({ ornek: false, klasor });
    assert.equal(kalan(), artik.length, 'aynı sürüm yeniden açılınca hiçbir şey silinmez');
    assert.equal(await u.p.getByText(kuruldu).count(), 0);
    assert.deepEqual(u.hatalar, []);
  } finally {
    await u.kapat();
    await s.kapat();
    fs.rmSync(klasor, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});
