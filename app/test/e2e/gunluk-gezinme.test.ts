// Çalışma Günlüğü’nde gezinme: dönemler, geçmişe erişim, klavye, dar pencere, büyük yazı ve yoğun günler.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Page } from 'playwright-core';
import { addDays } from '../../src/core/dates.ts';
import { CARSAMBA } from '../core/calisma-ornek.ts';
import { ac, boyut, dugme, gunlukAc, gunun, kayitlar, komut, otur, temiz, type Uygulama } from './yardim.ts';

const dene = (ad: string, govde: (u: Uygulama) => Promise<void>) =>
  test(ad, async () => {
    const u = await gunlukAc();
    try {
      await u.p.keyboard.press('4');
      await u.p.locator('.workday').first().waitFor();
      await govde(u);
      await temiz(u);
    } finally {
      await u.kapat();
    }
  });
const gunler = (p: Page) => p.locator('.workday').evaluateAll((all) => all.map((x) => (x as HTMLElement).dataset.day!));
const donem = (p: Page) => dugme(p, /^Tarih seç/).textContent();
const kart = (p: Page, gun: string) => p.locator(`.workday[data-day="${gun}"]`);
const odak = (p: Page) => p.evaluate(() => (document.activeElement as HTMLElement).ariaLabel || document.activeElement!.textContent!.trim());
/** Takvimden seçilen gün. Tarayıcının takvimi testte açılmaz, seçimi doğrudan verilir. */
const tarihSec = (p: Page, gun: string) => p.locator('.loghead input[type=date]').evaluate((x: HTMLInputElement, d) => {
  x.value = d;
  x.dispatchEvent(new Event('change', { bubbles: true }));
}, gun);

await dene('günler yeniden eskiye sıralanır, dönem değişir, geçmişe erişim sınırlanmaz', async ({ p }) => {
  assert.deepEqual(await gunler(p), Array.from({ length: 10 }, (_, i) => addDays(CARSAMBA, -i)));
  assert.deepEqual(await p.locator('.weekmark').allTextContents(), ['21 – 27 Aralık 2026', '14 – 20 Aralık 2026']);
  assert.equal(await dugme(p, 'Sonraki 10 gün').isDisabled(), true, 'gelecek günler açılmaz');
  await dugme(p, 'Önceki günleri göster').click();
  await dugme(p, 'Önceki günleri göster').click();
  assert.equal(await donem(p), '24 Kasım – 23 Aralık 2026');
  assert.deepEqual(await p.locator('.weekmark').allTextContents(), ['21 – 27 Aralık 2026', '14 – 20 Aralık 2026', '7 – 13 Aralık 2026', '30 Kasım – 6 Aralık 2026', '23 – 29 Kasım 2026']);
  await dugme(p, 'Hafta').click();
  assert.deepEqual(await gunler(p), ['2026-12-23', '2026-12-22', '2026-12-21']);
  await dugme(p, 'Önceki hafta').click();
  assert.deepEqual([(await gunler(p)).length, await donem(p)], [7, '14 – 20 Aralık 2026']);
  await dugme(p, 'Ay').click();
  assert.deepEqual([(await gunler(p)).length, await donem(p)], [23, '1 – 23 Aralık 2026']);
  await dugme(p, 'Önceki ay').click();
  assert.deepEqual([(await gunler(p)).length, await donem(p)], [30, '1 – 30 Kasım 2026']);
  // Seçili döneme yeniden basmak bugünü içerenine döner.
  await dugme(p, 'Ay').click();
  assert.equal(await donem(p), '1 – 23 Aralık 2026');

  // Yıl sınırı: her kayıt kendi gününde durur.
  await komut(p, { type: 'work.add', day: '2025-12-31', title: 'Yılın son işi', minutes: 60 });
  await komut(p, { type: 'work.add', day: '2026-01-01', title: 'Yılın ilk işi', minutes: 30 });
  await dugme(p, 'Bugün').click();
  await tarihSec(p, '2026-01-02');
  assert.equal(await donem(p), '24 Aralık 2025 – 2 Ocak 2026');
  assert.deepEqual([await kart(p, '2025-12-31').locator('.workrow').count(), await kart(p, '2026-01-01').locator('.workrow').count()], [1, 1]);
  assert.match((await kart(p, '2025-12-31').locator('h2').textContent())!, /^\s*31 Ara 2025 · Çarşamba/);
  // Yıllar öncesine de yazılır. Gelecek gün seçilemez.
  await tarihSec(p, '2019-03-04');
  await kart(p, '2019-03-04').locator('.addwork').click();
  await p.keyboard.type('Eski not');
  await p.keyboard.press('Enter');
  await kart(p, '2019-03-04').locator('.workrow').getByText('Eski not').waitFor();
  await tarihSec(p, '2026-12-24');
  assert.equal(await donem(p), '23 Şubat – 4 Mart 2019');
  await dugme(p, 'Bugün').click();
  assert.equal((await gunler(p))[0], CARSAMBA);
});

