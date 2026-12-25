// K07: genel vurgu çelik mavisidir, odak ise işin projesinin rengini alır.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Page } from 'playwright-core';
import { ALTI, taslakAc } from './taslak.ts';
import { ac, boyut, dugme, otur, satir, type Acilis, type Uygulama } from './yardim.ts';

async function dene(ad: string, ac_: () => Promise<Uygulama>, is: (u: Uygulama) => Promise<void>) {
  await test(ad, async () => {
    const u = await ac_();
    try {
      await is(u);
      assert.deepEqual(u.hatalar, []);
    } finally {
      await u.kapat();
    }
  });
}
const CELIK = '#7e9fd0', NOTR = '#8a97a6';
const rgb = (hex: string) => `rgb(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(', ')})`;

/** Seçicinin ilk karşılığında görünen değer. Öğe yoksa null. */
const stil = async (p: Page, secici: string, ozellik = 'color', parca?: string) => {
  // Fare az önce tıklanan yerde kalıp yeni ekrandaki düğmenin üstüne denk gelebilir.
  await p.mouse.move(0, 0);
  return p.evaluate(([s, o, x]) => { const e = document.querySelector(s!); return e && getComputedStyle(e, x).getPropertyValue(o!).trim(); }, [secici, ozellik, parca] as const);
};
/** Odak değişse de aynı kalması gerekenler: menü, marka, Hızlı ekle, seçili gün, saat çizgisi ve takvim. */
const sabitler = async (p: Page) => ({
  menu: await stil(p, '.navs [aria-current]', 'background-color', '::after'), marka: await stil(p, '.brand svg'), ekle: await stil(p, '.addnew', 'background-color'),
  gun: await stil(p, '.agenda .day[aria-pressed=true]', 'background-color'), gunYazi: await stil(p, '.agenda .day[aria-pressed=true]'), saat: await stil(p, '.clock'),
  toplantilar: await p.locator('.agenda .event').evaluateAll((l) => l.map((e) => getComputedStyle(e).getPropertyValue('--pc'))),
  kartlar: await p.locator('.cards .recent').evaluateAll((l) => l.map((e) => getComputedStyle(e.querySelector('b')!).color)),
});
/** Açık odak ekranında proje rengini taşıması gereken yerler. */
const odakRenkleri = async (p: Page) => ({
  etiket: await stil(p, '.closer .focus-label'), simge: await stil(p, '.closer .project-label .ic'), bitir: await stil(p, '.closer .solid', 'background-color'),
  cizim: await stil(p, '.closer .drawing', '--wash'), ilerleme: await stil(p, '.closer .sectionline .count'),
});
const hepsi = (renk: string) => ({ etiket: rgb(renk), simge: rgb(renk), bitir: rgb(renk), cizim: renk, ilerleme: rgb(renk) });
const odaklan = (p: Page, is: string) => dugme(p, `Odaklan, ${is}`).first().click();
const haftaya = (p: Page) => dugme(p, 'Hafta planı').first().click();

await dene('odaksız açılış çelik mavisi, hiçbir iş seçili gelmez', taslakAc, async ({ p }) => {
  assert.equal(await p.locator('.resume, .closer, .otherjobs, [aria-pressed=true].pin').count(), 0);
  assert.equal(await stil(p, '.iz', '--steel'), CELIK);
  assert.equal(await stil(p, '.ribbon .drawing', '--wash'), CELIK);
  // Çelik mavisi: menü çizgisi ve Hızlı ekle, kaynaktaki paint() ile aynı açık tonlar.
  const { menu, ekle, saat } = await sabitler(p);
  const beklenen = await p.evaluate((c) => {
    const e = document.createElement('i');
    document.body.append(e);
    const oku = (deger: string) => { e.style.color = deger; return getComputedStyle(e).color; };
    const r = [oku(`color-mix(in srgb,${c} 68%,#e3edff)`), oku(`color-mix(in srgb,${c} 48%,#f3f7ff)`)];
    e.remove();
    return r;
  }, CELIK);
  assert.deepEqual([menu, saat, ekle], [beklenen[0], beklenen[0], beklenen[1]]);
});

