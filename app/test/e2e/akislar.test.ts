// Docs/Akislar.md içindeki kabul senaryoları, gerçek pencerede.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ac, boyut, dugme, grup, satir, satirlar, sayi, type Uygulama } from './yardim.ts';

const senaryo = (ad: string, govde: (u: Uygulama) => Promise<void>) =>
  test(ad, async () => {
    const u = await ac();
    try {
      await govde(u);
      assert.deepEqual(u.hatalar, []);
    } finally {
      await u.kapat();
    }
  });

senaryo('S01 ilk açılış', async ({ p }) => {
  assert.deepEqual(await sayi(p), [3, 3]);
  assert.equal(await dugme(p, /^Görevler/).textContent().then((x) => x!.replace(/\D/g, '')), '9', 'altı görev, günün üç toplantısı');
  assert.equal(await dugme(p, /^Bekleyenler/).textContent().then((x) => x!.replace(/\D/g, '')), '2');
  assert.equal(await p.locator('.agenda .event').count(), 3);
  assert.equal(await p.locator('.cards .recent').count(), 4);
  assert.equal(await p.getByText('Odakta', { exact: false }).count(), 0);
  assert.equal(await p.locator('h1').textContent(), 'Bu hafta');
});

senaryo('S02, S03, S04 bugüne al, günü boşalt, geri al', async ({ p }) => {
  await dugme(p, 'Bugüne al, 40 A koruma testini yap').click();
  await satirlar(p, 'day').nth(3).waitFor();
  assert.deepEqual(await sayi(p), [4, 2]);
  assert.match((await satir(p, '40 A koruma testini yap').textContent())!, /Son gün 24 Ara/);

  await dugme(p, 'Günü boşalt').click();
  await satirlar(p, 'day').first().waitFor({ state: 'detached' });
  assert.deepEqual(await sayi(p), [0, 6]);
  assert.equal(await p.locator('.agenda .event').count(), 3);
  assert.equal(await p.locator('.duedate').count(), 2);
  assert.match((await satir(p, 'Anten seçeneklerini karşılaştır').textContent())!, /Çar/);

  await dugme(p, 'Geri al').click();
  await satirlar(p, 'day').nth(3).waitFor();
  assert.deepEqual(await sayi(p), [4, 2]);
});

senaryo('S05, S06, S07 alt adım, not, iş değiştirme ve odağı bırakma', async ({ p }) => {
  const sayac = p.locator('.closer .sectionline .count');
  await dugme(p, 'Odaklan, 40 A koruma testini yap').first().click();
  assert.equal(await sayac.textContent(), '2/5');
  await dugme(p, 'Alt başlık ekle').click();
  await p.getByLabel('Alt başlık adı').fill('Ölçümler');
  await p.keyboard.press('Enter');
  await p.getByLabel('Yeni alt adım').fill('Sonuçları kaydet');
  await p.keyboard.press('Enter');
  await sayac.getByText('2/6').waitFor();
  await p.keyboard.press('Escape');
  await p.locator('.step', { hasText: 'Sonuçları kaydet' }).click();
  await sayac.getByText('3/6').waitFor();

  await dugme(p, 'Kaldığın yeri yaz').click();
  await p.getByLabel('Tek cümleyle not bırak').fill('Kablo bekleniyor.');
  await dugme(p, 'Kaydet').click();
  await p.locator('.closer .memo', { hasText: 'Kablo bekleniyor.' }).waitFor();
  await p.locator('.cards .recent', { hasText: 'Batarya' }).getByText('Kablo bekleniyor.').waitFor();

  await p.locator('.otherjobs .other', { hasText: 'Dünkü testin raporunu yaz' }).click();
  await p.locator('.closer h1', { hasText: 'Dünkü testin raporunu yaz' }).waitFor();
  await dugme(p, /^23 Aralık/).click();
  await p.locator('.otherjobs .other', { hasText: '40 A koruma testini yap' }).click();
  await p.locator('.closer .memo', { hasText: 'Kablo bekleniyor.' }).waitFor();
  assert.equal(await sayac.textContent(), '3/6');

  await dugme(p, /^Hafta planı/).first().click();
  await p.locator('.resume', { hasText: '40 A koruma testini yap' }).click();
  await dugme(p, 'Odağı bırak').click();
  await satir(p, '40 A koruma testini yap').waitFor();
  assert.equal(await p.locator('.resume').count(), 0);
});

