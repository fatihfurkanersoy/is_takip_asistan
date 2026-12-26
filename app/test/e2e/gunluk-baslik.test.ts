// Gün başlığı ve sağdaki özet: hazır mola süreleri, günleri kapatıp açma, kayıt farkları, aynı çizgiye oturan yazılar.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Page } from 'playwright-core';
import { FONTS } from '../../src/core/settings.ts';
import { CARSAMBA, satir as kayit } from '../core/calisma-ornek.ts';
import { ac, boyut, cagir, dugme, gunlukAc, kayitlar, komut, otur, temiz, type Uygulama } from './yardim.ts';
import { solukYazilar } from './okunur.ts';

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
const SALI = '2026-12-15', SECENEK = ['0 dk', '30 dk', '1 sa', '1 sa 30 dk', '2 sa'];
const kart = (p: Page, gun: string) => p.locator(`.workday[data-day="${gun}"]`);
const mola = (p: Page, gun: string) => kart(p, gun).locator('.pause select');
const gunDugmesi = (p: Page, gun: string) => kart(p, gun).locator('button.dayname');
/** Başlıkta yazan mola, net, kayıt ve durum. */
const baslik = (p: Page, gun: string) => kart(p, gun).locator('.pause>span, .net, .net+span, .state').allTextContents();
const farklar = (p: Page) => p.locator('.gaplist>*').evaluateAll((all) => all.map((x) => x.ariaLabel ?? x.textContent));
const ozet = async (p: Page, kart: string) => (await p.locator(kart).innerText()).replace(/\s+/g, ' ');
const dakika = async (p: Page, gun: string) => (await kayitlar(p)).workDays[gun]!.rest;

await dene('beş hazır mola yalnız o günün molasını değiştirir, bütün hesaplar hemen yenilenir ve geri alınır', async ({ p }) => {
  const once = await kayitlar(p);
  assert.deepEqual(await mola(p, SALI).locator('option').allTextContents(), SECENEK);
  assert.deepEqual(await baslik(p, SALI), ['Mola 1 sa', 'Net 9 sa', 'Kayıt 7 sa', '2 sa eksik']);
  for (const [secilen, dk, net, fark, toplam] of [
    ['0 dk', 0, '10 sa', '3 sa eksik', '66 sa 30 dk'], ['30 dk', 30, '9 sa 30 dk', '2 sa 30 dk eksik', '66 sa'], ['1 sa', 60, '9 sa', '2 sa eksik', '65 sa 30 dk'],
    ['1 sa 30 dk', 90, '8 sa 30 dk', '1 sa 30 dk eksik', '65 sa'], ['2 sa', 120, '8 sa', '1 sa eksik', '64 sa 30 dk'],
  ] as const) {
    await mola(p, SALI).selectOption({ label: secilen });
    await kart(p, SALI).getByText(`Net ${net}`, { exact: true }).waitFor();
    assert.deepEqual(await baslik(p, SALI), [`Mola ${secilen}`, `Net ${net}`, 'Kayıt 7 sa', fark]);
    assert.equal(await dakika(p, SALI), dk);
    assert.match(await ozet(p, '.keptcard'), new RegExp(`Net mesai ${toplam} Kayıtlı süre 59 sa 30 dk`));
    assert.equal((await farklar(p)).at(-1), `15 Aralık Salı, ${fark}`);
  }
  // Giriş, çıkış, öbür günler, işlerin süreleri ve GitLab işaretleri yerinde durur.
  const simdi = await kayitlar(p), { [SALI]: gun, ...kalan } = simdi.workDays, { [SALI]: eski, ...oncekiler } = once.workDays;
  assert.deepEqual([simdi.workEntries, kalan, gun!.start, gun!.end, gun!.kind], [once.workEntries, oncekiler, eski!.start, eski!.end, 'work']);

  // Seçicinin üstündeyken de geri alınır, yinelenir.
  await mola(p, SALI).focus();
  await p.keyboard.press('Control+z');
  await kart(p, SALI).getByText('Mola 1 sa 30 dk', { exact: true }).waitFor();
  assert.deepEqual([await dakika(p, SALI), await mola(p, SALI).evaluate((x: HTMLSelectElement) => x.selectedIndex)], [90, 3]);
  await p.keyboard.press('Control+y');
  await kart(p, SALI).getByText('Mola 2 sa', { exact: true }).waitFor();
  assert.deepEqual([await dakika(p, SALI), await mola(p, SALI).evaluate((x) => x === document.activeElement)], [120, true]);

  // Mesaiden uzun mola kaydedilmez, nedeni yazar, seçici son geçerli süreye döner.
  await komut(p, { type: 'work.day', day: SALI, kind: 'work', start: 510, end: 600, rest: 30 });
  await kart(p, SALI).getByText('08:30 – 10:00').waitFor();
  await mola(p, SALI).selectOption({ label: '2 sa' });
  await p.locator('.toast').getByText('Mola, giriş ile çıkış arasındaki süreden uzun.').waitFor();
  assert.deepEqual([await dakika(p, SALI), await mola(p, SALI).evaluate((x: HTMLSelectElement) => x.selectedIndex), (await baslik(p, SALI))[0]], [30, 1, 'Mola 30 dk']);
});

