// GitLab sekmesinin saklanan seçimleri, boş ve kesintili hâlleri, gece yarısı, kalabalık proje, büyük yazı ve fotoğraflar.
import assert from 'node:assert/strict';
import type { Page } from 'playwright-core';
import { ahmet, deniz, eda, ornekIs, ornekIsler, osman } from '../ekip-ornek.ts';
import { boyut, dugme, otur, type Uygulama } from './yardim.ts';
import { ayrinti, baglan, cizelge, cubuk, dene, git, kisiler, kutu, okundu, sayilar, sec, sekme, yenile, yeniden } from './ekip-yardim.ts';

const aralik = (p: Page) => p.locator('.gl-when b').innerText();
const kaydi = (p: Page) => p.evaluate(() => Math.round(document.querySelector('.scroll')!.scrollTop));
const kaydir = async (p: Page, y: number) => { await p.evaluate((n) => document.querySelector('.scroll')!.scrollTo(0, n), y); await otur(p); };
const bekle = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Tepside beklerken bırakılan pencere yeniden açılır. */
async function tepsiden(u: Uygulama) {
  const acik = () => u.app.windows().find((w) => w.url().endsWith('index.html'));
  await u.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().endsWith('index.html'))!.close());
  for (let i = 0; i < 100 && acik(); i++) await bekle(50);
  assert.ok(!acik(), 'pencere bırakıldı');
  await u.app.evaluate(({ app }) => app.emit('second-instance', {}, []));
  for (let i = 0; i < 160 && !acik(); i++) await bekle(50);
  u.p = acik()!;
  u.p.setDefaultTimeout(4000);
  u.p.on('pageerror', (e) => u.hatalar.push(String(e)));
  await u.p.waitForSelector('.iz .mast');
}

await dene('seçimler yeniden açılınca, çizelgenin yeri sekme değişince ve tepsiden dönünce durur', async (u) => {
  await baglan(u.p);
  await sekme(u.p);
  await dugme(u.p, 'Bana özel').click();
  await u.p.getByLabel('Ölçek').selectOption('28');
  await u.p.getByLabel('Tarihsizleri göster').check();
  await dugme(u.p, 'Sonraki hafta').click();
  await dugme(u.p.locator('.gl-group', { hasText: 'Osman' }), /işleri/).click();
  await kaydir(u.p, 90);
  const bak = async () => [await cizelge(u.p), await aralik(u.p), await sayilar(u.p), await kaydi(u.p)] as const;
  const once = await bak();
  assert.deepEqual([once[1], once[3], once[0].map((x) => x[0])], ['21 Ara 2026 – 17 Oca 2027', 90, ['Deniz Yılmaz Kara', 'Ahmet', 'Osman', 'Eda', 'Atanmamış']]);
  await dugme(u.p, 'Takvim').click();
  await dugme(u.p, 'GitLab').click();
  await otur(u.p);
  assert.deepEqual(await bak(), once, 'sekme değişince');
  await tepsiden(u);
  await okundu(u.p);
  await otur(u.p);
  assert.deepEqual(await bak(), once, 'tepsiden dönünce');

  await sec(u.p, 'Deniz', 'Osman', 'Eda');
  // Yeniden açılan program Planım’la başlar; seçimler durur, çizelge bugünün çevresindedir.
  await yeniden(u);
  assert.equal(await dugme(u.p, 'Planım').getAttribute('aria-current'), 'page');
  await sekme(u.p);
  assert.deepEqual([(await cizelge(u.p)).map((x) => x[0]), await aralik(u.p), await u.p.getByLabel('Ölçek').inputValue(), await u.p.getByLabel('Tarihsizleri göster').isChecked(), await kaydi(u.p)], [['Deniz Yılmaz Kara', 'Osman', 'Eda'], '14 Ara 2026 – 10 Oca 2027', '28', true, 0], 'tarihsizler sayılınca Osman’ın 4, Eda’nın 3 işi var');
  // Fareyle seçilen ara ölçek de, liste görünümü de saklanır.
  const gunler = (await u.p.locator('.gl-days').boundingBox())!;
  await u.p.mouse.move(gunler.x + 300, gunler.y + 100);
  await u.p.mouse.wheel(0, -300);
  await otur(u.p);
  await dugme(u.p, 'Tüm işler').click();
  await yeniden(u);
  await sekme(u.p);
  assert.equal(await dugme(u.p, 'Tüm işler').getAttribute('aria-pressed'), 'true');
  await dugme(u.p, 'Ekip planı').click();
  assert.equal(await u.p.getByLabel('Ölçek').inputValue(), '18');
  // Yeniden açılan pencere daha yüksektir, orada da kayacak kadar iş olmalı.
}, { boy: 700, ortam: { ASISTAN_BIRAK: '300' }, isler: [...ornekIsler(), ...Array.from({ length: 20 }, (_, i) => ornekIs(201 + i, `Ek iş ${i + 1}`, '2026-12-14', '2027-01-10', [deniz]))] });