senaryo('S08 çarşambaya eklenen iş sonraki haftada görünmez', async ({ p }) => {
  await dugme(p, /^23 Aralık/).click();
  await dugme(p, 'Çarşamba için görev ekle').click();
  await p.getByLabel('Başlık', { exact: true }).fill('Kablo listesini çıkar');
  await p.keyboard.press('Enter');
  await grup(p, 'day').getByText('Kablo listesini çıkar').waitFor();
  await dugme(p, 'Sonraki hafta').click();
  await p.getByRole('heading', { name: 'Gelecek hafta' }).waitFor();
  assert.equal(await satir(p, 'Kablo listesini çıkar').count(), 0);
});

senaryo('S09 toplantı takvimde ve günün akışında doğru saatte görünür', async ({ p }) => {
  await dugme(p, 'Hızlı ekle').click();
  await dugme(p, 'Toplantı').click();
  await p.getByLabel('Başlık', { exact: true }).fill('Kalibrasyon görüşmesi');
  await p.getByRole('combobox', { name: 'Proje', exact: true }).selectOption({ label: 'Sensör Kartı' });
  await p.getByLabel('Gün', { exact: true }).fill('2026-12-22');
  await p.getByLabel('Başlangıç', { exact: true }).fill('13:15');
  await p.keyboard.press('Enter');
  const ay = p.locator('.monthday .chip', { hasText: 'Kalibrasyon görüşmesi' });
  await ay.waitFor();
  assert.match((await ay.getAttribute('aria-label'))!, /^13:15/);
  await dugme(p, 'Hafta').click();
  assert.match((await p.locator('.calendar .event', { hasText: 'Kalibrasyon görüşmesi' }).getAttribute('aria-label'))!, /^13:15/);

  await dugme(p, 'Planım').click();
  await dugme(p, /^22 Aralık/).click();
  const yuva = p.locator('.agenda .slot', { hasText: 'Kalibrasyon görüşmesi' });
  assert.match((await yuva.textContent())!, /^\s*13:15\s*Kalibrasyon görüşmesi/);
  assert.equal(await yuva.locator('.event').getAttribute('title'), 'Kalibrasyon görüşmesi · Sensör Kartı', 'projesi renginden ve üzerine gelince okunur');
  await dugme(p, 'Projeler').click();
  await p.locator('.board .phead', { hasText: 'Sensör Kartı' }).click();
  await p.locator('.hero h1', { hasText: 'Sensör Kartı' }).waitFor();
});

senaryo('S10 dar görünümde hiçbir şey taşmaz, simge düğmelerinin adı vardır', async ({ app, p }) => {
  for (const en of [1024, 736, 375]) {
    await boyut(app, en, 900);
    await p.waitForFunction((w) => Math.abs(innerWidth - w) < 3, en);
    const tasma = await p.evaluate(() => {
      const s = document.querySelector('.page')!;
      return [document.documentElement.scrollWidth - innerWidth, s.scrollWidth - s.clientWidth, s.getBoundingClientRect().right - innerWidth];
    });
    assert.deepEqual(tasma.map((x) => Math.max(0, x)), [0, 0, 0], `${en} px`);
    assert.deepEqual(await sayi(p), [3, 3]);
    assert.equal(await p.locator('.cards .recent:visible').count(), 4);
    assert.equal(await p.locator('.agenda .event:visible').count(), 3);
    const adsiz = await p.evaluate(() =>
      [...document.querySelectorAll('button')].filter((b) => !(b.ariaLabel || b.textContent!.trim())).map((b) => b.className));
    assert.deepEqual(adsiz, [], `${en} px`);
    const binen = await p.evaluate(() => [...document.querySelectorAll('[data-task] .lineinfo')].filter((x) => x.scrollWidth > x.clientWidth + 1).map((x) => x.textContent!.trim()));
    assert.deepEqual(binen, [], `${en} px, adın altındaki bilgi düğmelerin altına girmez`);
  }
});
