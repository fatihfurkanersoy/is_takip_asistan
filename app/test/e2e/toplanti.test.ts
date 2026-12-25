// Toplantının konumu, katılımı, notları ve haftanın kalan toplantıları, gerçek pencerede.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ac, boyut, dugme, grup, type Acilis, type Uygulama } from './yardim.ts';

const dene = (ad: string, govde: (u: Uygulama) => Promise<void>, acilis?: Acilis) =>
  test(ad, async () => {
    const u = await ac(acilis);
    try {
      await govde(u);
      assert.deepEqual(u.hatalar, []);
    } finally {
      await u.kapat();
    }
  });

dene('cümledeki tarih, saat, konum ve proje ayrı renklenir, konum toplantıyla her yerde görünür', async ({ p }) => {
  await dugme(p, 'Hızlı ekle').click();
  await p.getByLabel('Başlık', { exact: true }).fill('yarın 14:00 Batarya kalite görüşmesi @Toplantı odası 2');
  const isaretler = await p.locator('.marks mark').evaluateAll((all) => all.map((x) => [x.textContent, (x as HTMLElement).dataset.kind, getComputedStyle(x).backgroundColor]));
  assert.deepEqual(isaretler.map((x) => x.slice(0, 2)), [['yarın', 'day'], ['14:00', 'time'], ['Batarya', 'project'], ['@Toplantı odası 2', 'place']]);
  assert.equal(new Set(isaretler.map((x) => x[2])).size, 4, 'dört ayrı renk');
  const konum = p.getByLabel('Konum', { exact: true });
  assert.equal(await konum.inputValue(), 'Toplantı odası 2');
  // Cümleden dolan alanın etiketinde aynı renkte nokta durur, elle değiştirilince kalkar.
  assert.deepEqual(await p.locator('.formrow label:has(.from)').evaluateAll((all) => all.map((x) => x.textContent!.trim().split(/\s/)[0])), ['Proje', 'Gün', 'Başlangıç', 'Konum']);
  await konum.fill('2. kat');
  assert.equal(await p.locator('.formrow label:has(.from)').count(), 3);
  await p.keyboard.press('Enter');

  const kutu = p.locator('.calendar .event', { hasText: 'Batarya kalite görüşmesi' });
  await dugme(p, 'Hafta').click();
  await kutu.waitFor();
  assert.equal(await kutu.getAttribute('aria-label'), '14:00 Batarya kalite görüşmesi, 2. kat');
  await dugme(p, 'Planım').click();
  await dugme(p, /^22 Aralık/).click();
  const olay = p.locator('.agenda .event', { hasText: 'Batarya kalite görüşmesi' });
  assert.equal(await olay.getAttribute('title'), 'Batarya kalite görüşmesi · Batarya · 2. kat');
  assert.match((await olay.textContent())!, /Batarya kalite görüşmesi.*2\. kat/);
  await olay.click();
  await p.locator('.dock').getByText('2. kat', { exact: true }).waitFor();

  await dugme(p, 'Düzenle').click();
  assert.equal(await konum.inputValue(), '2. kat');
  await konum.fill('');
  await p.keyboard.press('Enter');
  await p.locator('.agenda .event[aria-label="14:00 Batarya kalite görüşmesi"]').waitFor();
});

dene('daha önce yazılan konum önerilir ve işaretsiz tanınır', async ({ p }) => {
  for (const metin of ['bugün 17:00 stok sayımı @Kırmızı oda', 'yarın 17:00 bütçe']) {
    await dugme(p, 'Hızlı ekle').click();
    await p.getByLabel('Başlık', { exact: true }).fill(metin);
    if (metin.startsWith('yarın')) assert.deepEqual(await p.locator('datalist option').evaluateAll((all) => all.map((x) => (x as HTMLOptionElement).value)), ['Kırmızı oda']);
    await p.keyboard.press('Enter');
    if (metin.startsWith('bugün')) await dugme(p, 'Hafta').click();
    await p.locator('.calendar .event', { hasText: metin.startsWith('yarın') ? 'Bütçe' : 'Stok sayımı' }).waitFor();
  }
  await dugme(p, 'Hızlı ekle').click();
  await p.getByLabel('Başlık', { exact: true }).fill('yarın 18:00 kart incelemesi kırmızı odada');
  assert.equal(await p.getByLabel('Konum', { exact: true }).inputValue(), 'Kırmızı oda');
});

dene('günün toplantıları görev listesinde de bekler, katılınca haftanın bitenlerine geçer', async ({ p }) => {
  const katilim = grup(p, 'day').locator('.line.meet');
  assert.equal(await katilim.count(), 3);
  assert.match((await katilim.first().textContent())!.replace(/\s+/g, ' '), /Batarya toplantısı\s*10:00 · Toplantı/);
  assert.equal(await dugme(p, /^Görevler/).textContent().then((x) => x!.replace(/\D/g, '')), '9', 'altı görev, üç toplantı');
  await dugme(p, 'Katıldım, Batarya toplantısı').click();
  await p.getByText('Toplantıya katıldın').waitFor();
  assert.equal(await katilim.count(), 2);
  assert.equal(await p.locator('.agenda .event').count(), 3, 'takvimden kalkmaz');
  await dugme(p, 'Tamamlananlar (1)').click();
  const biten = grup(p, 'done').locator('.line.meet');
  assert.match((await biten.textContent())!, /Batarya toplantısı/);
  await dugme(p, 'Katılımı geri al, Batarya toplantısı').click();
  await katilim.nth(2).waitFor();
  // Satırdan toplantının kendisi açılır, başka güne geçince o günün toplantıları gelir.
  await dugme(p, 'Toplantıyı aç, CAN test sonuçları').click();
  await p.locator('.dock').getByRole('heading', { name: 'CAN test sonuçları' }).waitFor();
  await dugme(p, 'Kapat').click();
  await dugme(p, /^22 Aralık/).click();
  assert.deepEqual(await katilim.locator('.namebtn > span:first-child').allTextContents(), ['Akım limiti kontrolü']);
});