await dene('bağlı değilken, boş projede, erişim kalkınca ve ağ yokken ne olduğu yazar', async (u) => {
  await u.p.keyboard.press('5');
  await u.p.getByRole('heading', { name: 'GitLab bağlı değil' }).waitFor();
  await dugme(u.p, 'GitLab ayarlarını aç').click();
  assert.equal(await dugme(u.p, 'Ayarlar').getAttribute('aria-current'), 'page');
  await u.p.locator('.panel[data-flash]', { hasText: 'GitLab' }).waitFor();

  // İlk okuma sürerken söylenir, liste yorumları beklemeden gelir.
  git.gecikme = 250;
  // İki yazı da görülene kadar yanıt tutulur: örnek proje küçük, yük altında yazılar görülmeden geçiyordu.
  const okunuyor = Promise.withResolvers<void>(), yorumlarda = Promise.withResolvers<void>();
  git.araya = (yol, yanit) => {
    const is = /issues\/(\d+)\/notes/.exec(yol)?.[1], uye = yol.includes('/members/all');
    if (!is && !uye) return false;
    void (is ? yorumlarda : okunuyor).promise.then(() => yanit.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(is ? (git.yorumlar[Number(is)] ?? []) : git.uyeler)));
    return true;
  };
  await baglan(u.p, undefined, false);
  await dugme(u.p, 'GitLab').click();
  await u.p.getByRole('heading', { name: 'Ekibin işleri okunuyor…' }).waitFor();
  okunuyor.resolve();
  await u.p.getByText(/^Yorumlar okunuyor, \d+ iş kaldı$/).waitFor();
  assert.equal((await cizelge(u.p)).length, 1);
  yorumlarda.resolve();
  await okundu(u.p);
  Object.assign(git, { gecikme: 0, araya: null });

  // Ağ yokken açılınca son bilgi okunduğu saatle görünür.
  git.araya = (_, yanit) => (yanit.destroy(), true);
  await yeniden(u, { saat: '2026-12-23T10:20:05' });
  await dugme(u.p, 'GitLab').click();
  await u.p.locator('.gl-warnings').getByText('Görünen bilgi 09:50 okumasından.').waitFor();
  assert.deepEqual([await sayilar(u.p), (await u.p.locator('.gl-read').innerText()).includes('Son okuma 09:50')], ['6 iş 1 geciken', true]);

  // Erişim kalkınca eski bilgi gösterilmez.
  git.araya = (yol, yanit) => yol.includes('scope=all') && !!yanit.writeHead(403, { 'content-type': 'application/json' }).end('{"message":"403 Forbidden"}');
  await dugme(u.p, 'Yenile').click();
  await u.p.getByRole('heading', { name: 'Bu projeye erişim yok' }).waitFor();
  assert.ok(!(await u.p.locator('main').innerText()).includes('Ölçüm raporu'));
  git.araya = null;
  await dugme(u.p, 'Yeniden dene').click();
  await okundu(u.p);
  assert.equal(await sayilar(u.p), '6 iş 1 geciken');

  // Bütün işler kapanınca.
  for (const i of git.isler) i.state = 'closed';
  await yenile(u.p);
  await u.p.getByRole('heading', { name: 'Bu projede açık iş yok' }).waitFor();
  assert.equal(await sayilar(u.p), '0 iş');
});