await dene('sağdaki kayıt farkları seçilen güne götürür, bakılan günü gösterir', async ({ app, p }) => {
  await boyut(app, 1240, 620);
  const secili = () => p.locator('.gaprow[aria-current]').getAttribute('aria-label');
  assert.match((await secili())!, /^23 Aralık Çarşamba, 3 sa eksik/);
  await p.locator('.gaprow', { hasText: '15 Ara' }).click();
  await p.waitForFunction(() => { const r = document.querySelector('.workday[data-day="2026-12-15"]')!.getBoundingClientRect(); return r.top >= 0 && r.top < innerHeight - 100; });
  await otur(p);
  assert.match((await secili())!, /^15 Aralık Salı, 2 sa eksik/);
  await p.evaluate(() => document.querySelector('.scroll')!.scrollTo(0, 0));
  await p.waitForFunction(() => document.querySelector('.gaprow[aria-current]')!.ariaLabel!.startsWith('23 Aralık'));
  // Özet, uzun ayda da pencerede kalır.
  await dugme(p, 'Ay').click();
  await p.evaluate(() => document.querySelector('.scroll')!.scrollTo(0, 2500));
  await otur(p);
  const yan = (await p.locator('.logside').boundingBox())!;
  assert.ok(yan.y >= 0 && yan.y + yan.height <= 621, `özet ${yan.y} – ${yan.y + yan.height}`);
});

await dene('kısayollar: 4 günlüğü açar, oklar dönemi değiştirir, yazarken hiçbiri çalışmaz', async ({ p }) => {
  for (const [tus, baslik] of [['1', 'Bu hafta'], ['2', 'Projeler'], ['4', 'Çalışma Günlüğü']] as const) {
    await p.keyboard.press(tus);
    await p.getByRole('heading', { name: baslik, level: 1 }).waitFor();
  }
  await p.keyboard.press('3');
  await p.locator('.month').waitFor();
  await p.keyboard.press('4');
  await p.keyboard.press('ArrowLeft');
  assert.equal(await donem(p), '4 – 13 Aralık 2026');
  await p.keyboard.press('ArrowRight');
  assert.equal(await donem(p), '14 – 23 Aralık 2026');
  await p.keyboard.press('ArrowLeft');
  await p.keyboard.press('b');
  assert.equal(await donem(p), '14 – 23 Aralık 2026');

  // Formda yazılan rakam, harf ve oklar metindir.
  const ekle = kart(p, CARSAMBA).locator('.addwork');
  await ekle.focus();
  await p.keyboard.press('Enter');
  assert.equal(await odak(p), 'Süre');
  await p.keyboard.press('Tab');
  await p.keyboard.type('1 2 3 4 b n / kart');
  await p.keyboard.press('ArrowLeft');
  assert.deepEqual([await odak(p), await p.getByLabel('Yapılan iş').inputValue(), await donem(p)], ['Yapılan iş', '1 2 3 4 b n / kart', '14 – 23 Aralık 2026']);
  await p.keyboard.press('Escape');
  await p.locator('.workadd').waitFor({ state: 'detached' });
  assert.equal(await odak(p), 'Çalışma ekle, 23 Aralık', 'vazgeçince odak açan düğmede');
  assert.equal(gunun(await kayitlar(p), CARSAMBA).length, 3);

  // Yalnız klavyeyle: süre, iş, kaydet, kutu.
  await p.keyboard.press('Enter');
  await p.keyboard.type('1.5');
  await p.keyboard.press('Tab');
  await p.keyboard.type('Klavyeyle yazılan iş');
  await p.keyboard.press('Enter');
  const satiri = kart(p, CARSAMBA).locator('.workrow', { hasText: 'Klavyeyle yazılan iş' });
  await satiri.locator('button.spancell').getByText('1 sa 30 dk').waitFor();
  await p.keyboard.press('Escape');
  await satiri.locator('.markbox').focus();
  await p.keyboard.press('Space');
  await p.waitForFunction(() => document.querySelector('[aria-label="GitLab’a girdim, Klavyeyle yazılan iş"]')!.ariaChecked === 'true');
  await satiri.locator('.namebtn').focus();
  await p.keyboard.press('Enter');
  await p.getByRole('form', { name: 'Çalışmayı düzenle, Klavyeyle yazılan iş' }).waitFor();
  await p.keyboard.press('Escape');
  assert.equal(await odak(p), 'Klavyeyle yazılan iş');
});

