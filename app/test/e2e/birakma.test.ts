// Tepside beklerken ana pencerenin bellekten bırakılması ve kaldığı yerden yeniden kurulması.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Page } from 'playwright-core';
import { ac, dugme, otur, type Acilis, type Uygulama } from './yardim.ts';

const SURE = 300;
async function dene(ad: string, secenek: Acilis, is: (u: Uygulama) => Promise<void>) {
  await test(ad, async () => {
    const u = await ac({ ...secenek, ortam: { ASISTAN_BIRAK: String(SURE), ...secenek.ortam } });
    try {
      await is(u);
      assert.deepEqual(u.hatalar, []);
    } finally {
      await u.kapat();
    }
  });
}
const bekle = (ms: number) => new Promise((r) => setTimeout(r, ms));
const komut = (p: Page, c: object) => p.evaluate((x) => (window as any).asistan.call('run', x), c);
const acik = (u: Uygulama) => u.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().map((w) => w.webContents.getURL().split('/').pop()!));
const kapat = (u: Uygulama) => u.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().endsWith('index.html'))!.close());
/** Hatırlatma açılıştan on saniye sonra gelir. Sayarak beklenmez: 50 ms’lik bekleme bilgisayara göre 62 ms sürebilir. */
async function pencere(u: Uygulama, sayfa: string) {
  for (const son = Date.now() + 15_000; Date.now() < son;) {
    const p = u.app.windows().find((w) => w.url().endsWith(sayfa));
    if (p) {
      p.setDefaultTimeout(4000);
      p.on('pageerror', (e) => u.hatalar.push(String(e)));
      return p;
    }
    await bekle(50);
  }
  throw Error(sayfa + ' penceresi açılmadı');
}
/** Tepsiye tıklamakla aynı yol. */
async function ac2(u: Uygulama, ...arguman: string[]) {
  await u.app.evaluate(({ app }, a) => app.emit('second-instance', {}, a), arguman);
  const p = await pencere(u, arguman.length ? 'quick.html' : 'index.html');
  if (!arguman.length) await p.waitForSelector('.iz .mast');
  return p;
}
async function birakildi(u: Uygulama) {
  for (let i = 0; i < 100 && (await acik(u)).includes('index.html'); i++) await bekle(50);
  return !(await acik(u)).includes('index.html');
}
/** Tepsi açıklaması yalnız ilk kapanışta çıkar, denemeye karışmasın. */
async function kapatVeBirak(u: Uygulama) {
  await kapat(u);
  assert.ok(await birakildi(u), 'pencere bırakıldı');
  // Kapanan sayfa Playwright’ın listesinde biraz daha durabilir, yenisiyle karışmasın.
  if (!u.p.isClosed()) await u.p.waitForEvent('close');
}

await dene('gizli pencere bir süre sonra bırakılır, açılınca kaldığı yerdedir', {}, async (u) => {
  await u.p.keyboard.press('3');
  const yazi = () => u.p.locator('main').innerText(), basili = () => u.p.locator('.views [aria-pressed=true]').innerText();
  for (const gorunum of ['Hafta', 'Ay']) {
    await dugme(u.p, gorunum).click();
    await u.p.keyboard.press('ArrowRight');
    const once = await yazi();
    await kapatVeBirak(u);
    u.p = await ac2(u);
    assert.deepEqual([await yazi(), await basili()], [once, gorunum], 'aynı görünüm ve aynı gün');
  }

  // Büyük yazıyla sayfa pencereye sığmaz, kaydırılabilir.
  await u.p.evaluate(() => (window as any).asistan.call('settings', { textSize: 185 }));
  await u.p.keyboard.press('1');
  await otur(u.p);
  await u.p.evaluate(() => document.querySelector('.scroll')!.scrollTo(0, 90));
  await otur(u.p);
  await kapatVeBirak(u);
  u.p = await ac2(u);
  await otur(u.p);
  assert.equal(await u.p.evaluate(() => Math.round(document.querySelector('.scroll')!.scrollTop)), 90, 'sayfa kaydırıldığı yerde');
});

await dene('günlük bırakılıp açılınca aynı dönem, süzgeç ve istatistikle gelir, yazılan metin kaybolmaz', {}, async (u) => {
  const { p } = u, yazi = (x: Page) => x.locator('main').innerText();
  await p.keyboard.press('4');
  await dugme(p, 'Ay').click();
  await dugme(p, /^GitLab’a girilecekler/).click();
  await otur(p);
  assert.equal(await p.evaluate(() => { const s = document.querySelector('.scroll')!; return s.scrollHeight - s.clientHeight; }), 0, 'günler azken sağdaki özet sayfayı kaydırtmaz');
  // Denemede pencerenin yeri saklanmaz, yeniden açılan pencere daha geniştir. Sayfa ikisinde de kaysın diye yazı büyür.
  await p.evaluate(() => (window as any).asistan.call('settings', { textSize: 250 }));
  await otur(p);
  await p.evaluate(() => document.querySelector('.scroll')!.scrollTo(0, 60));
  await otur(p);
  const once = await yazi(p);
  await kapatVeBirak(u);
  u.p = await ac2(u);
  await otur(u.p);
  assert.deepEqual([await yazi(u.p), await u.p.evaluate(() => document.querySelector('.scroll')!.scrollTop)], [once, 60]);
  await dugme(u.p, 'İstatistikler').click();
  await dugme(u.p, 'Yıl').click();
  const istatistik = await yazi(u.p);
  await kapatVeBirak(u);
  u.p = await ac2(u);
  assert.equal(await yazi(u.p), istatistik);

  await dugme(u.p, 'Kayıtlara dön').click();
  await u.p.locator('.addwork').first().click();
  await u.p.keyboard.type('Yarım kalan çalışma');
  await kapat(u);
  await bekle(SURE + 900);
  assert.ok((await acik(u)).includes('index.html'), 'yazılan metin varken pencere bırakılmaz');
  await ac2(u);
  assert.equal(await u.p.getByLabel('Yapılan iş').inputValue(), 'Yarım kalan çalışma');
});

