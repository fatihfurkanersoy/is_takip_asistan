// K28: günü geçen iş haftanın diğer işlerine karışmaz, Bugün’ün üstünde kaç gün geciktiğiyle durur.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Page } from 'playwright-core';
import type { State } from '../../src/core/model.ts';
import { ac, bitir, dugme, grup, kayitlar, komut, satir, satirlar, sayi, temiz, type Acilis, type Uygulama } from './yardim.ts';

const RAPOR = 'Dünkü testin raporunu yaz', DAL = 'Telemetri dalını birleştir', SEMA = 'Eda ile şemayı incele', YUK = 'CAN hattını yükte test et';
const PROB = 'Akım probunu kalibre et', OLCUM = 'Ölçüm raporunu gönder';
const gorev = (s: State, ad: string) => Object.values(s.tasks).find((t) => t.title === ad)!;
const projesi = (s: State, ad: string) => Object.values(s.projects).find((x) => x.name === ad)!.id;

/** Bir çarşamba: pazartesinin, salının ve geçen cumanın işleri bitmemiş, bir işin de son günü geçmiş. */
async function kur(p: Page) {
  const s = await kayitlar(p);
  await komut(p, { type: 'task.plan', id: gorev(s, RAPOR).id, day: '2026-12-21' });
  await komut(p, { type: 'task.plan', id: gorev(s, DAL).id, day: '2026-12-22' });
  await komut(p, { type: 'task.add', title: PROB, projectId: projesi(s, 'Batarya'), day: '2026-12-18' });
  await komut(p, { type: 'task.add', title: OLCUM, projectId: projesi(s, 'Sensör Kartı'), week: '2026-12-21', due: '2026-12-20' });
  await satirlar(p, 'late').nth(3).waitFor();
}
const dene = (ad: string, is: (u: Uygulama) => Promise<void>, acilis: Acilis = { saat: '2026-12-23T09:50:05' }, hazirla = kur) =>
  test(ad, async () => {
    const u = await ac(acilis);
    try {
      await hazirla(u.p);
      await is(u);
      await temiz(u);
    } finally {
      await u.kapat();
    }
  });
const adlar = (p: Page, id: 'late' | 'day' | 'pool') => satirlar(p, id).locator('.namebtn > span:first-child').allTextContents();
/** Satırın altında yazanlar, bağlı işin numarası olmadan. */
const alti = async (p: Page, ad: string) => (await satir(p, ad).locator('.lineinfo').innerText()).replace(/\s+/g, ' ').trim();
const yerleri = (s: State) => Object.values(s.tasks).map((t) => [t.title, t.week, t.day, t.pos]);
const sayac = (p: Page) => grup(p, 'late').locator('h3 span').textContent();

await dene('günü geçen iş Bugün’ün üstünde durur, tarihinin yanında kaç gün geciktiği kırmızı yazar', async ({ p }) => {
  assert.deepEqual((await p.locator('.weekwork [data-group]').evaluateAll((l) => l.map((x) => x.getAttribute('data-group')))).slice(0, 3), ['late', 'day', 'pool']);
  assert.deepEqual([await grup(p, 'late').locator('h3').textContent(), await adlar(p, 'late')], ['Gecikenler4', [OLCUM, PROB, RAPOR, DAL]]);
  assert.deepEqual([await alti(p, OLCUM), await alti(p, PROB)], ['3 gün gecikti', '5 gün gecikti']);
  assert.deepEqual([await alti(p, RAPOR), await alti(p, DAL)], ['2 gün gecikti #142 CAN haberleşmesi', '1 gün gecikti #205 Veri aktarımı']);
  // Hangi günden sayıldığı üzerine gelince yazar: son günü ya da planlanan günü.
  assert.deepEqual(await Promise.all([OLCUM, PROB].map((ad) => satir(p, ad).locator('.duedate').getAttribute('title'))), ['Son günü 20 Aralık Pazar', 'Planlanan günü 18 Aralık Cuma']);
  const geciken = (ad: string) => satir(p, ad).locator('.lineinfo[data-tone=late] .duedate');
  const [r, g, b] = await geciken(RAPOR).evaluate((x) => getComputedStyle(x).color.match(/[\d.]+/g)!.map(Number)) as [number, number, number];
  assert.ok(r > 1.4 * g && r > 1.4 * b, `kırmızı: ${[r, g, b]}`);
  assert.equal(await geciken(SEMA).count(), 0, 'bugünün işi gecikmiş değildir');

  await dugme(p, `Bugüne al, ${RAPOR}`).click();
  await grup(p, 'day').getByText(RAPOR).waitFor();
  assert.deepEqual([await sayac(p), await geciken(RAPOR).count()], ['3', 0]);
  // Günü kaldırılan iş haftada kalır, artık gecikmiş değildir. Geri alınca geldiği yere döner.
  await satir(p, PROB).click({ button: 'right' });
  await p.getByRole('menuitem', { name: 'Günü kaldır' }).click();
  await grup(p, 'pool').getByText(PROB).waitFor();
  assert.deepEqual([await satir(p, PROB).locator('.lineinfo').count(), await satir(p, PROB).locator('.aloneinfo').textContent()], [0, 'Esnek']);
  await p.keyboard.press('Control+z');
  await grup(p, 'late').getByText(PROB).waitFor();
  assert.equal(await alti(p, PROB), '5 gün gecikti');
  for (const ad of [OLCUM, PROB, DAL]) await bitir(p, ad);
  await grup(p, 'late').waitFor({ state: 'detached' });
});