await dene('projenin içi kendi renginde, üst çubuk ve Planım vurgu renginde kalır', taslakAc, async ({ p }) => {
  const once = await sabitler(p);
  await dugme(p, 'Projeler').click();
  const menu = await stil(p, '.navs [aria-current]', 'background-color', '::after');
  for (const i of [0, 3]) {
    const kart = p.locator('.tile').nth(i), renk = await kart.evaluate((x) => getComputedStyle(x).getPropertyValue('--pc').trim());
    await kart.locator('.phead').click();
    await p.locator('.hero').waitFor();
    assert.deepEqual([await stil(p, '.hero .drawing', '--wash'), await stil(p, '.hero .eyebrow'), await stil(p, '.toolrow .link')], [renk, rgb(renk), rgb(renk)]);
    assert.equal(await stil(p, '.navs [aria-current]', 'background-color', '::after'), menu, 'menü çizgisi değişmez');
    await dugme(p, 'Tüm projeler').click();
  }
  await dugme(p, 'Planım').click();
  assert.equal(await stil(p, '.ribbon .drawing', '--wash'), CELIK);
  assert.deepEqual(await sabitler(p), once);
});

await dene('altı projede odak, kart ve satır aynı renktedir, menü ve takvim değişmez', taslakAc, async ({ p }) => {
  const once = await sabitler(p);
  assert.equal(new Set(once.kartlar).size, 6);
  for (const [proje, is, renk] of ALTI) {
    const etiket = satir(p, is).locator('.tag');
    assert.equal((await etiket.textContent())!.trim(), proje);
    assert.equal(await etiket.locator('.ic').count(), 1, 'etikette proje simgesi');
    assert.equal(await etiket.evaluate((e) => getComputedStyle(e).color), rgb(renk), `${proje} etiketi`);
    assert.equal(await p.locator('.cards .recent', { hasText: proje }).locator('b').evaluate((e) => getComputedStyle(e).color), rgb(renk), `${proje} kartı`);

    await odaklan(p, is);
    await p.locator('.closer h1', { hasText: is }).waitFor();
    assert.deepEqual(await odakRenkleri(p), hepsi(renk), `${proje} odağı`);
    assert.equal((await p.locator('.closer .focus-label').textContent())!.trim(), 'ODAKTA');
    assert.equal((await p.locator('.closer .project-label').textContent())!.trim(), proje);
    assert.deepEqual(await sabitler(p), once, `${proje} odaktayken gövde değişti`);

    await haftaya(p);
    await p.locator('.resume', { hasText: is }).waitFor();
    assert.deepEqual([await stil(p, '.resume'), await stil(p, '.resume .res-project'), await stil(p, '.weekwork .pin[aria-pressed=true]')], [rgb(renk), rgb(renk), rgb(renk)]);
    assert.equal(await p.locator('.weekwork .pin[aria-pressed=true]').count(), 1);
    assert.equal((await p.locator('.res-project').textContent())!.trim(), proje);
    assert.equal(await stil(p, '.ribbon .drawing', '--wash'), CELIK, 'hafta başlığı çelik mavisi kalır');
    assert.deepEqual(await sabitler(p), once);
  }
});

await dene('odak iş değiştirince yeni projenin rengine geçer, bırakınca ve bitirince kalkar', taslakAc, async ({ p }) => {
  await odaklan(p, 'Dünkü testin raporunu yaz');
  for (const [proje, is, renk] of ALTI.slice(0, 3)) {
    if (proje !== 'Motor ECU') {
      const satir = p.locator('.otherjobs .other', { hasText: is });
      assert.equal((await satir.locator('.project-chip').textContent())!.trim(), proje);
      assert.equal(await satir.locator('.project-chip').evaluate((e) => getComputedStyle(e).color), rgb(renk));
      await satir.click();
    }
    await p.locator('.closer h1', { hasText: is }).waitFor();
    assert.deepEqual(await odakRenkleri(p), hepsi(renk), proje);
  }
  await haftaya(p);
  assert.equal(await stil(p, '.resume'), rgb('#ffd052'));
  await dugme(p, 'Odağa dön, 40 A koruma testini yap').click();
  await dugme(p, 'Odağı bırak').click();
  await satir(p, '40 A koruma testini yap').waitFor();
  assert.equal(await p.locator('.resume, .pin[aria-pressed=true]').count(), 0);

  await odaklan(p, 'Şarj eğrisini doğrula');
  await dugme(p, 'İşi bitir').click();
  await dugme(p, 'Sadece bitir').click();
  await p.locator('.completed').waitFor();
  assert.equal(await p.locator('.resume, .closer, .pin[aria-pressed=true]').count(), 0);
});