await dene('gece yarısı geçince gecikme, bugün çizgisi ve sayılar kendiliğinden değişir', async ({ p }) => {
  await baglan(p);
  await sekme(p);
  const durum = async (iid: number) => (await cubuk(p, iid).locator('.gl-due').innerText()).trim();
  assert.deepEqual([await durum(47), await durum(38), await durum(52), await sayilar(p)], ['20 Ara · 3 gün gecikti', '23 Ara · Bugün', '25 Ara · 2 gün kaldı', '6 iş 1 geciken']);
  await p.getByText('24 Aralık 2026 · Perşembe').waitFor({ timeout: 25_000 });
  assert.deepEqual([await durum(47), await durum(38), await durum(52), await sayilar(p)], ['20 Ara · 4 gün gecikti', '23 Ara · 1 gün gecikti', '25 Ara · 1 gün kaldı', '6 iş 2 geciken']);
  assert.equal((await p.locator('.gl-cell.now').innerText()).replace(/\s+/g, ' '), '24 Aralık 2026 Bugün 24');
  await dugme(p, 'Tüm işler').click();
  await otur(p);
  assert.match(await p.locator('[data-iid="38"]').innerText(), /1 gün gecikti/);
}, { saat: '2026-12-23T23:59:48' });

await dene('yüzlerce işte yalnız ekrana yakın satırlar çizilir, son satıra kadar gidilir', async ({ p }) => {
  await baglan(p);
  await sekme(p);
  assert.equal(await sayilar(p), '300 iş');
  assert.ok((await p.locator('.gl-job').count()) < 110, 'görünmeyen satırlar çizilmez');
  const son = await p.evaluate(() => document.querySelector('.scroll')!.scrollHeight);
  assert.ok(son > 300 * 24, 'kaydırma çubuğu bütün işlerin boyunu bilir');
  await kaydir(p, son);
  await cubuk(p, 300).waitFor();
  assert.ok((await p.locator('.gl-job').count()) < 110);
  // Gün başlığı üstte, çizelgenin çubuğu ekranda kalır.
  await kaydir(p, 5000);
  const [bas, alt, kutu] = await p.evaluate(() => ['.gl-head', '.gl-foot', '.scroll'].map((q) => { const r = document.querySelector(q)!.getBoundingClientRect(); return [Math.round(r.top), Math.round(r.bottom)]; }));
  assert.deepEqual([bas![0], alt![1]], [kutu![0], kutu![1]]);
  // Klavyeyle inerken sıradaki iş hep çizilidir.
  await p.locator('.gl-job').first().focus();
  for (let i = 0; i < 60; i++) await p.keyboard.press('ArrowDown');
  const gorunen = await p.evaluate(() => { const r = document.activeElement!.getBoundingClientRect(); return [document.activeElement!.className.includes('gl-job'), r.top > 0 && r.bottom < innerHeight]; });
  assert.deepEqual(gorunen, [true, true]);
  await dugme(p, 'Tüm işler').click();
  assert.equal(await p.locator('.gl-line:not(.heads)').count(), 300);
}, { isler: Array.from({ length: 300 }, (_, i) => ornekIs(i + 1, `Ölçüm işi ${i + 1}`, '2026-12-14', '2027-01-04', [deniz])) });

await dene('büyük yazıda ve dar pencerede adlar kaybolmaz, sayfa yana taşmaz', async ({ p, app }) => {
  const UZUN = 'Uzun adlı bir işin başlığı kısaltılınca tamamı fareyle üstüne gelince ya da klavyeyle seçilince okunur ve ayrıntısında yazar';
  git.isler.find((i) => i.iid === 38)!.title = UZUN;
  await baglan(p);
  await sekme(p);
  await dugme(p, 'Bana özel').click();
  const denetle = async (ad: string) => {
    await otur(p);
    const r = await p.evaluate(() => {
      const s = document.querySelector('.scroll')!, sag = s.getBoundingClientRect().right;
      const gorunur = (x: Element) => { const k = x.getBoundingClientRect(); return k.width > 20 && k.height > 8; };
      return {
        yatay: s.scrollWidth - s.clientWidth, tasan: [...s.querySelectorAll('.gl *')].filter((x) => x.getClientRects().length && !x.closest('.gl-sr,.gl-lane,.gl-days,.gl-back') && x.getBoundingClientRect().right > sag + 1).map((x) => x.className),
        kisi: [...document.querySelectorAll('.gl-group .gl-about b')].filter(gorunur).length, is: [...document.querySelectorAll('.gl-name')].filter(gorunur).length, adet: document.querySelectorAll('.gl-job').length,
      };
    });
    assert.deepEqual([r.yatay, r.tasan, r.kisi, r.is], [0, [], 5, r.adet], ad);
    await dugme(p, 'Tüm işler').click();
    assert.deepEqual(await p.evaluate(() => [document.querySelector('.scroll')!.scrollWidth - document.querySelector('.scroll')!.clientWidth, [...document.querySelectorAll('.gl-open b')].filter((x) => x.getBoundingClientRect().width > 40).length]), [0, 10], ad);
    await dugme(p, 'Ekip planı').click();
  };
  for (const [en, boy] of [[1920, 1080], [1024, 784], [760, 700], [430, 700]] as const) {
    await boyut(app, en, boy);
    await denetle(`${en}×${boy}`);
  }
  await boyut(app, 1440, 1000);
  await p.evaluate(() => (window as any).asistan.call('settings', { textSize: 200 }));
  await p.waitForFunction(() => innerWidth < 800);
  await denetle('yazı %200');
  await p.evaluate(() => (window as any).asistan.call('settings', { textSize: 100 }));
  await p.waitForFunction(() => innerWidth > 1300);
  // Kısalan başlığın tamamı üstüne gelince görünür.
  await otur(p);
  await cubuk(p, 38).hover();
  assert.equal(await kutu(p).locator('b').innerText(), UZUN);
  await p.mouse.move(5, 5);
  await cubuk(p, 38).focus();
  await p.keyboard.press('Enter');
  await ayrinti(p).getByRole('heading', { name: UZUN }).waitFor();
});