await dene('geçmiş gün seçilince iş kendi gününde durur, iki yerde görünmez', async ({ p }) => {
  const once = await dugme(p, /^Görevler/).innerText();
  await dugme(p, '21 Aralık Pazartesi').click();
  await grup(p, 'day').getByText(RAPOR).waitFor();
  assert.equal(await alti(p, RAPOR), '2 gün gecikti #142 CAN haberleşmesi');
  assert.deepEqual([await satir(p, RAPOR).count(), await adlar(p, 'late'), await sayac(p)], [1, [OLCUM, PROB, DAL], '3']);
  await dugme(p, `Hafta listesine bırak, ${RAPOR}`).click();
  await grup(p, 'pool').getByText(RAPOR).waitFor();
  await p.keyboard.press('Control+z');
  await dugme(p, '23 Aralık Çarşamba').click();
  await satirlar(p, 'late').nth(3).waitFor();
  assert.equal(await dugme(p, /^Görevler/).innerText(), once);
  for (const yon of ['Sonraki hafta', 'Önceki hafta']) {
    await dugme(p, yon).click();
    await grup(p, 'late').waitFor({ state: 'detached' });
    await p.keyboard.press('b');
    await grup(p, 'late').waitFor();
  }
});

await dene('geçen haftanın işi düzenlenirken kendi günü yazar, esnek yapılınca gecikmesi kalkar', async ({ p }) => {
  await satir(p, PROB).click({ button: 'right' });
  await p.getByRole('menuitem', { name: 'Düzenle' }).click();
  const plan = p.locator('label', { has: p.locator('span', { hasText: /^Plan$/ }) }).locator('select');
  assert.equal(await plan.locator('option:checked').textContent(), '18 Aralık Cuma');
  await plan.selectOption({ label: '21 – 27 Aralık · Esnek' });
  await dugme(p, 'Kaydet').click();
  await grup(p, 'pool').getByText(PROB).waitFor();
  const { week, day } = gorev(await kayitlar(p), PROB);
  assert.deepEqual([week, day, await sayac(p)], ['2026-12-21', null, '3']);
});

