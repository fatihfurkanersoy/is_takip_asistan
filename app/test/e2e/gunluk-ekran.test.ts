// Çalışma Günlüğü ekranında kayıt: plansız iş, süre, mesai, GitLab kutusu, düzenleme ve silme.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Locator, Page } from 'playwright-core';
import { addDays } from '../../src/core/dates.ts';
import { bag, CARSAMBA, projesi, satir as kayit } from '../core/calisma-ornek.ts';
import { ac, boyut, dugme, gunlukAc, gunun, kayitlar, komut, temiz, type Uygulama } from './yardim.ts';

const SAAT = `${CARSAMBA}T18:00:05`;
/** `bos` hiç kaydı olmayan bir günlükle açar. */
const dene = (ad: string, govde: (u: Uygulama) => Promise<void>, { bos = false } = {}) =>
  test(ad, async () => {
    const u = await (bos ? ac({ ornek: false, saat: SAAT }) : gunlukAc());
    try {
      await u.p.keyboard.press('4');
      await u.p.locator('.workday').first().waitFor();
      await govde(u);
      await temiz(u);
    } finally {
      await u.kapat();
    }
  });
const kart = (p: Page, gun: string) => p.locator(`.workday[data-day="${gun}"]`);
const is = (p: Page, gun: string, ad: string) => kart(p, gun).locator('.workrow', { hasText: ad });
const kutu = (p: Page, gun: string, ad: string) => kart(p, gun).getByRole('checkbox', { name: `GitLab’a girdim, ${ad}`, exact: true });
/** Klavye odağı adı verilen düğmeye gelene kadar bekler. */
const odaktaki = (p: Page, ad: string) => p.waitForFunction((x) => document.activeElement!.ariaLabel === x, ad, { timeout: 2000 });
/** Sağdaki “Kayıt farkları”: grupların adı ve günlerin okunuşu, ekrandaki sırasıyla. */
const farklar = (p: Page) => p.locator('.gaplist>*').evaluateAll((all) => all.map((x) => x.ariaLabel ?? x.textContent));
/** Süreyi satırda değiştirir. */
async function sureYaz(p: Page, gun: string, ad: string, sure: string) {
  await is(p, gun, ad).locator('.spancell').click();
  await is(p, gun, ad).locator('input.spancell').fill(sure);
  await p.keyboard.press('Enter');
  await is(p, gun, ad).locator('button.spancell').waitFor();
}

await dene('on günlük örnek ekranda doğru toplamlarla görünür', async ({ p }) => {
  const durum = await p.locator('.workday').evaluateAll((all) => all.map((x) => `${(x as HTMLElement).dataset.day} ${x.querySelector('.state')!.textContent}`));
  assert.deepEqual(durum, [
    '2026-12-23 3 sa eksik', '2026-12-22 1 sa eksik', '2026-12-21 Mesai girilmedi', '2026-12-20 Tatil', '2026-12-19 Tamam', '2026-12-18 Tamam', '2026-12-17 İzinli', '2026-12-16 Tamam',
    '2026-12-15 2 sa eksik', '2026-12-14 Tamam',
  ]);
  // Sağdaki liste yalnız kaydı net mesaiyi tutmayan günlerdir. Fazla kalan gün yoksa grubu da yoktur, süresiz kayıt yanında yazar.
  assert.deepEqual(await farklar(p), ['Eksik kayıt', '23 Aralık Çarşamba, 3 sa eksik', '22 Aralık Salı, 1 sa eksik, 1 süresiz', '15 Aralık Salı, 2 sa eksik']);
  // GitLab örneği: 21 Aralık 7 sa 10 dk, 2 numaralı iş iki güne ayrılmış.
  await kart(p, '2026-12-21').getByText('7 sa 10 dk').waitFor();
  assert.deepEqual([await is(p, '2026-12-21', 'Planlayıcı çekirdeğini yazma').locator('button.spancell').textContent(), await is(p, '2026-12-15', 'Planlayıcı çekirdeğini yazma').locator('button.spancell').textContent()], ['1 sa 25 dk', '3 sa 15 dk']);
  // Başlığın sırası: gün, saatler ve mola, sağda net, kayıt ve durum.
  const baslik = (gun: string) => kart(p, gun).locator('.dayname, .hoursline, .pause>span, .dayend>:is(b, span)').allTextContents().then((x) => x.map((y) => y.trim()));
  assert.deepEqual(await baslik('2026-12-18'), ['18 Ara · Cuma', '08:30 – 22:00', 'Mola 2 sa', 'Net 11 sa 30 dk', 'Kayıt 11 sa 30 dk', 'Tamam']);
  assert.deepEqual(await baslik('2026-12-22'), ['22 Ara · Salı', '08:30 – 18:30', 'Mola 1 sa', 'Net 9 sa', 'Kayıt 8 sa', '1 süresiz', '1 sa eksik']);
  assert.deepEqual(await baslik('2026-12-21'), ['21 Ara · Pazartesi', '06.00 – 17.00Mesai gir', 'Kayıt 7 sa 10 dk', 'Mesai girilmedi']);
  assert.deepEqual(await baslik('2026-12-20'), ['20 Ara · Pazar', 'Tatil']);
  assert.match((await p.locator('.gitlabcard').textContent())!, /12 \/ 17 girildi.*Kalan süre ?11 sa 15 dk.*1 kayıtta süre yok/s);
  // Mesaisi yazılmamış günün işleri net mesaiyle karşılaştırılmaz, ayrıca söylenir.
  assert.match((await p.locator('.keptcard').textContent())!, /10 günün özeti.*Net mesai ?65 sa 30 dk.*Kayıtlı süre ?59 sa 30 dk.*1 gün mesai girilmedi, 7 sa 10 dk toplamın dışında/s);
  assert.equal(await p.locator('.sieve .count').textContent(), '5');
});