await dene('süre dolmadan açılan pencere aynı penceredir', { ortam: { ASISTAN_BIRAK: '1500' } }, async (u) => {
  await u.p.evaluate(() => ((window as any).iz = 1));
  for (let i = 0; i < 3; i++) {
    await kapat(u);
    await bekle(200);
    await ac2(u);
  }
  await bekle(1800);
  assert.equal(await u.p.evaluate(() => (window as any).iz), 1);
});

await dene('yarım kalan yazı varken pencere bırakılmaz', {}, async (u) => {
  await u.p.keyboard.press('Control+n');
  const baslik = u.p.getByLabel('Başlık', { exact: true });
  await baslik.fill('yarım kalan cümle');
  await kapat(u);
  await bekle(SURE + 900);
  assert.ok((await acik(u)).includes('index.html'));
  await ac2(u);
  assert.equal(await baslik.inputValue(), 'yarım kalan cümle');

  // Ayarlar’daki alanlar ve proje sayfasındaki satır içi giriş de yarım iştir.
  await u.p.keyboard.press('Escape');
  await dugme(u.p, 'Ayarlar').click();
  await kapat(u);
  await bekle(SURE + 900);
  assert.ok((await acik(u)).includes('index.html'));
  await ac2(u);
  await u.p.keyboard.press('2');
  await u.p.locator('.board .phead').first().click();
  await u.p.getByRole('button', { name: /^Görev ekle, / }).first().click();
  await kapat(u);
  await bekle(SURE + 900);
  assert.ok((await acik(u)).includes('index.html'));
});

await dene('pencere bırakılınca açık duran kart yerinde kalır', { ornek: false }, async (u) => {
  await kapat(u);
  const kart = await pencere(u, 'reminder.html');
  await kart.getByText('Asistan açık kaldı').waitFor();
  assert.ok(await birakildi(u));
  await bekle(500);
  assert.deepEqual(await acik(u), ['reminder.html']);
  await dugme(kart, 'Tamam').click();
});

await dene('pencere bırakılmışken hatırlatma gelir, karttan toplantı açılır', { ornek: false, saat: '2026-12-21T09:49:50' }, async (u) => {
  await komut(u.p, { type: 'meeting.add', title: 'Şema incelemesi', projectId: null, day: '2026-12-21', start: 600, duration: 30 });
  await u.p.keyboard.press('3');
  await dugme(u.p, 'Hafta').click();
  await u.p.keyboard.press('1');
  await kapat(u);
  await dugme(await pencere(u, 'reminder.html'), 'Tamam').click();
  assert.ok(await birakildi(u));
  assert.deepEqual(await acik(u), [], 'hiç pencere yokken uygulama yaşar');
  await bekle(600);
  const kart = await pencere(u, 'reminder.html');
  await kart.getByText('Şema incelemesi').click();
  const p = await pencere(u, 'index.html');
  await p.getByRole('heading', { name: 'Şema incelemesi' }).waitFor();
  assert.equal(await p.locator('.views [aria-pressed=true]').innerText(), 'Hafta', 'takvim kullanıcının bıraktığı görünümde açılır');
});

await dene('ekran geçişi açıkken de karttan toplantının paneli açılır', { ornek: false, saat: '2026-12-21T09:55:00' }, async (u) => {
  await u.p.emulateMedia({ reducedMotion: 'no-preference' });
  await komut(u.p, { type: 'meeting.add', title: 'Şema incelemesi', projectId: null, day: '2026-12-21', start: 600, duration: 30 });
  await (await pencere(u, 'reminder.html')).getByText('Şema incelemesi').click();
  await u.p.getByRole('heading', { name: 'Şema incelemesi' }).waitFor();
  assert.equal(await u.p.locator('.views [aria-pressed=true]').innerText(), 'Ay', 'görünüm seçilmediyse aylık açılır');
});

await dene('pencere bırakılmışken hızlı eklenen iş açılınca görünür, geri alınabilir', { ornek: false }, async (u) => {
  await komut(u.p, { type: 'task.add', title: 'Eski iş', projectId: null, week: '2026-12-21' });
  await kapatVeBirak(u);
  const hizli = await ac2(u, 'asistan', '--hizli');
  await hizli.getByLabel('Başlık', { exact: true }).fill('Bırakılmışken eklenen');
  await hizli.keyboard.press('Enter');
  await hizli.getByText(/eklendi/i).first().waitFor();
  const p = await ac2(u);
  await p.locator('.weekwork .line', { hasText: 'Eski iş' }).waitFor();
  const yeni = p.locator('.weekwork .line', { hasText: 'Bırakılmışken eklenen' });
  await yeni.waitFor();
  await p.keyboard.press('Control+z');
  await yeni.waitFor({ state: 'detached' });
});

await dene('art arda bırakılıp açılınca pencere ve süreç birikmez', {}, async (u) => {
  const surec = () => u.app.evaluate(({ app }) => app.getAppMetrics().length);
  let ilk = 0;
  for (let i = 0; i < 12; i++) {
    await kapatVeBirak(u);
    const p = await ac2(u);
    await p.locator('.weekwork .line').first().waitFor();
    if (i === 1) ilk = await surec();
  }
  await bekle(1000);
  assert.equal((await acik(u)).filter((x) => x === 'index.html').length, 1);
  assert.ok((await surec()) <= ilk, 'süreç sayısı artmadı');
});