await dene('gecikenler kendi içinde sıralanır, bugüne ve diğer işlere taşınır, dışarıdan iş almaz', async ({ p }) => {
  await satir(p, DAL).dragTo(satir(p, OLCUM));
  await p.waitForFunction((ad) => document.querySelector('[data-group=late] .namebtn span')?.textContent === ad, DAL);
  assert.deepEqual([await adlar(p, 'late'), gorev(await kayitlar(p), DAL).day], [[DAL, OLCUM, PROB, RAPOR], '2026-12-22'], 'sıra değişir, gün değişmez');
  await dugme(p, `Odaklan, ${DAL}`).first().focus();
  await p.keyboard.press('Alt+ArrowDown');
  await p.waitForFunction((ad) => document.querySelector('[data-group=late] .namebtn span')?.textContent === ad, OLCUM);
  assert.equal(gorev(await kayitlar(p), DAL).day, '2026-12-22');

  // Geçmişe iş konmaz. Son günü geçen iş de günsüz diğer işlere girmez, orada da gecikmiş olurdu.
  const once = await kayitlar(p);
  assert.equal(await p.locator('.weekwork .below').count(), 0);
  await satir(p, YUK).dragTo(satir(p, RAPOR));
  await satir(p, SEMA).dragTo(satir(p, OLCUM));
  await satir(p, OLCUM).dragTo(satir(p, YUK));
  await satir(p, OLCUM).dragTo(grup(p, 'pool').locator('.grouphead h3'));
  assert.deepEqual(yerleri(await kayitlar(p)), yerleri(once));
  assert.equal(await p.locator('.over, .dragged').count(), 0);

  await satir(p, RAPOR).dragTo(satir(p, YUK));
  await grup(p, 'pool').getByText(RAPOR).waitFor();
  await satir(p, OLCUM).dragTo(grup(p, 'day').locator('.grouphead h3'));
  await grup(p, 'day').getByText(OLCUM).waitFor();
  assert.deepEqual([await sayac(p), gorev(await kayitlar(p), OLCUM).day, gorev(await kayitlar(p), OLCUM).due], ['2', '2026-12-23', '2026-12-20']);
  assert.equal(await satir(p, OLCUM).locator('[data-tone=late]').count(), 0, 'bugüne alınan iş gecikenlerden çıkar, son günü yine yazar');
  assert.equal(await alti(p, OLCUM), 'Son gün 20 Ara');
  // Bütün satırlar kaydırmadan görünür: liste sürüklerken kayarsa başka satır tutulur.
}, { saat: '2026-12-23T09:50:05', boy: 1500 });

await dene('geciken çoksa ilk birkaçı görünür, Bugün ekranda kalır, kalanı istenince açılır', async ({ p }) => {
  const s = await kayitlar(p), motor = projesi(s, 'Motor ECU');
  await komut(p, { type: 'task.add', title: 'Hata sayacını temizle', projectId: motor, sectionId: gorev(s, RAPOR).sectionId, day: '2026-12-22' });
  for (const ad of ['Soğutucu sipariş et', 'Kabloyu değiştir']) await komut(p, { type: 'task.add', title: ad, projectId: null, day: '2026-12-22' });
  const daha = grup(p, 'late').getByRole('button', { name: /geciken/ });
  await daha.waitFor();
  assert.deepEqual([await adlar(p, 'late'), await sayac(p), (await daha.innerText()).trim()], [[OLCUM, PROB, RAPOR, 'Hata sayacını temizle'], '7', '3 geciken daha'], 'son günü olan önce, sonra en eski gün; başlığın iki işi ayrılmaz');
  const bugun = (await grup(p, 'day').locator('.grouphead').boundingBox())!, liste = (await p.locator('.weekwork .fitlist').boundingBox())!;
  assert.ok(bugun.y + bugun.height < liste.y + liste.height, 'Bugün başlığı kaydırmadan görünür');

  // Projesiz iş aranınca Planım’da gösterilir: gizli satır da açılır.
  await komut(p, { type: 'task.add', title: 'Kargoyu sor', projectId: null, day: '2026-12-21', before: null });
  await grup(p, 'late').getByText('4 geciken daha').waitFor();
  await p.keyboard.press('Control+k');
  await p.keyboard.type('kargoyu');
  await p.keyboard.press('Enter');
  await p.locator('[data-group=late] .line[data-flash]', { hasText: 'Kargoyu sor' }).waitFor();
  assert.deepEqual([await satirlar(p, 'late').count(), (await daha.innerText()).trim()], [8, 'Daha az geciken']);
  await dugme(p, 'Projeler').first().click();
  await dugme(p, 'Planım').first().click();
  assert.equal(await satirlar(p, 'late').count(), 8, 'ekran değişince açık kalır');
  await daha.click();
  assert.equal(await satirlar(p, 'late').count(), 4);
});