await dene('aynı gün açılıp biten, tek güne düşen ve açılışı bilinmeyen iş de seçilir', async ({ p }) => {
  await baglan(p);
  await sekme(p);
  for (const iid of [1, 2, 3]) {
    const r = (await cubuk(p, iid).boundingBox())!;
    assert.ok(r.width >= 12 && r.height === 20, `#${iid} ${r.width}`);
    await cubuk(p, iid).click();
    await ayrinti(p).waitFor();
    await p.keyboard.press('Escape');
    await ayrinti(p).waitFor({ state: 'detached' });
  }
  await cubuk(p, 3).click();
  await ayrinti(p).getByText('Bilinmiyor').waitFor();
}, { isler: [ornekIs(1, 'Aynı gün', '2026-12-28', '2026-12-28', [deniz]), ornekIs(2, 'Bugün açıldı bugün bitiyor', '2026-12-23', '2026-12-23', [deniz]), { ...ornekIs(3, 'Açılışı bozuk', '2026-12-28', '2026-12-30', [deniz]), created_at: 'dün' }] });

await dene('fotoğraflar GitLab’dan gelir ve saklanır, olmayanın baş harfleri çizilir', async (u) => {
  const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
  const yol = (id: number) => `/uploads/-/system/user/avatar/${id}/avatar.png`;
  git.fotograflar = { [yol(102)]: { tur: 'image/png', veri: PNG } };
  git.uyeler = [deniz, { ...ahmet, avatar_url: git.url + yol(102) }, { ...osman, avatar_url: git.url + yol(103) }, eda];
  await baglan(u.p);
  await sekme(u.p);
  await dugme(u.p, 'Bana özel').click();
  const yuz = (ad: string) => u.p.locator('.gl-group', { hasText: ad }).locator('.gl-face');
  const bak = async () => {
    await yuz('Ahmet').locator('img[src^="data:image/png"]').waitFor();
    assert.deepEqual([await yuz('Deniz').innerText(), await yuz('Osman').innerText()], ['DK', 'O']);
  };
  await bak();
  await dugme(u.p, /^Kişiler/).click();
  assert.equal(await kisiler(u.p).locator('img').count(), 1);
  await u.p.keyboard.press('Escape');
  git.araya = (_, yanit) => (yanit.destroy(), true);
  await yeniden(u);
  await dugme(u.p, 'GitLab').click();
  await bak();
});

await dene('örnek verilerde sekme sunucuya gitmez, kendi kayıtlarına dönünce ekip gelir', async (u) => {
  await baglan(u.p);
  await sekme(u.p);
  await u.p.evaluate(() => (window as any).asistan.call('demo', true));
  await u.p.locator('.demobar').waitFor();
  const istek = git.istekler.length;
  await dugme(u.p, 'GitLab').click();
  await u.p.getByRole('heading', { name: 'Örnek verilerde GitLab yok' }).waitFor();
  assert.equal(await u.p.locator('.gl-group').count(), 0);
  assert.equal(git.istekler.length, istek);
  await dugme(u.p, 'Kendi kayıtlarıma dön').first().click();
  await u.p.locator('.demobar').waitFor({ state: 'detached' });
  await sekme(u.p);
  assert.deepEqual((await cizelge(u.p)).map((x) => x[0]), ['Deniz Yılmaz Kara']);
});

await git.kapat();