await dene('listede olmayan mola olduğu gibi görünür, liste açılıp Esc ile kapanınca da durur', async ({ p }) => {
  for (const [dk, yazi] of [[45, '45 dk'], [75, '1 sa 15 dk']] as const) {
    await komut(p, { type: 'work.day', day: SALI, kind: 'work', rest: dk });
    await kart(p, SALI).getByText(`Mola ${yazi}`, { exact: true }).waitFor();
    const secici = mola(p, SALI), once = (await kayitlar(p)).workDays;
    assert.deepEqual([await secici.evaluate((x: HTMLSelectElement) => x.selectedIndex), await secici.getAttribute('aria-label')], [-1, `Mola, 15 Aralık, şimdi ${yazi}`]);
    await secici.click();
    await p.waitForTimeout(150);
    await p.keyboard.press('Escape');
    await p.waitForTimeout(150);
    assert.deepEqual([(await kayitlar(p)).workDays, (await baslik(p, SALI))[0], await secici.evaluate((x: HTMLSelectElement) => x.selectedIndex)], [once, `Mola ${yazi}`, -1]);
  }
  // Yeni seçim yapılınca listedeki süre yazılır.
  await mola(p, SALI).selectOption({ label: '30 dk' });
  await kart(p, SALI).getByText('Mola 30 dk', { exact: true }).waitFor();
  assert.equal(await dakika(p, SALI), 30);
  // Mesaisi eksik ya da boş, izinli ve tatil gününde hazır seçim yoktur.
  await komut(p, { type: 'work.day', day: '2026-12-21', kind: 'work', start: 510 });
  await kart(p, '2026-12-21').getByText('08:30 – …').waitFor();
  assert.deepEqual(await Promise.all(['2026-12-21', '2026-12-20', '2026-12-17', '2026-12-16'].map((gun) => mola(p, gun).count())), [0, 0, 0, 1]);
});