await dene('pencere açıkken gece yarısı geçince dünün işleri gecikenlere geçer', async ({ p }) => {
  assert.deepEqual([await grup(p, 'late').count(), await sayi(p)], [0, [3, 3]]);
  await grup(p, 'late').waitFor({ timeout: 20_000 });
  assert.deepEqual([await adlar(p, 'late'), await sayi(p)], [[RAPOR, DAL, SEMA], [0, 3]]);
  assert.match(await alti(p, RAPOR), /^1 gün gecikti/);
}, { saat: '2026-12-21T23:59:48' }, async () => {});

await test('K56 tarih verilmeden eklenen iş yeni haftaya sakin geçer, aynı günü kullanıcı seçtiyse gecikir', async () => {
  const klasor = fs.mkdtempSync(path.join(os.tmpdir(), 'asistan-esnek-')), KABLO = 'Sensör kablosunu değiştir', RAPORU = 'Ölçüm raporunu gönder';
  const ekle = async (p: Page, ad: string, sonGun?: string) => {
    await dugme(p, 'Hızlı ekle').click();
    const form = p.getByRole('form', { name: 'Hızlı ekle' });
    await form.getByRole('textbox', { name: 'Başlık' }).fill(ad);
    assert.equal(await form.getByLabel('Son gün').inputValue(), '2026-12-26');
    assert.equal(await form.locator('.duecell .self').innerText(), 'otomatik, esnek');
    if (sonGun) {
      // Tarayıcı aynı değer yazılınca değişiklik bildirmez, önce başka gün seçilir.
      for (const gun of ['2026-12-25', sonGun]) await form.getByLabel('Son gün').fill(gun);
      assert.equal(await form.locator('.duecell .self').count(), 0, 'seçilen tarih kullanıcınındır');
    }
    await p.keyboard.press('Enter');
    await form.waitFor({ state: 'detached' });
    await satir(p, ad).waitFor();
  };
  const takvimde = async (p: Page) => {
    await dugme(p, 'Takvim').first().click();
    await p.locator('.month').waitFor();
    const adi = await p.locator('.duepanel').first().locator('.dueopen').allInnerTexts();
    await dugme(p, 'Planım').first().click();
    return adi.map((x) => x.trim());
  };
  let u = await ac({ klasor, ornek: false, saat: '2026-12-24T09:50:05' });
  try {
    await ekle(u.p, KABLO);
    await ekle(u.p, RAPORU, '2026-12-26');
    assert.deepEqual(await adlar(u.p, 'pool'), [RAPORU, KABLO], 'teslimi olan iş önce gelir');
    assert.deepEqual([await satir(u.p, KABLO).locator('.aloneinfo').innerText(), await alti(u.p, RAPORU)], ['Esnek', 'Son gün 26 Ara']);
    assert.deepEqual(await takvimde(u.p), [RAPORU]);
    await temiz(u);
    await u.kapat();

    u = await ac({ klasor, ornek: false, saat: '2026-12-28T09:00:05' });
    assert.deepEqual([await adlar(u.p, 'late'), await adlar(u.p, 'pool')], [[RAPORU], [KABLO]]);
    assert.deepEqual([await satir(u.p, KABLO).locator('.aloneinfo').innerText(), await alti(u.p, RAPORU)], ['Geçen haftadan', '2 gün gecikti']);
    assert.deepEqual(await takvimde(u.p), [RAPORU]);
    // Güne alınca gün kullanıcınındır, geri alınınca yine esnektir.
    await dugme(u.p, `Bugüne al, ${KABLO}`).click();
    await grup(u.p, 'day').getByText(KABLO).waitFor();
    assert.equal(gorev(await kayitlar(u.p), KABLO).autoDue, null);
    await u.p.keyboard.press('Control+z');
    await grup(u.p, 'pool').getByText(KABLO).waitFor();
    assert.equal(gorev(await kayitlar(u.p), KABLO).autoDue, '2026-12-26');
    await temiz(u);
  } finally {
    await u.kapat();
    fs.rmSync(klasor, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});