await dene('projesiz iş nötr renkte ve Projesiz etiketiyle odaklanır', taslakAc, async ({ p }) => {
  await dugme(p, 'Bugün için görev ekle').click();
  await p.getByLabel('Başlık', { exact: true }).fill('Dişçiyi ara');
  await p.getByRole('combobox', { name: 'Proje', exact: true }).selectOption({ label: 'Projesiz' });
  await p.keyboard.press('Enter');
  await satir(p, 'Dişçiyi ara').waitFor();
  assert.equal(await satir(p, 'Dişçiyi ara').locator('.tag').evaluate((e) => getComputedStyle(e).color), rgb(NOTR));
  await odaklan(p, 'Dişçiyi ara');
  await p.locator('.closer h1', { hasText: 'Dişçiyi ara' }).waitFor();
  assert.deepEqual([await stil(p, '.closer .focus-label'), await stil(p, '.closer .solid', 'background-color')], [rgb(NOTR), rgb(NOTR)]);
  assert.equal((await p.locator('.closer .project-label').textContent())!.trim(), 'Projesiz');
  await haftaya(p);
  assert.deepEqual([await stil(p, '.resume'), (await p.locator('.res-project').textContent())!.trim()], [rgb(NOTR), 'Projesiz']);
});

await dene('proje rengi değişince kart, satır, toplantı ve odak birlikte değişir', taslakAc, async ({ p }) => {
  await odaklan(p, 'Dünkü testin raporunu yaz');
  await p.locator('.cards .recent', { hasText: 'Motor ECU' }).click({ button: 'right' });
  await p.getByRole('menuitem', { name: 'Projeyi düzenle' }).click();
  assert.equal(await p.getByRole('radio', { name: 'Renk 1', exact: true }).getAttribute('aria-checked'), 'true');
  await p.getByRole('radio', { name: 'Renk 7' }).click();
  await dugme(p, 'Kaydet').click();
  const yeni = rgb('#4f8dff');
  await p.waitForFunction((c) => getComputedStyle(document.querySelector('.closer .solid')!).backgroundColor === c, yeni);
  assert.deepEqual(await odakRenkleri(p), hepsi('#4f8dff'));
  assert.equal(await p.locator('.cards .recent', { hasText: 'Motor ECU' }).locator('b').evaluate((e) => getComputedStyle(e).color), yeni);
  assert.equal(await p.locator('.agenda .event', { hasText: 'CAN test sonuçları' }).evaluate((e) => getComputedStyle(e).getPropertyValue('--pc')), '#4f8dff');
  await haftaya(p);
  assert.equal(await satir(p, 'Dünkü testin raporunu yaz').locator('.tag').evaluate((e) => getComputedStyle(e).color), yeni);
  assert.equal(await stil(p, '.resume'), yeni);
});

await dene('işlemci çizimi kapalıyken de odak projesinin rengindedir', taslakAc, async ({ p }) => {
  await dugme(p, 'Ayarlar').click();
  await p.getByRole('switch', { name: 'İşlemci çizimi' }).click();
  await dugme(p, 'Planım').click();
  await odaklan(p, '40 A koruma testini yap');
  await p.locator('.closer').waitFor();
  assert.equal(await p.locator('.drawing').count(), 0);
  assert.equal(await stil(p, '.zoomhead', '--wash'), '#ffd052');
  assert.equal(await stil(p, '.closer .solid', 'background-color'), rgb('#ffd052'));
});