test('geçmiş günler doldurulur, plansız iş yalnız adıyla kaydedilir, yeniden açılınca korunur', async () => {
  const klasor = fs.mkdtempSync(path.join(os.tmpdir(), 'asistan-e2e-')), ayar = { ornek: false, saat: SAAT, klasor };
  let u = await ac(ayar);
  try {
    let { p } = u;
    await p.keyboard.press('4');
    for (let i = 1; i < 10; i++) {
      const gun = addDays(CARSAMBA, -i);
      await kart(p, gun).locator('.addwork').click();
      await p.keyboard.press('Tab');
      await p.keyboard.type(`${i}. günün işi`);
      await p.keyboard.press('Enter');
      await is(p, gun, `${i}. günün işi`).waitFor();
      await p.keyboard.press('Escape');
    }
    await kart(p, CARSAMBA).locator('.addwork').click();
    await p.keyboard.type('Plansız 1 numaralı arıza');
    await p.keyboard.press('Enter');
    await is(p, CARSAMBA, 'Plansız 1 numaralı arıza').locator('.unset').getByText('Süre gir').waitFor();
    // Form açık kalır, aynı güne arka arkaya yazılır. Çift tıklama aynı işi iki kez yazmaz.
    assert.equal(await p.evaluate(() => (document.activeElement as HTMLElement).ariaLabel), 'Süre');
    await p.keyboard.type('Çift tıklanan iş');
    await dugme(p, 'Ekle').dblclick();
    await is(p, CARSAMBA, 'Çift tıklanan iş').waitFor();
    assert.equal(gunun(await kayitlar(p), CARSAMBA).length, 2);
    await p.keyboard.press('Escape');
    await komut(p, { type: 'work.remove', id: gunun(await kayitlar(p), CARSAMBA)[1]!.id });

    await komut(p, { type: 'work.day', day: CARSAMBA, kind: 'work', start: 510, end: 1110, rest: 60 });
    await kart(p, CARSAMBA).getByText('9 sa eksik').waitFor();
    await sureYaz(p, CARSAMBA, 'Plansız 1 numaralı arıza', '1');
    await kart(p, CARSAMBA).getByText('8 sa eksik').waitFor();
    // Hücrede rakam yazmak düzenlemeyi başlatır, ekran değiştirmez.
    await is(p, CARSAMBA, 'Plansız 1 numaralı arıza').locator('button.spancell').focus();
    await p.keyboard.type('5');
    await p.keyboard.press('Enter');
    await kart(p, CARSAMBA).getByText('4 sa eksik').waitFor();

    const s = await kayitlar(p);
    assert.deepEqual([Object.keys(s.workEntries).length, Object.keys(s.tasks).length, Object.keys(s.suggestions).length], [10, 0, 0], 'görev ya da GitLab işi oluşmaz');
    assert.deepEqual(gunun(s, CARSAMBA).map((e) => [e.title, e.minutes, e.projectId, e.taskId, e.link]), [['Plansız 1 numaralı arıza', 300, null, null, null]]);
    await temiz(u);
    await u.kapat();

    u = await ac(ayar);
    ({ p } = u);
    await p.keyboard.press('4');
    await kart(p, CARSAMBA).getByText('4 sa eksik').waitFor();
    assert.deepEqual((await kayitlar(p)).workEntries, s.workEntries);
    assert.equal(await p.locator('.workrow').count(), 10);
  } finally {
    await u.kapat();
    fs.rmSync(klasor, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});

await dene('kutu en soldadır, sonra süre ve iş gelir, yeni iş de soldan başlayarak yazılır', async ({ app, p }) => {
  const GUN = '2026-12-22', satiri = is(p, GUN, 'Telemetri gecikme analizi'), form = kart(p, GUN).locator('.addrow');
  const sol = (x: Locator) => x.evaluate((e) => Math.round(e.getBoundingClientRect().left));
  await kart(p, GUN).locator('.addwork').click();
  for (const [en, boy] of [[1240, 925], [1024, 784], [375, 812]] as const) {
    await boyut(app, en, boy);
    const satirda = [await sol(satiri.locator('.markbox i')), await sol(satiri.locator('.spancell')), await sol(satiri.locator('.workcopy')), await sol(satiri.locator('.issue')), await sol(satiri.locator('.tag'))];
    const formda = [await sol(form.getByLabel('Süre', { exact: true })), await sol(form.getByLabel('Yapılan iş'))], proje = await sol(form.getByLabel('Proje'));
    assert.deepEqual(satirda, satirda.toSorted((x, y) => x - y), `${en}: ${satirda}`);
    assert.ok(satirda[0]! - (await sol(satiri)) <= 12, `${en}: kutu satırın en solundadır`);
    assert.deepEqual(formda, satirda.slice(1, 3), `${en}: süre ve ad sütunların altındadır`);
    // Dar pencerede proje seçicisi alt satıra geçer.
    if (en < 640) assert.equal(proje, formda[0]);
    else assert.ok(proje > formda[1]!);
    assert.ok(await kart(p, GUN).evaluate((x) => x.scrollWidth <= x.clientWidth), `${en}: yana taşmaz`);
  }
  await boyut(app, 1240, 925);

  // Klavye de aynı sırayla ilerler: satırda ve düzenleme formunda kutu, süre, ad.
  const sirayla = async (baslangic: Locator, adet: number) => {
    await baslangic.focus();
    const gezilen: string[] = [];
    for (let i = 0; i < adet; i++) {
      gezilen.push(await p.evaluate(() => { const e = document.activeElement as HTMLInputElement; return e.ariaLabel ?? e.labels?.[0]?.firstChild?.textContent ?? e.textContent!.trim(); }));
      await p.keyboard.press('Tab');
    }
    return gezilen;
  };
  assert.deepEqual(await sirayla(satiri.locator('.markbox'), 3), ['GitLab’a girdim, Telemetri gecikme analizi', 'Süre, Telemetri gecikme analizi, 5 sa', 'Telemetri gecikme analizi']);
  await satiri.locator('.namebtn').click();
  const duzelt = p.getByRole('form', { name: 'Çalışmayı düzenle, Telemetri gecikme analizi' });
  assert.deepEqual(await sirayla(duzelt.locator('.markbox'), 3), ['GitLab’a girdim, Telemetri gecikme analizi', 'Süre', 'Yapılan iş']);
  await p.keyboard.press('Escape');
  await duzelt.waitFor({ state: 'detached' });

  // Süre, Tab, ad. Harfle başlayan yazı süre olamaz, doğrudan ada gider.
  await form.getByLabel('Süre', { exact: true }).focus();
  await p.keyboard.type('2');
  await p.keyboard.press('Tab');
  await p.keyboard.type('Süresiyle yazılan iş');
  await p.keyboard.press('Enter');
  await is(p, GUN, 'Süresiyle yazılan iş').locator('button.spancell').getByText('2 sa').waitFor();
  await odaktaki(p, 'Süre');
  await p.keyboard.type('Şimdi yalnız adı');
  assert.deepEqual([await form.getByLabel('Süre', { exact: true }).inputValue(), await form.getByLabel('Yapılan iş').inputValue()], ['', 'Şimdi yalnız adı']);
  await p.keyboard.press('Enter');
  await is(p, GUN, 'Şimdi yalnız adı').locator('.unset').waitFor();
  // Ad yazılıysa süre kutusu ona dokunmaz.
  await odaktaki(p, 'Süre');
  await form.getByLabel('Yapılan iş').fill('Adı hazır');
  await form.getByLabel('Süre', { exact: true }).focus();
  await p.keyboard.type('yarım');
  assert.deepEqual([await form.getByLabel('Süre', { exact: true }).inputValue(), await form.getByLabel('Yapılan iş').inputValue()], ['yarım', 'Adı hazır']);
  assert.deepEqual(gunun(await kayitlar(p), GUN).slice(-2).map((e) => [e.title, e.minutes]), [['Süresiyle yazılan iş', 120], ['Şimdi yalnız adı', null]]);
});

await dene('soluk saatler kayıt değildir, mesai tahmin edilmez', async ({ p }) => {
  const GUN = '2026-12-15', form = p.getByRole('form', { name: 'Mesai, 15 Aralık' });
  const alan = (ad: string) => form.getByLabel(ad, { exact: true });
  // Boş günün dar başlığında da örnek saatler durur. İzinli ve tatil gününde durmaz, hiçbirinde hesaba girmez.
  const ipucu = (gun: string) => kart(p, gun).getByText('06.00 – 17.00', { exact: true });
  await komut(p, { type: 'work.day', day: '2026-12-18', kind: 'leave' });
  await komut(p, { type: 'work.day', day: '2026-12-17', kind: 'holiday' });
  await komut(p, { type: 'work.add', day: '2026-12-16', title: 'Saatsiz günün işi', minutes: 60 });
  await is(p, '2026-12-16', 'Saatsiz günün işi').waitFor();
  assert.deepEqual(await Promise.all([GUN, '2026-12-18', '2026-12-17', '2026-12-16'].map((gun) => ipucu(gun).count())), [1, 0, 0, 1]);
  assert.deepEqual(await kart(p, GUN).locator('.state').count(), 0, 'eksik süre çıkmaz');
  assert.equal(await kart(p, '2026-12-16').locator('.state').textContent(), 'Mesai girilmedi');
  await dugme(p, 'Dışa aktar').click();
  assert.doesNotMatch((await p.locator('.mdview').textContent())!, /06[.:]00|17[.:]00|15\.12/);
  await dugme(p, 'Dışa aktar').click();
  for (const day of ['2026-12-18', '2026-12-17']) await komut(p, { type: 'work.day', day, kind: null });
  await kart(p, GUN).getByRole('button', { name: 'Mesai gir', exact: true }).click();
  assert.deepEqual([await alan('Giriş').inputValue(), await alan('Giriş').getAttribute('placeholder'), await alan('Çıkış').inputValue(), await alan('Çıkış').getAttribute('placeholder')], ['', '06:00', '', '17:00']);
  assert.equal(await alan('Mola').inputValue(), '1h', 'yeni mesaide mola 1 saat yazılı gelir');
  await form.getByRole('button', { name: 'Giriş 08:30' }).click();
  await form.getByRole('button', { name: 'Çıkış 18:30' }).click();
  await form.getByText('Net 9 sa').waitFor();
  assert.deepEqual((await kayitlar(p)).workDays, {}, 'hızlı seçim yalnız alanı doldurur');

  // Tutarsız saatler nedeniyle birlikte söylenir ve kaydedilmez.
  for (const [cikis, mola, sorun] of [['06:00', '1', 'Çıkış girişten önce görünüyor'], ['08:30', '1', 'Giriş ile çıkış aynı saat olamaz.'], ['10:00', '2', 'Mola, giriş ile çıkış arasındaki süreden uzun.'], ['25:00', '1', 'Saati 08:30 gibi yaz.']] as const) {
    await alan('Çıkış').fill(cikis);
    await alan('Mola').fill(mola);
    await form.getByRole('button', { name: 'Kaydet', exact: true }).click();
    await form.getByText(sorun).waitFor();
  }
  assert.deepEqual((await kayitlar(p)).workDays, {});
  await alan('Çıkış').fill('2200');
  await alan('Mola').fill('2');
  await p.keyboard.press('Enter');
  await kart(p, GUN).getByText('Net 11 sa 30 dk').waitFor();
  assert.match((await kart(p, GUN).locator('.dayhead').textContent())!, /11 sa 30 dk eksik/);
}, { bos: true });

await dene('mola tek alana GitLab’daki gibi yazılır, sıfır olabilir, kayıtlı dakika yeniden kaydedilince değişmez', async ({ p }) => {
  const GUN = '2026-12-22', form = p.getByRole('form', { name: 'Mesai, 22 Aralık' }), once = await kayitlar(p);
  const mola = form.getByLabel('Mola', { exact: true });
  const ac = async () => {
    await kart(p, GUN).getByRole('button', { name: /^Mesaiyi değiştir/ }).click();
    return mola.inputValue();
  };
  const kaydet = async () => {
    await form.getByRole('button', { name: 'Kaydet', exact: true }).click();
    await form.waitFor({ state: 'detached' });
    return (await kayitlar(p)).workDays[GUN]!.rest;
  };
  // Eski kayıttaki 60 dakika 1 saat olarak açılır, dokunmadan kaydedince hiçbir şey değişmez.
  assert.equal(await ac(), '1h');
  assert.equal(await kaydet(), 60);
  assert.deepEqual((await kayitlar(p)).workDays, once.workDays);

  for (const [yazilan, olan, gorunen, net] of [
    ['1h15', 75, '1 sa 15 dk', 'Net 8 sa 45 dk'], ['0', 0, '0 dk', 'Net 10 sa'], ['1sa', 60, '1 sa', 'Net 9 sa'], ['1:30', 90, '1 sa 30 dk', 'Net 8 sa 30 dk'], ['45 dk', 45, '45 dk', 'Net 9 sa 15 dk'], ['1', 60, '1 sa', 'Net 9 sa'],
  ] as const) {
    await ac();
    await mola.fill(yazilan);
    await form.getByText(net, { exact: true }).waitFor();
    assert.equal(await kaydet(), olan, yazilan);
    assert.deepEqual([await kart(p, GUN).locator('.pause>span').textContent(), await kart(p, GUN).locator('.net').textContent()], [`Mola ${gorunen}`, net]);
  }

  // Alandan çıkınca okunan süre tek biçime döner, sıfır da yazılı kalır.
  await ac();
  for (const [yazilan, olan] of [['2', '2h'], ['1sa15dk', '1h 15m'], ['45 dk', '45m'], ['0', '0h']] as const) {
    await mola.fill(yazilan);
    await mola.press('Tab');
    assert.equal(await mola.inputValue(), olan, yazilan);
  }
  // Alan eskiden dakikaydı: 60 yazınca 60 saat kaydedilmez, ne yazılacağı söylenir ve imleç moladadır.
  for (const [yazilan, sorun] of [['60', 'Mola: “60” saat sayılır. Dakikaysa “60m” yaz.'], ['1h75m', 'Mola: Dakika 0 ile 59 arasında olmalı.'], ['', 'Molayı da yaz. Mola vermediysen 0 yaz.']] as const) {
    await mola.fill(yazilan);
    await form.getByRole('button', { name: 'Kaydet', exact: true }).click();
    await form.getByText(sorun).waitFor();
    if (yazilan) assert.deepEqual([await mola.evaluate((x) => x === document.activeElement), await mola.inputValue()], [true, yazilan]);
  }
  await p.keyboard.press('Escape');
  await form.waitFor({ state: 'detached' });
  assert.equal((await kayitlar(p)).workDays[GUN]!.rest, 60);
});

await dene('cumartesiye 08:30–13:30 ve molasız gün önerilir, pazar tatil görünür, ikisi de kayıt oluşturmaz', async ({ p }) => {
  const CUMARTESI = '2026-12-19', PAZAR = '2026-12-20', PAZARTESI = '2026-12-21';
  assert.deepEqual([await kart(p, PAZAR).getAttribute('aria-label'), await kart(p, CUMARTESI).getAttribute('aria-label')], ['20 Aralık Pazar, Tatil', '19 Aralık Cumartesi, Kayıt yok']);
  assert.deepEqual(await farklar(p), []);
  await kart(p, CUMARTESI).getByText('08.30 – 13.30', { exact: true }).waitFor();
  await kart(p, PAZARTESI).getByText('06.00 – 17.00', { exact: true }).waitFor();
  assert.deepEqual([await kart(p, PAZAR).locator('.state').textContent(), await kart(p, PAZAR).locator('.hint').count(), await kart(p, PAZAR).getByRole('button', { name: '20 Aralık tatil' }).count()], ['Tatil', 0, 0]);
  assert.deepEqual((await kayitlar(p)).workDays, {});

  // Öneri kaydedilene kadar kayıt değildir.
  await kart(p, CUMARTESI).getByRole('button', { name: 'Mesai gir', exact: true }).click();
  const form = p.getByRole('form', { name: 'Mesai, 19 Aralık' }), alan = (ad: string) => form.getByLabel(ad, { exact: true });
  assert.deepEqual(await Promise.all(['Giriş', 'Çıkış'].map((x) => alan(x).getAttribute('placeholder'))), ['08:30', '13:30']);
  assert.equal(await alan('Mola').inputValue(), '0h', 'cumartesi molasızdır');
  await form.getByRole('button', { name: 'Giriş 08:30' }).click();
  await form.getByRole('button', { name: 'Çıkış 13:30' }).click();
  await form.getByText('Net 5 sa', { exact: true }).waitFor();
  assert.deepEqual((await kayitlar(p)).workDays, {});
  await form.getByRole('button', { name: 'Kaydet', exact: true }).click();
  await kart(p, CUMARTESI).getByText('Mola 0 dk').waitFor();
  const { start, end, rest } = (await kayitlar(p)).workDays[CUMARTESI]!;
  assert.deepEqual([start, end, rest], [510, 810, 0]);
  // İstatistikte de pazar tatil, öbür boş günler kayıtsız görünür.
  await p.getByRole('button', { name: 'İstatistikler' }).click();
  await p.getByRole('button', { name: '20 Aralık Pazar, Tatil' }).waitFor();
  await p.getByRole('button', { name: '21 Aralık Pazartesi, Kayıt yok' }).waitFor();
  await p.getByRole('button', { name: 'Kayıtlara dön' }).click();

  // Pazar çalışan, işini ve mesaisini yazar. Yazdığı gün artık varsayılan tatil değildir.
  await kart(p, PAZAR).locator('.addwork').click();
  await p.keyboard.type('3');
  await p.keyboard.press('Tab');
  await p.keyboard.type('Pazar ölçümü');
  await p.keyboard.press('Enter');
  await is(p, PAZAR, 'Pazar ölçümü').waitFor();
  await p.keyboard.press('Escape');
  assert.equal(await kart(p, PAZAR).locator('.state').textContent(), 'Mesai girilmedi');
  await kart(p, PAZAR).getByRole('button', { name: 'Mesai gir, 20 Aralık' }).click();
  const pazar = p.getByRole('form', { name: 'Mesai, 20 Aralık' });
  await pazar.getByLabel('Giriş', { exact: true }).fill('9');
  await pazar.getByLabel('Çıkış', { exact: true }).fill('12');
  await pazar.getByLabel('Mola', { exact: true }).fill('0');
  await p.keyboard.press('Enter');
  await kart(p, PAZAR).locator('.state').getByText('Tamam').waitFor();
  assert.deepEqual(Object.keys((await kayitlar(p)).workDays).sort(), [CUMARTESI, PAZAR]);
}, { bos: true });

await dene('izinli ve tatil günü saatleri ve işleri silmez, geri dönülür', async ({ p }) => {
  const GUN = '2026-12-22', once = await kayitlar(p);
  await kart(p, GUN).getByRole('button', { name: /^Mesaiyi değiştir/ }).click();
  const form = p.getByRole('form', { name: 'Mesai, 22 Aralık' });
  await form.getByRole('button', { name: 'İzinli' }).click();
  await kart(p, GUN).locator('.dayhead').getByText('İzinli').waitFor();
  const izinli = await kayitlar(p);
  assert.deepEqual(izinli.workEntries, once.workEntries);
  assert.deepEqual([izinli.workDays[GUN]!.start, izinli.workDays[GUN]!.end], [510, 1110]);
  assert.equal(await kart(p, GUN).locator('.workrow').count(), 3, 'işler görünmeye devam eder');
  await kart(p, GUN).getByRole('button', { name: /^Günün türünü değiştir/ }).click();
  await form.getByLabel('Günün türü').selectOption('work');
  await form.getByRole('button', { name: 'Kaydet', exact: true }).click();
  await kart(p, GUN).getByText('1 sa eksik').waitFor();
  assert.deepEqual(gunun(await kayitlar(p), GUN), gunun(once, GUN));

  // Boş gün tek adımda izinli olur ve geri alınır.
  await p.keyboard.press('ArrowLeft');
  await kart(p, '2026-12-10').getByRole('button', { name: '10 Aralık izinli' }).click();
  await kart(p, '2026-12-10').locator('.state').getByText('İzinli').waitFor();
  await p.keyboard.press('Control+z');
  await kart(p, '2026-12-10').getByRole('button', { name: '10 Aralık izinli' }).waitFor();
  assert.equal((await kayitlar(p)).workDays['2026-12-10'], undefined);
});

await dene('GitLab kutusu elle işaretlenir, süre değişince uyarır, başka kayda dokunmaz', async ({ p }) => {
  const GUN = '2026-12-19', AD = 'Saha testi için hazırlık', once = await kayitlar(p);
  /** Satırda çizili görünen yazılar. */
  const cizili = (ad: string, gun = GUN) => is(p, gun, ad).evaluate((x) => [...x.querySelectorAll('*')].filter((e) => getComputedStyle(e).textDecorationLine.includes('line-through')).map((e) => e.textContent!.trim()));
  // GitLab’a girilen satırın yalnız adı çizilir. Süre, iş numarası ve proje çizilmez.
  assert.deepEqual([await cizili('Telemetri gecikme analizi', '2026-12-22'), await cizili('Sensör kartı lehim kontrolü', '2026-12-22'), await cizili(AD)], [['Telemetri gecikme analizi'], [], []]);
  await sureYaz(p, GUN, AD, '2');
  await kutu(p, GUN, AD).click();
  await kart(p, GUN).locator('[aria-checked=true]').nth(1).waitFor();
  assert.deepEqual([kayit(await kayitlar(p), GUN, AD).link, kayit(await kayitlar(p), GUN, AD).markedMinutes], [null, 120], 'işi bağlı olmayan satır da işaretlenir');
  assert.deepEqual(await cizili(AD), [AD]);
  await sureYaz(p, GUN, AD, '5');
  await is(p, GUN, AD).getByText('2 sa olarak işaretledin · Şimdi 5 sa · +3 sa · GitLab’ı kontrol et').waitFor();
  assert.equal(await kutu(p, GUN, AD).getAttribute('aria-checked'), 'mixed');
  assert.deepEqual(await cizili(AD), [], 'yeniden kontrol gerekince çizgi kalkar');
  // Düzenleme formunda da kutu aynı hâldedir, nedeni altında yazar.
  await is(p, GUN, AD).locator('.namebtn').click();
  const duzelt = p.getByRole('form', { name: `Çalışmayı düzenle, ${AD}` });
  assert.equal(await duzelt.getByRole('checkbox').getAttribute('aria-checked'), 'mixed');
  await duzelt.getByText('2 sa olarak işaretledin · Şimdi 5 sa · +3 sa · GitLab’ı kontrol et').waitFor();
  await p.keyboard.press('Escape');
  await duzelt.waitFor({ state: 'detached' });
  // Değişen kaydın süresi bekleyen toplama katılmaz, ayrı söylenir.
  assert.match((await p.locator('.gitlabcard').textContent())!, /12 \/ 17.*7 sa 15 dk.*1 kayıtta süre yok.*1 kaydın süresi değişti/s);

  await dugme(p, /^GitLab’a girilecekler/).click();
  await p.locator('.sieve[aria-pressed=true]').waitFor();
  assert.deepEqual(await p.locator('.workrow .namebtn').allTextContents().then((x) => x.map((y) => y.trim())), [
    'Saha testine hazırlık', 'Şarj eğrilerini karşılaştırma', 'Sensör kartı lehim kontrolü', AD, 'Konnektör bağlantı testi',
  ]);
  assert.deepEqual([await kart(p, GUN).locator('.state').textContent(), (await farklar(p)).slice(-2)], ['1 sa fazla', ['Net mesaiyi aşan kayıt', '19 Aralık Cumartesi, 1 sa fazla']], 'süzgeç günün toplamını değiştirmez');
  // Onaylanan satır süzgeçten çıkar, klavye sıradaki kutuya geçer. Çift tıklama ikincisini işaretlemez.
  await kutu(p, GUN, AD).dblclick();
  await is(p, GUN, AD).waitFor({ state: 'detached' });
  assert.equal(await p.evaluate(() => (document.activeElement as HTMLElement).ariaLabel), 'GitLab’a girdim, Konnektör bağlantı testi');
  assert.equal(await p.locator('.sieve .count').textContent(), '4');
  await dugme(p, /^GitLab’a girilecekler/).click();
  assert.equal(await kutu(p, GUN, AD).getAttribute('aria-checked'), 'true');
  assert.deepEqual(await cizili(AD), [AD]);
  await kutu(p, GUN, AD).click();
  await p.waitForFunction((ad) => document.querySelector(`[data-day="2026-12-19"] [aria-label="GitLab’a girdim, ${ad}"]`)!.ariaChecked === 'false', AD);
  assert.deepEqual(await cizili(AD), [], 'tik kalkınca çizgi de kalkar');

  // Aynı işin öbür gündeki işareti bağımsızdır.
  await kutu(p, '2026-12-21', 'Planlayıcı çekirdeğini yazma').click();
  await p.waitForFunction(() => document.querySelector('[data-day="2026-12-21"] [aria-label="GitLab’a girdim, Planlayıcı çekirdeğini yazma"]')!.ariaChecked === 'false');
  assert.equal(await kutu(p, '2026-12-15', 'Planlayıcı çekirdeğini yazma').getAttribute('aria-checked'), 'true');
  const s = await kayitlar(p);
  assert.deepEqual([s.tasks, s.suggestions, s.workDays], [once.tasks, once.suggestions, once.workDays]);
});

await dene('süzgeç açıkken açık form ve yazılan metin kaybolmaz', async ({ p }) => {
  await dugme(p, /^GitLab’a girilecekler/).click();
  await kart(p, '2026-12-15').locator('.addwork').click();
  await p.keyboard.type('Yarım kalan yazı');
  await kutu(p, '2026-12-15', 'Konnektör bağlantı testi').click();
  await is(p, '2026-12-15', 'Konnektör bağlantı testi').waitFor({ state: 'detached' });
  assert.equal(await kart(p, '2026-12-15').getByLabel('Yapılan iş').inputValue(), 'Yarım kalan yazı');
  await kart(p, '2026-12-15').getByRole('button', { name: 'Vazgeç' }).click();
  await kart(p, '2026-12-15').waitFor({ state: 'detached' });
  await p.waitForFunction(() => document.activeElement!.matches('.sieve'), undefined, { timeout: 2000 });
});

await dene('kaydedilirken kapatılan form kaydı bir kez yazar, hata vermez', async ({ p }) => {
  await kart(p, CARSAMBA).locator('.addwork').click();
  await p.keyboard.type('Kapanırken yazılan iş');
  // Yanıt gelmeden Esc.
  await kart(p, CARSAMBA).getByLabel('Yapılan iş').evaluate((x) => {
    (x as HTMLInputElement).form!.requestSubmit();
    x.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  });
  await is(p, CARSAMBA, 'Kapanırken yazılan iş').waitFor();
  assert.equal(await kart(p, CARSAMBA).getByRole('form').count(), 0);
  assert.equal(gunun(await kayitlar(p), CARSAMBA).filter((e) => e.title === 'Kapanırken yazılan iş').length, 1);
});

await dene('satır ayrıntısıyla düzeltilir, başka güne taşınır, silinir ve geri alınır', async ({ p }) => {
  const s0 = await kayitlar(p), GUN = '2026-12-22', AD = 'Sensör kartı lehim kontrolü', id = kayit(s0, GUN, AD).id;
  await is(p, GUN, AD).locator('.namebtn').click();
  const form = p.getByRole('form', { name: `Çalışmayı düzenle, ${AD}` });
  await form.getByLabel('Yapılan iş').fill('Şema kontrolü, son hâli');
  await form.getByLabel('Süre', { exact: true }).fill('3 sa 15 dk');
  await form.getByLabel('Çalışma tarihi').fill('2026-12-20');
  await form.getByRole('combobox', { name: 'Proje' }).selectOption({ label: 'Projesiz' });
  await form.getByLabel(/^GitLab işi/).fill('#212');
  await form.getByLabel(/^Çalışma notu/).fill('Güç katı ayrıca bakılacak');
  await dugme(p, 'Kaydet').click();
  if (await form.getByText('adresini').count()) {
    // Bilinen iş yoksa yalnız numara yetmez, adres istenir.
    await form.getByLabel(/^GitLab işi/).fill(bag(212).url);
    await dugme(p, 'Kaydet').click();
  }
  await is(p, '2026-12-20', 'Şema kontrolü, son hâli').waitFor();
  const e = (await kayitlar(p)).workEntries[id]!;
  assert.deepEqual([e.day, e.minutes, e.projectId, e.link?.iid, e.note, e.markedAt], ['2026-12-20', 195, null, 212, 'Güç katı ayrıca bakılacak', null]);
  await kart(p, '2026-12-20').locator('.dayhead').getByText('Tatil').waitFor();
  // Satır başka güne geçince de silinince de klavye günün içinde kalır.
  await odaktaki(p, 'Çalışma ekle, 22 Aralık');

  await is(p, '2026-12-20', 'Şema kontrolü, son hâli').locator('.namebtn').click();
  await dugme(p, 'Kaydı sil, Şema kontrolü, son hâli').click();
  await is(p, '2026-12-20', 'Şema kontrolü, son hâli').waitFor({ state: 'detached' });
  await odaktaki(p, 'Günün türünü değiştir, 20 Aralık');
  await p.locator('.toast').getByRole('button', { name: 'Geri al' }).click();
  await is(p, '2026-12-20', 'Şema kontrolü, son hâli').waitFor();
  assert.deepEqual((await kayitlar(p)).workEntries[id], e);
});

await dene('GitLab bağı kalkınca ve projesi silinince satır, süresi ve işareti durur', async ({ p }) => {
  const AD = 'CAN kayıtlarını inceleme', s0 = await kayitlar(p), once = kayit(s0, CARSAMBA, AD);
  const ac = async (gun: string, ad: string) => {
    await is(p, gun, ad).locator('.namebtn').click();
    return p.getByRole('form', { name: `Çalışmayı düzenle, ${ad}` });
  };
  const form = await ac(CARSAMBA, AD);
  await form.getByRole('button', { name: 'GitLab bağını kaldır' }).click();
  await form.getByRole('button', { name: 'Kaydet', exact: true }).click();
  await form.waitFor({ state: 'detached' });
  const { updatedAt: _, ...kalan } = kayit(await kayitlar(p), CARSAMBA, AD), { updatedAt: _o, ...eski } = once;
  assert.deepEqual(kalan, { ...eski, link: null });

  // Silinen projenin adı satırda kalır. Başka alanı düzeltmek onu silmez, istenince değişir.
  const GUN = '2026-12-22', IS = 'Telemetri gecikme analizi';
  await komut(p, { type: 'project.remove', id: projesi(s0, 'Telemetri') });
  let duzelt = await ac(GUN, IS);
  assert.equal(await duzelt.getByRole('combobox', { name: 'Proje' }).evaluate((x) => (x as HTMLSelectElement).selectedOptions[0]!.text), 'Telemetri (silindi)');
  await duzelt.getByLabel('Süre', { exact: true }).fill('4');
  await duzelt.getByRole('button', { name: 'Kaydet', exact: true }).click();
  await duzelt.waitFor({ state: 'detached' });
  const proje = async () => { const e = kayit(await kayitlar(p), GUN, IS); return [e.minutes, e.projectId, e.projectName]; };
  assert.deepEqual(await proje(), [240, null, 'Telemetri']);
  duzelt = await ac(GUN, IS);
  await duzelt.getByRole('combobox', { name: 'Proje' }).selectOption({ label: 'Projesiz' });
  await duzelt.getByRole('button', { name: 'Kaydet', exact: true }).click();
  await duzelt.waitFor({ state: 'detached' });
  assert.deepEqual(await proje(), [240, null, null]);
});

await dene('görevin aynı güne düşen iki kaydı sorulur: toplanır ya da değiştirilir', async ({ p }) => {
  const motor = projesi(await kayitlar(p), 'Motor ECU'), gorev = await komut(p, { type: 'task.add', title: 'Yük testi', projectId: motor, day: CARSAMBA });
  await komut(p, { type: 'work.log', id: gorev, day: '2026-12-22', minutes: 60 });
  await komut(p, { type: 'work.log', id: gorev, day: '2026-12-21', minutes: 90 });
  const kaydi = async () => Object.values((await kayitlar(p)).workEntries).filter((e) => e.taskId === gorev).map((e) => [e.day, e.minutes]);
  await is(p, '2026-12-21', 'Yük testi').locator('.namebtn').click();
  const form = p.getByRole('form', { name: 'Çalışmayı düzenle, Yük testi' });
  await form.getByLabel('Çalışma tarihi').fill('2026-12-22');
  await form.getByText('Bu görevin 22 Aralık günü için 1 sa süreli kaydı var.').waitFor();
  assert.equal(await form.getByRole('button', { name: 'Kaydet', exact: true }).isDisabled(), true);
  assert.equal((await kaydi()).length, 2);
  await form.getByRole('button', { name: 'Topla, 2 sa 30 dk olsun' }).click();
  await form.waitFor({ state: 'detached' });
  assert.deepEqual(await kaydi(), [['2026-12-22', 150]]);

  // Görevden seçerek eklerken de aynı soru gelir.
  await kart(p, '2026-12-22').locator('.addwork').click();
  const ekle = p.getByRole('form', { name: 'Çalışma ekle, 22 Aralık' });
  await ekle.getByRole('button', { name: 'Görevden seç' }).click();
  await ekle.getByLabel(/^Görev/).selectOption({ label: 'Yük testi' });
  assert.equal(await ekle.getByLabel('Yapılan iş').inputValue(), 'Yük testi');
  await ekle.getByLabel('Süre', { exact: true }).fill('3');
  await ekle.getByRole('button', { name: '3 sa olarak değiştir' }).click();
  await is(p, '2026-12-22', 'Yük testi').getByText('3 sa').waitFor();
  assert.deepEqual(await kaydi(), [['2026-12-22', 180]]);
  // Satırı silmek görevi silmez.
  await is(p, '2026-12-22', 'Yük testi').click({ button: 'right' });
  await p.getByRole('menuitem', { name: 'Sil' }).click();
  await is(p, '2026-12-22', 'Yük testi').waitFor({ state: 'detached' });
  assert.ok((await kayitlar(p)).tasks[gorev]);
});

await dene('birleşen iki notun sığmadığı söylenir, ikisi bir alanda kısaltılır, hiçbiri kaybolmaz', async ({ p }) => {
  const gorev = await komut(p, { type: 'task.add', title: 'Uzun notlu iş', projectId: null, day: CARSAMBA }), [A, B] = ['a'.repeat(460), 'b'.repeat(120)];
  const gunu = async (day: string, minutes: number, note: string) => komut(p, { type: 'work.edit', id: await komut(p, { type: 'work.log', id: gorev, day, minutes }), note });
  await gunu('2026-12-22', 60, A);
  await gunu('2026-12-21', 90, B);
  const kaydi = async () => Object.values((await kayitlar(p)).workEntries).filter((e) => e.taskId === gorev).map((e) => [e.day, e.minutes, e.note]);
  await is(p, '2026-12-21', 'Uzun notlu iş').locator('.namebtn').click();
  const form = p.getByRole('form', { name: 'Çalışmayı düzenle, Uzun notlu iş' }), topla = form.getByRole('button', { name: 'Topla, 2 sa 30 dk olsun' });
  await form.getByLabel('Çalışma tarihi').fill('2026-12-22');
  await form.getByText('Birleşince iki not sığmıyor.').waitFor();
  assert.equal(await topla.count(), 0, 'sığmayan notla birleştirilemez');
  const ikisi = form.getByLabel(/^İki kaydın notu/);
  await dugme(form, 'Notları birlikte düzenle').click();
  await form.getByText('Notu 83 harf daha kısalt.').waitFor();
  assert.deepEqual([await ikisi.inputValue(), await ikisi.evaluate((x) => x === document.activeElement)], [`${A} · ${B}`, true]);
  // Gün değişirse çakışma kalkar, formun kendi notu durur.
  await form.getByLabel('Çalışma tarihi').fill('2026-12-20');
  assert.equal(await form.getByLabel(/^Çalışma notu/).inputValue(), B);
  await form.getByLabel('Çalışma tarihi').fill('2026-12-22');
  await ikisi.fill(`Kısa özet · ${B}`);
  await topla.click();
  await form.waitFor({ state: 'detached' });
  assert.deepEqual(await kaydi(), [['2026-12-22', 150, `Kısa özet · ${B}`]]);

  // Yazarken sınır aşılınca imleç alandan çıkmaz, kalan harfler kısayol sayılmaz.
  await komut(p, { type: 'work.edit', id: Object.values((await kayitlar(p)).workEntries).find((e) => e.taskId === gorev)!.id, note: 'c'.repeat(490) });
  await kart(p, '2026-12-22').locator('.addwork').click();
  const ekle = p.getByRole('form', { name: 'Çalışma ekle, 22 Aralık' }), not = ekle.getByLabel(/^Çalışma notu/);
  await ekle.getByRole('button', { name: 'Görevden seç' }).click();
  await ekle.getByLabel(/^Görev/).selectOption({ label: 'Uzun notlu iş' });
  await ekle.getByLabel('Süre', { exact: true }).fill('1');
  await dugme(ekle, 'Not').click();
  await not.pressSequentially('hat yeniden denendi');
  await dugme(ekle, 'Notları birlikte düzenle').waitFor();
  assert.deepEqual([await not.inputValue(), await not.evaluate((x) => x === document.activeElement)], ['hat yeniden denendi', true]);
  await not.fill('kısa');
  await dugme(ekle, '1 sa olarak değiştir').click();
  await is(p, '2026-12-22', 'Uzun notlu iş').getByText('1 sa').waitFor();
  assert.deepEqual(await kaydi(), [['2026-12-22', 60, `${'c'.repeat(490)} · kısa`]]);
});

await dene('okunamayan süre yazılanı bozmaz, alandan çıkınca önceki süre kalır', async ({ p }) => {
  const GUN = '2026-12-23', AD = 'Şarj eğrilerini karşılaştırma', satiri = is(p, GUN, AD);
  await satiri.locator('.spancell').click();
  await satiri.locator('input.spancell').fill('2.30');
  await p.keyboard.press('Enter');
  await satiri.getByText('iki türlü okunuyor').waitFor();
  assert.equal(await satiri.locator('input.spancell').inputValue(), '2.30');
  await p.locator('h1').click();
  await p.locator('.toast').getByText('Süre değişmedi.').waitFor();
  assert.equal(await satiri.locator('button.spancell').textContent(), '1 sa 30 dk');
  await satiri.locator('.spancell').click();
  await satiri.locator('input.spancell').fill('2:30');
  await satiri.getByText('= 2 sa 30 dk').waitFor();
  await p.keyboard.press('Escape');
  assert.equal(await satiri.locator('button.spancell').textContent(), '1 sa 30 dk');
  // Süreyi silmek “bilinmiyor” demektir, sıfır değil.
  await sureYaz(p, GUN, AD, '');
  await satiri.getByText('Süre gir').waitFor();
  assert.equal(kayit(await kayitlar(p), GUN, AD).minutes, null);
});