dene('Planım’da toplantısı az olan güne tek düğmeyle eklenir, üç toplantıdan sonra düğme kalkar', async ({ p }) => {
  const akis = p.locator('.agenda'), ekle = dugme(akis, 'Toplantı ekle');
  /** Seçili günün toplantı sayısı ve görünen ekleme düğmeleri. */
  const bak = async () => [await akis.locator('.event').count(), await ekle.count()];
  const gune = (gun: RegExp) => dugme(akis, gun).click();
  assert.deepEqual(await bak(), [3, 0], 'bugün üç toplantı var');
  await gune(/^27 Aralık/);
  assert.deepEqual(await bak(), [0, 1], 'boş gün');
  await gune(/^22 Aralık/);
  assert.deepEqual(await bak(), [1, 1]);
  for (const [kac, ad] of [[2, 'Kablo görüşmesi'], [3, 'Kasa görüşmesi']] as const) {
    await ekle.click();
    assert.equal(await p.getByLabel('Gün', { exact: true }).inputValue(), '2026-12-22', 'seçili güne eklenir');
    await p.getByLabel('Başlık', { exact: true }).fill(ad);
    await p.getByLabel('Başlangıç', { exact: true }).fill(`1${kac}:30`);
    await p.keyboard.press('Enter');
    await p.locator('.monthday .chip', { hasText: ad }).waitFor();
    await dugme(p, 'Planım').click();
    assert.deepEqual(await bak(), [kac, kac < 3 ? 1 : 0], ad);
  }
  // Toplantı sayısının sınırı yoktur: takvimden dördüncüsü de eklenir.
  await dugme(p, 'Takvim').first().click();
  await p.getByRole('button', { name: 'Toplantı ekle', exact: true }).click();
  await p.getByLabel('Başlık', { exact: true }).fill('Dördüncü görüşme');
  assert.equal(await p.getByLabel('Gün', { exact: true }).inputValue(), '2026-12-22');
  await p.keyboard.press('Enter');
  await p.locator('.monthday.on').getByRole('button', { name: /^\d toplantı daha$/ }).waitFor();
  assert.equal(await p.locator('.daypanel .event').count(), 4, 'hücreye sığmayan da panelde görünür');
  await dugme(p, 'Planım').click();
  assert.deepEqual(await bak(), [4, 0]);
});

dene('dar pencerede takvimin günlük listesi ekleme yollarını korur', async ({ app, p }) => {
  await dugme(p, 'Takvim').first().click();
  await dugme(p, 'Hafta').click();
  await boyut(app, 600, 900);
  const liste = p.locator('.alternates');
  assert.deepEqual([await liste.locator('.event').count(), await dugme(liste, 'Toplantı').count(), await dugme(liste, 'Toplantı ekle').count()], [3, 1, 0]);
  await dugme(liste, /^22 Aralık/).click();
  assert.deepEqual([await liste.locator('.event').count(), await dugme(liste, 'Toplantı').count(), await dugme(liste, 'Toplantı ekle').count()], [1, 1, 0], 'az toplantıda da tek yol başlıktadır');
  await dugme(liste, /^27 Aralık/).click();
  assert.deepEqual([await dugme(liste, 'Toplantı').count(), await dugme(liste, 'Toplantı ekle').count(), await liste.getByText('Planlanmış toplantı yok').count()], [1, 0, 1]);
});

dene('toplantılar istenirse görev listesinden çıkar', async ({ p }) => {
  await dugme(p, 'Ayarlar').click();
  await p.getByRole('switch', { name: 'Toplantılar görev listesinde' }).click();
  await dugme(p, 'Planım').click();
  assert.equal(await p.locator('.line.meet').count(), 0);
  assert.equal(await dugme(p, /^Görevler/).textContent().then((x) => x!.replace(/\D/g, '')), '6');
});

dene('haftanın diğer toplantıları günün akışının altında görünür, güne tıklayınca o gün açılır', async ({ p }) => {
  const kalan = p.locator('.agenda .later');
  const metin = async () => (await kalan.innerText()).replace(/\s+/g, ' ').trim();
  assert.match(await metin(), /^Haftanın diğer toplantıları Yarın · 22 Ara 11:00 ?·? Akım limiti kontrolü Çarşamba · 23 Ara 13:30 ?·? Anten seçimi Perşembe · 24 Ara 09:00 .* Pazar · 27 Ara Toplantı yok$/);
  assert.equal(await p.locator('.agenda .event').count(), 3, 'günün akışı değişmez');
  await kalan.getByRole('button', { name: '13:30 Anten seçimi' }).click();
  await p.locator('.dock').getByRole('heading', { name: 'Anten seçimi' }).waitFor();
  await dugme(p, 'Kapat').click();
  await kalan.getByRole('button', { name: /^Yarın/ }).click();
  await p.locator('.agenda h2', { hasText: '22 Aralık' }).waitFor();
  assert.match(await metin(), /^Haftanın diğer toplantıları Bugün · 21 Ara 10:00 ?·? Batarya toplantısı/, 'seçili gün değişince bugün listeye geçer');
});

