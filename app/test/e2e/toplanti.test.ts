// Toplantının konumu, katılımı, notları ve haftanın kalan toplantıları, gerçek pencerede.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ac, dugme, type Acilis, type Uygulama } from './yardim.ts';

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
  await kutu.waitFor();
  assert.equal(await kutu.getAttribute('aria-label'), '14:00 Batarya kalite görüşmesi, 2. kat');
  await dugme(p, 'Planım').click();
  await dugme(p, /^22 Aralık/).click();
  const olay = p.locator('.agenda .event', { hasText: 'Batarya kalite görüşmesi' });
  assert.match((await olay.textContent())!, /Batarya · 2\. kat/);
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
    await p.locator('.calendar .event', { hasText: metin.startsWith('yarın') ? 'Bütçe' : 'Stok sayımı' }).waitFor();
  }
  await dugme(p, 'Hızlı ekle').click();
  await p.getByLabel('Başlık', { exact: true }).fill('yarın 18:00 kart incelemesi kırmızı odada');
  assert.equal(await p.getByLabel('Konum', { exact: true }).inputValue(), 'Kırmızı oda');
});