await dene('uzun iş ve proje adı hiçbir genişlikte taşmaz, düğmeler görünür kalır', taslakAc, async ({ app, p }) => {
  const UZUN = 'Yeni kartın besleme hattındaki dalgalanmayı üç ayrı yük altında ölçüp sonuçları ekiple paylaşmak için hazırlık yap';
  await p.locator('.cards .recent', { hasText: 'Batarya' }).click({ button: 'right' });
  await p.getByRole('menuitem', { name: 'Projeyi düzenle' }).click();
  await p.getByLabel('Proje adı').fill('Batarya Yönetim Sistemi ve Dengeleme Kartı');
  await dugme(p, 'Kaydet').click();
  await dugme(p, 'Bugün için görev ekle').click();
  await p.getByLabel('Başlık', { exact: true }).fill(UZUN);
  await p.getByRole('combobox', { name: 'Proje', exact: true }).selectOption({ label: 'Batarya Yönetim Sistemi ve Dengeleme Kartı' });
  await p.keyboard.press('Enter');
  await satir(p, UZUN).waitFor();
  /** Kutusunun dışına taşan ya da pencerede kesilen öğeler. */
  const tasanlar = () => p.evaluate(() => {
    const sinir = document.querySelector('.scroll')!.getBoundingClientRect();
    return [...document.querySelectorAll<HTMLElement>('.page *')].filter((e) => {
      const r = e.getBoundingClientRect();
      if (!r.width || e.closest('.drawing,svg')) return false;
      return r.right > sinir.right + 0.5 || r.left < sinir.left - 0.5 || (e.matches('.tag,.namebtn,.project-chip,.res-copy,.solid,.ghost,h1,.movejob,.project-label') && e.scrollWidth > e.clientWidth + 1);
    }).map((e) => `${e.className || e.tagName}: ${e.textContent!.trim().slice(0, 40)}`);
  });
  for (const en of [1240, 1024, 900, 780, 660, 560, 475, 375, 330]) {
    await boyut(app, en, 900);
    await p.waitForFunction((w) => Math.abs(innerWidth - w) < 3, en);
    assert.deepEqual(await tasanlar(), [], `hafta, ${en} px`);
    await odaklan(p, UZUN);
    await p.locator('.closer').waitFor();
    assert.deepEqual(await tasanlar(), [], `odak, ${en} px`);
    await haftaya(p);
    await p.locator('.resume').waitFor();
    assert.deepEqual(await tasanlar(), [], `odak kartı, ${en} px`);
    await dugme(p, `Odağa dön, ${UZUN}`).first().click();
    await dugme(p, 'Odağı bırak').click();
    await satir(p, UZUN).waitFor();
  }
});

await dene('kalabalık gün ve uzun liste hiçbir genişlikte panelden taşmaz, kutular şişmez', taslakAc, async ({ app, p }) => {
  const komut = (c: object) => p.evaluate((x) => (window as any).asistan.call('run', x), c);
  const olc = () => p.evaluate(() => {
    const kutu = (s: string) => [...document.querySelectorAll(s)].at(-1)!.getBoundingClientRect();
    return {
      panel: kutu('.agenda').bottom, son: kutu('.laterday').bottom, slot: kutu('.slot').height, gorevler: kutu('.weekwork').bottom, sonIs: kutu('.weekwork .line').bottom,
      raf: kutu('.shelf').top, sol: kutu('.cards').bottom, sag: kutu('.sidein').bottom, kayar: !!document.querySelector('.weekwork .capped'),
    };
  });
  for (let i = 0; i < 12; i++) await komut({ type: 'task.add', title: `Ek iş ${i + 1}`, projectId: null, week: '2026-12-21', day: null });
  await satir(p, 'Ek iş 12').waitFor();
  assert.ok((await olc()).slot <= 90, 'liste uzayınca toplantı kutusu şişmez');
  for (let i = 0; i < 6; i++) await komut({ type: 'meeting.add', title: `Görüşme ${i + 1}`, projectId: null, day: '2026-12-21', start: 1020 + i * 30, duration: 30 });
  await p.locator('.slot').nth(8).waitFor();
  for (const en of [1240, 1024, 820, 600]) {
    await boyut(app, en, 900);
    await p.waitForFunction((w) => Math.abs(innerWidth - w) < 3, en);
    await otur(p);
    const x = await olc();
    // İki sütunda listeler kendi içinde kayar ve sütunlar altta aynı hizada biter, tek sütunda sayfa uzar.
    assert.ok(x.gorevler <= x.raf && x.kayar === en > 710, `${en} px: ${JSON.stringify(x)}`);
    if (x.kayar) assert.ok(Math.abs(x.sol - x.sag) < 2 && x.panel < x.sag, `${en} px: ${JSON.stringify(x)}`);
    if (!x.kayar) assert.ok(x.son <= x.panel && x.sonIs <= x.gorevler, `${en} px: ${JSON.stringify(x)}`);
  }
});

const ORNEK: Acilis = {};
await dene('yeni projede kullanılmayan renk ve simge seçili gelir', () => ac(ORNEK), async ({ p }) => {
  await dugme(p, 'Projeler').click();
  await dugme(p, 'Proje ekle').click();
  assert.equal(await p.locator('.swatch').count(), 8);
  assert.equal(await stil(p, '.swatch[aria-checked=true]', '--pc'), '#fc75d5');
  assert.equal(await p.locator('.pick[aria-checked=true]').getAttribute('aria-label'), 'Türbin');
  await p.getByRole('radio', { name: 'İşlemci ailesi' }).click();
  await p.getByLabel('Proje adı').fill('Yeni işlemci');
  await p.keyboard.press('Enter');
  await p.locator('.hero h1', { hasText: 'Yeni işlemci' }).waitFor();
});
