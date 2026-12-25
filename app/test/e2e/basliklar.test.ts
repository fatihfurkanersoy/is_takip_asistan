// Proje başlıklarının planda, odakta ve sürüklemede bir bütün olarak durması, gerçek pencerede.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Locator, Page } from 'playwright-core';
import { ac, dugme, grup, satir, satirlar, type Uygulama } from './yardim.ts';

const dene = (ad: string, govde: (u: Uygulama) => Promise<void>) =>
  test(ad, async () => {
    const u = await ac();
    try {
      await govde(u);
      assert.deepEqual(u.hatalar, []);
    } finally {
      await u.kapat();
    }
  });
const RAPOR = 'Dünkü testin raporunu yaz', YUK = 'CAN hattını yükte test et';
const adlar = (l: Locator) => l.locator('.taskcopy > :first-child').evaluateAll((all) => all.map((x) => x.querySelector('span')?.textContent ?? x.textContent));
const baslik = (p: Page, id: 'day' | 'pool') => grup(p, id).locator('.blockhead');
/** Başlığının altında duran satırlar. */
const icinde = (p: Page, id: 'day' | 'pool') => grup(p, id).locator('.inblock .line');

dene('aynı başlığın görevleri planda başlığıyla tek blok olur', async ({ p }) => {
  assert.equal(await p.locator('.blockhead').count(), 0);
  assert.equal(await satir(p, RAPOR).locator('.under').textContent(), 'CAN haberleşmesi', 'tek görev başlığını kendi satırında söyler');
  await dugme(p, `Bugüne al, ${YUK}`).click();
  await baslik(p, 'day').waitFor();
  assert.match((await baslik(p, 'day').innerText()).replace(/\s+/g, ' '), /^CAN haberleşmesi 2 Günü kaldır Motor ECU$/);
  assert.deepEqual(await adlar(icinde(p, 'day')), [YUK, RAPOR], 'son günü olan önce gelir');
  assert.equal(await icinde(p, 'day').locator('.under, .tag').count(), 0, 'blok içinde başlık da proje de tekrar yazılmaz');
  const renk = await baslik(p, 'day').evaluate((x) => getComputedStyle(x).getPropertyValue('--pc'));
  assert.equal(renk.trim(), '#ff7b61', 'başlık projenin renginde');
});

dene('başlığın tamamı tutulup başka güne taşınır', async ({ p }) => {
  await dugme(p, `Bugüne al, ${YUK}`).click();
  await baslik(p, 'day').dragTo(p.locator('.agenda .day').nth(3));
  await p.getByText('2 iş perşembe gününe alındı.').waitFor();
  assert.deepEqual(await adlar(satirlar(p, 'day')), ['Telemetri dalını birleştir', 'Eda ile şemayı incele']);
  assert.deepEqual(await adlar(icinde(p, 'pool')), [YUK, RAPOR]);
  // Aynı iş düğmeyle de yapılır.
  await dugme(p, 'Bugüne al, CAN haberleşmesi başlığının işleri').click();
  await baslik(p, 'day').waitFor();
  assert.equal(await icinde(p, 'day').count(), 2);
});

dene('bloğun satırına bırakılan aynı projenin görevi o başlığa girer', async ({ p }) => {
  await dugme(p, 'Hızlı ekle').click();
  await p.getByLabel('Başlık', { exact: true }).fill('#motor Fan eğrisini ölç');
  await p.keyboard.press('Enter');
  await satir(p, 'Fan eğrisini ölç').waitFor();
  await dugme(p, `Bugüne al, ${YUK}`).click();
  await baslik(p, 'day').waitFor();
  await satir(p, 'Fan eğrisini ölç').dragTo(satir(p, YUK));
  await icinde(p, 'day').nth(2).waitFor();
  assert.deepEqual(await adlar(icinde(p, 'day')), ['Fan eğrisini ölç', YUK, RAPOR]);
  // Başka projenin işi bloğu bölmez, önüne geçer.
  await satir(p, 'Eda ile şemayı incele').dragTo(satir(p, YUK));
  await p.waitForFunction(() => document.querySelector('[data-group=day] .line:not(.meet) .namebtn span')?.textContent === 'Eda ile şemayı incele');
  assert.equal(await icinde(p, 'day').count(), 3);
});