test('seçilen mola program kapanıp açılınca da durur', async () => {
  const klasor = fs.mkdtempSync(path.join(os.tmpdir(), 'asistan-e2e-'));
  try {
    const u = await gunlukAc({ klasor });
    await u.p.keyboard.press('4');
    await mola(u.p, SALI).selectOption({ label: '1 sa 30 dk' });
    await kart(u.p, SALI).getByText('Net 8 sa 30 dk').waitFor();
    await u.kapat();
    const v = await ac({ klasor, ornek: false, saat: `${CARSAMBA}T18:05:00` });
    await v.p.keyboard.press('4');
    await kart(v.p, SALI).waitFor();
    assert.deepEqual(await baslik(v.p, SALI), ['Mola 1 sa 30 dk', 'Net 8 sa 30 dk', 'Kayıt 7 sa', '1 sa 30 dk eksik']);
    await temiz(v);
    await v.kapat();
  } finally {
    fs.rmSync(klasor, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});

await dene('gün başlığından kapanır, toplamlar değişmez, sağdaki fark ve “Günlükte gör” onu açar', async ({ app, p }) => {
  await boyut(app, 1240, 620);
  const acik = (gun: string) => gunDugmesi(p, gun).getAttribute('aria-expanded');
  assert.deepEqual(await p.locator('button.dayname').evaluateAll((all) => all.map((x) => x.ariaExpanded)), Array(8).fill('true'), 'ilk görünümde günler açıktır, işi olmayan gün kapanmaz');
  const once = [await ozet(p, '.logside'), await baslik(p, SALI), await kayitlar(p)];
  for (const gun of [SALI, '2026-12-22']) await gunDugmesi(p, gun).click();
  assert.deepEqual([await acik(SALI), await kart(p, SALI).locator('.workrow').count(), await kart(p, '2026-12-22').locator('.workrow').count()], ['false', 0, 0]);
  assert.deepEqual([await ozet(p, '.logside'), await baslik(p, SALI), await kayitlar(p)], once, 'toplamlar ve kayıtlar aynı kalır');

  // Mola, saatler ve “+” ayrı düğmelerdir: molayı seçmek günü açmaz, form açmak öbürüne dokunmaz.
  await mola(p, SALI).selectOption({ label: '2 sa' });
  await kart(p, SALI).getByText('1 sa eksik').waitFor();
  assert.deepEqual([await acik(SALI), await kart(p, SALI).getByRole('form').count()], ['false', 0]);
  // Başka ekrana ve istatistiklere gidip dönünce de kapalı kalır.
  await dugme(p, 'İstatistikler').click();
  await dugme(p, 'Kayıtlara dön').click();
  await p.keyboard.press('1');
  await p.keyboard.press('4');
  await kart(p, SALI).waitFor();
  assert.deepEqual([await acik(SALI), await acik('2026-12-22')], ['false', 'false']);

  await p.locator('.gaprow', { hasText: '15 Ara' }).click();
  await p.waitForFunction((gun) => { const x = document.querySelector<HTMLElement>(`.workday[data-day="${gun}"]`)!, r = x.getBoundingClientRect(); return x.dataset.flash && r.top >= 0 && r.top < innerHeight - 100; }, SALI);
  assert.deepEqual([await acik(SALI), await acik('2026-12-22'), await kart(p, SALI).locator('.workrow').count()], ['true', 'false', 2]);
  // Yeni yazılan işe bildiriminden gidince günü açılır.
  const gorev = await komut(p, { type: 'task.add', title: 'Kablo ölçümü', projectId: null, day: CARSAMBA });
  await p.keyboard.press('1');
  await dugme(p, 'Süre yaz, Kablo ölçümü').click();
  const form = p.locator('.logform');
  await form.getByLabel('Çalışma tarihi').selectOption('2026-12-22');
  await form.getByLabel('Harcanan süre').fill('1h');
  await p.keyboard.press('Enter');
  await dugme(p, 'Günlükte gör').click();
  await kart(p, '2026-12-22').locator('.workrow', { hasText: 'Kablo ölçümü' }).waitFor();
  assert.deepEqual([await acik('2026-12-22'), Object.values((await kayitlar(p)).workEntries).some((e) => e.taskId === gorev)], ['true', true]);
});

await dene('kapatılan günde yarım kalan yazı durur, düğmeler birbirini tetiklemez, odak yerinde kalır', async ({ p }) => {
  const GUN = '2026-12-22', k = kart(p, GUN);
  await k.locator('.addwork').click();
  await p.keyboard.type('Yarım kalan iş');
  await gunDugmesi(p, GUN).click();
  assert.deepEqual([await k.getByLabel('Yapılan iş').isVisible(), await k.locator('.halfway').textContent()], [false, 'Açık form var']);
  await k.locator('.addwork').click();
  assert.deepEqual([await gunDugmesi(p, GUN).getAttribute('aria-expanded'), await k.getByLabel('Yapılan iş').inputValue()], ['true', 'Yarım kalan iş']);

  // Yazarken başka günün molası değişir, başka bir kutu işaretlenir: yazılan, imlecin yeri ve odak aynı kalır.
  await k.getByLabel('Yapılan iş').evaluate((x: HTMLInputElement) => { x.focus(); x.setSelectionRange(5, 5); });
  await komut(p, { type: 'work.day', day: SALI, kind: 'work', rest: 30 });
  await komut(p, { type: 'work.mark', id: kayit(await kayitlar(p), CARSAMBA, 'Saha testine hazırlık').id, done: true });
  await kart(p, SALI).getByText('Mola 30 dk').waitFor();
  assert.deepEqual(await k.getByLabel('Yapılan iş').evaluate((x: HTMLInputElement) => [x === document.activeElement, x.value, x.selectionStart]), [true, 'Yarım kalan iş', 5]);
  await p.keyboard.press('Escape');

  // Var olan işi düzenlerken de öyledir. Kapalı günde saatlere basmak günü formuyla açar.
  await k.locator('.namebtn').first().click();
  const duzelt = k.locator('.workform');
  await duzelt.getByLabel('Yapılan iş').fill('Saha testine hazırlık, ikinci gün');
  await gunDugmesi(p, GUN).click();
  await gunDugmesi(p, GUN).click();
  assert.equal(await duzelt.getByLabel('Yapılan iş').inputValue(), 'Saha testine hazırlık, ikinci gün');
  await duzelt.getByRole('button', { name: 'Vazgeç' }).click();
  await gunDugmesi(p, SALI).click();
  await kart(p, SALI).locator('.hoursline').click();
  await kart(p, SALI).getByRole('form', { name: 'Mesai, 15 Aralık' }).waitFor();
  assert.deepEqual([await gunDugmesi(p, SALI).getAttribute('aria-expanded'), await mola(p, SALI).count()], ['true', 0], 'mola açık formdan yazılır, ikisi birbirini ezmez');
  await p.keyboard.press('Escape');
  await p.waitForFunction(() => document.activeElement!.matches('.hoursline'));
});

await dene('kutu işaretlenince sayaç, çubuk ve kalan süre yenilenir, süzgeç açıkken mola değişir', async ({ p }) => {
  const cubuk = () => p.locator('.gitlabcard .meter i').evaluate((x) => Math.round(parseFloat((x as HTMLElement).style.width)));
  assert.deepEqual([await ozet(p, '.gitlabcard'), await cubuk()], ['GitLab 12 / 17 girildi Kalan süre 11 sa 15 dk 1 kayıtta süre yok', 71]);
  await kart(p, CARSAMBA).getByRole('checkbox').first().click();
  await p.locator('.gitlabcard').getByText('13 / 17 girildi').waitFor();
  assert.deepEqual([await ozet(p, '.gitlabcard'), await cubuk()], ['GitLab 13 / 17 girildi Kalan süre 9 sa 15 dk 1 kayıtta süre yok', 76]);

  await dugme(p, /^GitLab’a girilecekler/).click();
  await p.locator('.sieve[aria-pressed=true]').waitFor();
  const once = await ozet(p, '.gitlabcard');
  assert.equal(await kart(p, SALI).locator('.workrow').count(), 1);
  await mola(p, SALI).selectOption({ label: '2 sa' });
  await kart(p, SALI).getByText('1 sa eksik').waitFor();
  assert.deepEqual([await ozet(p, '.gitlabcard'), await kart(p, SALI).locator('.workrow').count(), await p.locator('.sieve').getAttribute('aria-pressed')], [once, 1, 'true']);
  // Süzgeçte görünmeyen güne de sağdan gidilir.
  await komut(p, { type: 'work.day', day: '2026-12-14', kind: 'work', rest: 0 });
  await p.locator('.gaprow', { hasText: '14 Ara' }).click();
  await kart(p, '2026-12-14').waitFor();
  assert.equal(await p.locator('.sieve').getAttribute('aria-pressed'), 'false');
});

test('hiç kayıt yokken özet boş kalmaz, oran geçerlidir', async () => {
  const u = await ac({ ornek: false, saat: `${CARSAMBA}T18:00:05` }), { p } = u;
  try {
    await p.keyboard.press('4');
    await p.locator('.workday').first().waitFor();
    assert.deepEqual([await ozet(p, '.gitlabcard'), await p.locator('.gitlabcard .meter i').evaluate((x) => (x as HTMLElement).style.width)], ['GitLab Kayıt yok Kalan süre Yok', '0%']);
    assert.deepEqual([await ozet(p, '.keptcard'), await ozet(p, '.gapcard')], ['10 günün özeti Net mesai Girilmedi Kayıtlı süre Kayıt yok', 'Kayıt farkları Mesai girilen günlerin farkı burada yazar']);
    await komut(p, { type: 'work.day', day: CARSAMBA, kind: 'work', start: 510, end: 1110, rest: 60 });
    await komut(p, { type: 'work.add', day: CARSAMBA, title: 'Bütün gün ölçüm', minutes: 540 });
    await p.locator('.gapcard').getByText('Kayıtlar net mesaiyle aynı').waitFor();
    for (const [donem, ad] of [['Hafta', 'Hafta özeti'], ['Ay', 'Ay özeti']] as const) {
      await dugme(p, donem).click();
      assert.equal(await ozet(p, '.keptcard'), `${ad} Net mesai 9 sa Kayıtlı süre 9 sa`);
    }
    await temiz(u);
  } finally {
    await u.kapat();
  }
});

await dene('başlığın yazıları aynı çizgidedir, sütunlar kaymaz, hiçbir temada ve yazıda metin kesilmez', async ({ app, p }) => {
  await komut(p, { type: 'work.day', day: '2026-12-22', kind: 'work', rest: 45 });
  const olc = () => p.evaluate(() => {
    /** Yazının oturduğu çizgi: başına konan boyu sıfır bir parçanın altı. */
    const cizgi = (e: Element) => { const s = document.createElement('i'); s.style.cssText = `display:inline-block;width:0;height:0;margin-right:${e.matches('.hoursline') ? -9 : 0}px`; e.prepend(s); const y = s.getBoundingClientRect().bottom; s.remove(); return y; };
    const kapsar = (dis: DOMRect, ic: DOMRect) => ic.left >= dis.left - 0.5 && ic.right <= dis.right + 0.5 && ic.bottom <= dis.bottom + 0.5;
    let fark = 0;
    const tasan: string[] = [];
    for (const bas of document.querySelectorAll('.dayhead')) {
      const dis = bas.getBoundingClientRect(), saat = bas.querySelector('.hoursline:not(.hinting)'), mola = bas.querySelector('.pause>span');
      // Saatler ile mola hep yan yanadır. Net, kayıt ve fark da birliktedir, yalnız telefon eninde uzun süreler ikinci satıra iner.
      if (saat && mola) fark = Math.max(fark, Math.abs(cizgi(saat) - cizgi(mola)));
      const uc = bas.querySelector<HTMLElement>('.dayend')!, son = [...uc.querySelectorAll(':scope>:is(b, span)')].map(cizgi);
      if (son.length && (innerWidth > 640 || uc.offsetHeight < 30)) fark = Math.max(fark, Math.max(...son) - Math.min(...son));
      for (const e of bas.querySelectorAll<HTMLElement>('.dayname, .hoursline, .pause>span, .dayend>*')) if (!kapsar(dis, e.getBoundingClientRect())) tasan.push(e.textContent!);
    }
    for (const e of document.querySelectorAll<HTMLElement>('.logside :is(h2, h3, p, button), .spancell, .namebtn')) if (e.scrollWidth > e.clientWidth + 1) tasan.push(e.textContent!);
    const sutun = ['.markbox', '.spancell', '.namebtn', '.issue', '.tag'].map((s) => new Set([...document.querySelectorAll('.workrow ' + s)].map((e) => Math.round(e.getBoundingClientRect().left))).size);
    const satir = document.querySelector('.workrow')!, [sure, ad] = [satir.querySelector('.spancell')!, satir.querySelector('.namebtn')!].map((e) => e.getBoundingClientRect());
    return { fark: Math.round(fark * 10) / 10, tasan, sutun, sure: Math.round(sure!.width), ara: Math.round(ad!.left - sure!.right), cerceve: getComputedStyle(satir.querySelector('.spancell')!).borderTopColor, yana: document.documentElement.scrollWidth - innerWidth };
  });
  for (const theme of ['light', 'dark'] as const) for (const fontId of FONTS) for (const textSize of [100, 110]) {
    await cagir(p, 'settings', { theme, fontId, textSize });
    for (const [en, boy] of [[1270, 720], [1920, 1040], [900, 760], [420, 860]] as const) {
      await boyut(app, Math.round((en * 100) / textSize), Math.round((boy * 100) / textSize));
      await otur(p);
      const { fark, sure, ...x } = await olc(), ne = `${theme}, ${fontId}, %${textSize}, ${en} × ${boy}`;
      assert.ok(fark <= 1, `${ne}: çizgi farkı ${fark}`);
      assert.ok(sure >= 60 && sure <= 82, `${ne}: süre sütunu ${sure}`);
      assert.deepEqual(x, { tasan: [], sutun: [1, 1, 1, 1, 1], ara: 5, cerceve: 'rgba(0, 0, 0, 0)', yana: 0 }, ne);
    }
    assert.deepEqual(await solukYazilar(p), [], `${theme}, ${fontId}: soluk yazı`);
  }
});