/** Sayfa sağa taşmıyor, düğmelerin adı var, formun alanları pencerenin içinde. */
async function sigar(p: Page, ne: string, form?: string) {
  await otur(p);
  const sonuc = await p.evaluate((secici) => {
    const s = document.querySelector('.page')!, en = document.documentElement.clientWidth;
    const gorunur = (x: Element) => { const r = x.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
    const disarida = (x: Element) => { const r = x.getBoundingClientRect(); return r.left < -0.5 || r.right > en + 0.5; };
    return {
      tasma: [document.documentElement.scrollWidth - innerWidth, s.scrollWidth - s.clientWidth].map((x) => Math.max(0, x)),
      adsiz: [...document.querySelectorAll('button')].filter((b) => !(b.ariaLabel || b.textContent!.trim())).map((b) => b.className),
      disari: secici ? [...document.querySelectorAll(`${secici} :is(button,input,select,textarea)`)].filter((x) => gorunur(x) && disarida(x)).map((x) => x.ariaLabel || x.textContent!.trim()) : [],
      yok: secici && !document.querySelector(secici) ? [secici] : [],
      kesik: [...document.querySelectorAll('.workrow .spancell, .workadd button, .logform button, .exportfoot button, .statsbar button')].filter((x) => gorunur(x) && x.scrollWidth > x.clientWidth + 1).map((x) => x.textContent!.trim()),
    };
  }, form);
  assert.deepEqual(sonuc, { tasma: [0, 0], adsiz: [], disari: [], yok: [], kesik: [] }, ne);
}
const UZUN = 'Yük altında paket kaybının kök nedenini bulmak için üç ayrı kablo ve iki ayrı sonlandırma direnciyle tekrarlanan ölçümlerin değerlendirilmesi';
const KIRILMAZ = 'aradaboslukolmayanvehicbiryerdenkirilamayancokuzunbirdosyaadi_v2_son_hali_gercekten_son.docx';

await dene('dar pencerede, büyük yazıda ve uzun başlıkta her şeye erişilir', async ({ app, p }) => {
  const gorev = await komut(p, { type: 'task.add', title: UZUN, projectId: null, day: CARSAMBA });
  await komut(p, { type: 'work.log', id: gorev, day: CARSAMBA, minutes: 725 });
  const id = await komut(p, { type: 'work.add', day: CARSAMBA, title: KIRILMAZ, minutes: 120 });
  await komut(p, { type: 'work.mark', id, done: true });
  await komut(p, { type: 'work.edit', id, minutes: 300 });
  const bak = async (ad: string) => {
    await p.keyboard.press('1');
    await dugme(p, `Süre yaz, ${UZUN}`).click();
    await sigar(p, `${ad}, Planım’daki form`, '.logform');
    await p.keyboard.press('Escape');
    await p.keyboard.press('4');
    await sigar(p, `${ad}, günlük`, '.workrow');
    await kart(p, CARSAMBA).locator('.hoursline').click();
    await sigar(p, `${ad}, mesai formu`, '.hoursform');
    await p.keyboard.press('Escape');
    await kart(p, CARSAMBA).locator('.addwork').click();
    await sigar(p, `${ad}, çalışma ekleme`, '.workadd');
    await p.keyboard.press('Escape');
    await kart(p, CARSAMBA).getByRole('button', { name: KIRILMAZ, exact: true }).click();
    await sigar(p, `${ad}, düzenleme`, '.workform');
    await p.keyboard.press('Escape');
    await dugme(p, 'Dışa aktar').click();
    await sigar(p, `${ad}, dışa aktarma`, '.export');
    await p.keyboard.press('Escape');
    await dugme(p, 'İstatistikler').click();
    await sigar(p, `${ad}, istatistikler`, '.statsbar');
    await p.keyboard.press('Escape');
  };
  for (const en of [1551, 1024, 736, 488, 375]) {
    await boyut(app, en, 900);
    await p.waitForFunction((w) => Math.abs(innerWidth - w) < 3, en);
    await bak(`${en} px`);
  }
  await boyut(app, 1240, 925);
  await p.evaluate(() => (window as any).asistan.call('settings', { textSize: 250 }));
  await p.waitForFunction(() => innerWidth < 600);
  await bak('%250 yazı');
});

test('yoğun günlükte ekran akıcı kalır', async () => {
  const u = await ac({ ornek: false, saat: `${CARSAMBA}T18:00:05` }), { p } = u;
  try {
    // Bir yıllık günlük: her gün altı iş, bugün kırk iş.
    await p.evaluate(async (gunler) => {
      const run = (c: object) => (window as any).asistan.call('run', c);
      for (const day of gunler) {
        await run({ type: 'work.day', day, kind: 'work', start: 510, end: 1110, rest: 60 });
        for (let i = 0; i < 6; i++) await run({ type: 'work.add', day, title: `${day} gününün ${i + 1}. işi`, minutes: 45 + i * 15 });
      }
      for (let i = 0; i < 34; i++) await run({ type: 'work.add', day: gunler[0], title: `Yoğun günün ${i + 1}. işi`, minutes: 5 });
    }, Array.from({ length: 200 }, (_, i) => addDays(CARSAMBA, -i)));
    const sure = async (is: () => Promise<unknown>) => { const once = Date.now(); await is(); return Date.now() - once; };
    const acilis = await sure(async () => { await p.keyboard.press('4'); await p.locator('.workday').nth(9).waitFor(); });
    assert.equal(await kart(p, CARSAMBA).locator('.workrow').count(), 40);
    const ay = await sure(async () => { await dugme(p, 'Ay').click(); await p.locator('.workday').nth(22).waitFor(); });
    await dugme(p, 'İstatistikler').click();
    const yil = await sure(async () => { await dugme(p, 'Yıl').click(); await p.locator('.yeargrid').waitFor(); });
    assert.ok(Math.max(acilis, ay, yil) < 1500, `günlük ${acilis}, ay ${ay}, yıl ${yil} ms`);
    if (process.env.OLC) console.log(`günlük ${acilis}, ay ${ay}, yıl ${yil} ms`);
    await sigar(p, 'dolu yıl', '.yeargrid');
    await p.keyboard.press('1');
    await p.locator('.weekwork').waitFor();
    await temiz(u);
  } finally {
    await u.kapat();
  }
});

await dene('günlükteki satırdan görevine geçilir, geri alınan süre günün özetinden de düşer', async ({ p }) => {
  const gorev = await komut(p, { type: 'task.add', title: 'Kart ölçümü', projectId: null, day: CARSAMBA });
  await komut(p, { type: 'work.log', id: gorev, day: CARSAMBA, minutes: 60 });
  await kart(p, CARSAMBA).getByText('2 sa eksik').waitFor();
  await p.locator('.gaprow[aria-current]').getByText('2 sa eksik').waitFor();
  await kart(p, CARSAMBA).locator('.workrow', { hasText: 'Kart ölçümü' }).click({ button: 'right' });
  await p.getByRole('menuitem', { name: 'Göreve odaklan' }).click();
  await p.locator('.closer').getByText('Kart ölçümü').first().waitFor();
  await p.keyboard.press('1');
  // Gün özeti süre formundadır: o güne yazılmış toplamı gösterir.
  const ozet = async (toplam: string) => {
    await dugme(p, 'Süre yaz, Kart ölçümü').click();
    await p.locator('.daylog').getByText(toplam).waitFor();
    await p.keyboard.press('Escape');
    await p.locator('.logform').waitFor({ state: 'detached' });
  };
  await ozet('7 sa / 9 sa');
  await p.keyboard.press('Control+z');
  await p.locator('.toast', { hasText: 'geri alındı' }).waitFor();
  await ozet('6 sa / 9 sa');
});