dene('görev menüsünden ve proje ekranında sürüklenerek başlığa taşınır', async ({ p }) => {
  await satir(p, 'Telemetri dalını birleştir').click({ button: 'right' });
  await p.getByRole('menuitem', { name: 'Başlığa taşı…' }).click();
  const adlari = await p.getByRole('menuitem').allTextContents();
  assert.ok(adlari.includes('Yeni başlık…') && adlari.length > 1, adlari.join(', '));
  const secilen = adlari.find((x) => x !== 'Yeni başlık…' && x !== 'Başlıktan çıkar')!;
  await p.getByRole('menuitem', { name: secilen, exact: true }).click();
  await satir(p, 'Telemetri dalını birleştir').locator('.under', { hasText: secilen }).waitFor();

  await dugme(p, 'Projeler').click();
  await p.locator('.tile', { hasText: 'Motor ECU' }).locator('.phead').click();
  const bolum = (ad: string) => p.locator('.sectionbox', { has: p.locator('.subhead', { hasText: ad }) });
  const diger = bolum('Diğer işler');
  if (!(await diger.count())) {
    await dugme(p, 'Görev ekle').click();
    await p.getByLabel('Başlık', { exact: true }).fill('Açıkta duran iş');
    await p.keyboard.press('Enter');
  }
  const is = diger.locator('.task').first(), ad = (await is.locator('.namebtn').innerText()).trim();
  await is.dragTo(bolum('CAN haberleşmesi').locator('.task').first());
  await bolum('CAN haberleşmesi').locator('.task', { hasText: ad }).waitFor();
  assert.equal(await bolum('CAN haberleşmesi').locator('.namebtn').first().innerText().then((x) => x.trim()), ad, 'bırakıldığı satırın önüne girer');
});

dene('odakta, odağa dönüş satırında ve geçiş listesinde başlık projeyle birlikte yazar', async ({ p }) => {
  await dugme(p, `Odaklan, ${RAPOR}`).first().click();
  await p.locator('.closer').waitFor();
  assert.equal(await p.locator('.closer .project-label').textContent().then((x) => x!.trim()), 'Motor ECU');
  assert.equal(await p.locator('.closer .under').textContent(), 'CAN haberleşmesi');
  assert.equal(await p.locator('.switcher .under', { hasText: 'CAN haberleşmesi' }).count(), 1, 'aynı başlığın diğer işi');
  await dugme(p, 'Planım').click();
  assert.equal(await p.locator('.resume .under').textContent(), 'CAN haberleşmesi');
});

dene('görev formunda başlık her zaman seçilir, yeni başlık oracıkta yazılır', async ({ p }) => {
  await dugme(p, 'Hızlı ekle').click();
  assert.equal(await p.getByLabel('Proje başlığı').count(), 0, 'projesi seçilmeyen görevin başlığı olmaz');
  await p.getByLabel('Başlık', { exact: true }).fill('#motor Fan eğrisini ölç');
  assert.ok((await p.getByLabel('Proje başlığı').locator('option').allTextContents()).includes('CAN haberleşmesi'));
  await p.getByLabel('Proje başlığı').selectOption({ label: 'Yeni başlık…' });
  await p.getByLabel('Yeni başlığın adı').fill('Soğutma');
  await p.keyboard.press('Enter');
  await satir(p, 'Fan eğrisini ölç').locator('.under', { hasText: 'Soğutma' }).waitFor();

  await satir(p, 'Fan eğrisini ölç').click({ button: 'right' });
  await p.getByRole('menuitem', { name: 'Başlığa taşı…' }).click();
  await p.getByRole('menuitem', { name: 'Yeni başlık…' }).click();
  await p.getByLabel('Yeni başlığın adı').waitFor();
  await p.keyboard.type('Kablaj');
  await p.keyboard.press('Enter');
  await satir(p, 'Fan eğrisini ölç').locator('.under', { hasText: 'Kablaj' }).waitFor();
});
