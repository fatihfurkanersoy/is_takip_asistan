// Görev listesi uzadıkça altındaki proje kartları ekrandan kaymaz: liste kendi içinde kayar.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Page } from 'playwright-core';
import { ac, boyut, dugme, otur, satir, type Uygulama } from './yardim.ts';

const dene = (ad: string, govde: (u: Uygulama) => Promise<void>) =>
  test(ad, async () => {
    // 1920×1080 ekranda %125 yazı boyutunun gördüğü ölçü.
    const u = await ac({ en: 1536, boy: 826 });
    try {
      const komut = (c: object) => u.p.evaluate((x) => (window as any).asistan.call('run', x), c);
      for (let i = 0; i < 12; i++) await komut({ type: 'task.add', title: `Ek iş ${i + 1}`, projectId: null, week: '2026-12-21', day: null });
      for (let i = 0; i < 6; i++) await komut({ type: 'meeting.add', title: `Görüşme ${i + 1}`, projectId: null, day: '2026-12-21', start: 1020 + i * 30, duration: 30 });
      await satir(u.p, 'Ek iş 12').waitFor();
      await govde(u);
      assert.deepEqual(u.hatalar, []);
    } finally {
      await u.kapat();
    }
  });
/** Listenin görünen satırları ve ilk kart sırasının ekrandaki yeri. */
const olc = (p: Page) => p.evaluate(() => {
  const kutu = document.querySelector<HTMLElement>('.weekwork .fitlist')!, k = kutu.getBoundingClientRect();
  const satirlar = [...kutu.querySelectorAll('.line')].map((x) => x.getBoundingClientRect());
  return {
    tam: satirlar.filter((x) => x.top >= k.top - 1 && x.bottom <= k.bottom + 1).length, hepsi: satirlar.length,
    kart: document.querySelector('.cards .recent')!.getBoundingClientRect().bottom, boy: innerHeight, kayar: kutu.scrollHeight - kutu.clientHeight,
    sol: document.querySelector('.cards')!.getBoundingClientRect().bottom, sag: document.querySelector('.sidein')!.getBoundingClientRect().bottom,
  };
});

dene('uzun listede kartlar ekranda kalır, kalan işler listenin içinde kayar', async ({ app, p }) => {
  for (const odak of [false, true]) {
    if (odak) {
      await dugme(p, 'Odaklan, Dünkü testin raporunu yaz').first().click();
      await p.locator('.closer').waitFor();
      await dugme(p, 'Planım').click();
      await p.locator('.resume').waitFor();
    }
    await otur(p);
    const x = await olc(p);
    assert.ok(x.kart <= x.boy && Math.abs(x.sol - x.sag) < 2, JSON.stringify({ odak, ...x }));
    assert.ok(x.kayar > 100 && x.tam >= 5 && x.tam < x.hepsi, JSON.stringify({ odak, ...x }));
  }
  const kalan = p.locator('.weekwork').getByRole('button', { name: /^\d+ iş daha$/ });
  const once = Number.parseInt((await kalan.innerText()).trim(), 10);
  await kalan.click();
  await p.waitForFunction((n) => Number.parseInt(document.querySelector('.weekwork .below')?.textContent ?? '0', 10) < n, once);
  await p.locator('.weekwork .fitlist').evaluate((x) => (x.scrollTop = x.scrollHeight));
  await kalan.waitFor({ state: 'detached' });
  // Odaktan dönünce liste kaldığı yerdedir, gün değişince başa döner.
  const yer = () => p.locator('.weekwork .fitlist').evaluate((x) => Math.round(x.scrollTop));
  const eski = await yer();
  assert.ok(eski > 0);
  await dugme(p, /^Odağa dön/).first().click();
  await p.locator('.closer').waitFor();
  await dugme(p, 'Planım').click();
  await p.locator('.weekwork').waitFor();
  assert.ok(Math.abs((await yer()) - eski) <= 2);
  await p.locator('.agenda .day').nth(2).click();
  await otur(p);
  assert.equal(await yer(), 0);
  // Tek sütunda sayfa zaten kayar, liste kısılmaz.
  await boyut(app, 640, 900);
  await otur(p);
  assert.equal((await olc(p)).kayar, 0);
});

dene('kaç işin kaydırmadan görüneceğini kullanıcı da yazabilir', async ({ p }) => {
  const sec = async (ne: string, sayi?: string) => {
    await dugme(p, 'Ayarlar').click();
    await p.getByLabel('Görev listesinin boyu').selectOption({ label: ne });
    if (sayi) {
      await p.getByLabel('Görünen iş sayısı').fill(sayi);
      await p.getByLabel('Görünen iş sayısı').press('Enter');
    }
    await dugme(p, 'Planım').click();
    await otur(p);
    return olc(p);
  };
  assert.equal((await sec('Sayıyı ben yazayım', '6')).tam, 6);
  assert.equal((await sec('Sayıyı ben yazayım', '15')).tam, 15);
  const hepsi = await sec('Hepsini göster');
  assert.deepEqual([hepsi.tam, hepsi.kayar], [hepsi.hepsi, 0]);
  assert.ok((await sec('Otomatik, ekrana sığdır')).kart <= 826);
});

dene('bir satırdan az taşan liste kısılmaz, son satır yarım kalmaz', async ({ app, p }) => {
  const tasma = async (boy: number) => {
    await boyut(app, 1536, boy);
    await p.waitForFunction((h) => Math.abs(innerHeight - h) < 3, boy);
    await otur(p);
    return (await olc(p)).kayar;
  };
  let boy = 1900;
  while (!(await tasma(boy))) boy -= 100;
  const olculen: number[] = [];
  for (let h = boy + 100; h >= boy; h -= 10) olculen.push(await tasma(h));
  assert.ok(olculen.includes(0) && olculen.some((x) => x > 24), String(olculen));
  assert.deepEqual(olculen.filter((x) => x > 0 && x < 24), [], String(olculen));
});

dene('pencere büyüyünce sağdaki toplantılar da açılan yeri kullanır', async ({ app, p }) => {
  const sag = () => p.evaluate(() => {
    const liste = document.querySelector<HTMLElement>('.agenda .fitlist')!, panel = liste.closest<HTMLElement>('.agenda')!;
    return { kayar: liste.scrollHeight - liste.clientHeight, bos: panel.getBoundingClientRect().bottom - liste.getBoundingClientRect().bottom };
  });
  await otur(p);
  const once = await sag();
  assert.ok(once.kayar > 200, JSON.stringify(once));
  await boyut(app, 1536, 1000);
  await p.waitForFunction(() => Math.abs(innerHeight - 1000) < 3);
  await otur(p);
  const sonra = await sag();
  assert.ok(sonra.kayar < once.kayar - 100, JSON.stringify({ once, sonra }));
  // Kısılan listenin altında yalnız kalanı yazan düğmenin yeri boş kalır.
  assert.ok(once.bos < 36 && sonra.bos < 16, JSON.stringify({ once, sonra }));
});

dene('sağda sığmayan toplantıların sayısı yazar, kaydırınca haftanın sonuna kadar görünür', async ({ p }) => {
  await otur(p);
  const say = () => p.evaluate(() => {
    const liste = document.querySelector<HTMLElement>('.agenda .fitlist')!, alt = liste.getBoundingClientRect().bottom;
    const hepsi = [...liste.querySelectorAll('.event,.laterrow')].map((x) => x.getBoundingClientRect());
    return { hepsi: hepsi.length, altta: hepsi.filter((x) => (x.top + x.bottom) / 2 > alt).length };
  });
  const kalan = p.locator('.agenda').getByRole('button', { name: /^\d+ toplantı daha$/ }), x = await say();
  assert.ok(x.altta > 0 && x.altta < x.hepsi, JSON.stringify(x));
  assert.equal((await kalan.innerText()).trim(), `${x.altta} toplantı daha`);
  // Düğme panelin alt boşluğunda durur, son toplantının adını örtmez.
  const yer = await p.evaluate(() => {
    const kutu = (s: string) => document.querySelector(s)!.getBoundingClientRect(), d = kutu('.agenda .below');
    return { ortulen: kutu('.agenda .fitlist').bottom - d.top, kalan: kutu('.agenda').bottom - d.bottom };
  });
  assert.ok(yer.ortulen <= 10 && yer.kalan >= 2, JSON.stringify(yer));
  await p.locator('.agenda .fitlist').evaluate((liste) => (liste.scrollTop = liste.scrollHeight));
  await kalan.waitFor({ state: 'detached' });
  assert.equal((await say()).altta, 0);
});

dene('pencerenin hiçbir boyunda liste açılıp kapanmaz, kartlar titremez', async ({ app, p }) => {
  /** Sayfa durduktan sonraki karelerde listelerin ve kartların yeri. */
  const kareler = () => p.evaluate(() => new Promise<string[]>((tamam) => {
    const iz: string[] = [];
    const bak = () => {
      iz.push([...document.querySelectorAll('.fitlist,.cards')].map((x) => x.getBoundingClientRect()).map((k) => `${Math.round(k.top)}+${Math.round(k.height)}`).join(' '));
      if (iz.length < 12) requestAnimationFrame(bak); else tamam(iz.slice(6));
    };
    requestAnimationFrame(bak);
  }));
  const titreyen: string[] = [];
  const bak = async (en: number, boy: number) => {
    await boyut(app, en, boy);
    await p.waitForFunction(([w, h]) => Math.abs(innerWidth - w!) < 3 && Math.abs(innerHeight - h!) < 3, [en, boy]);
    if (new Set(await kareler()).size > 1) titreyen.push(`${en}×${boy}`);
  };
  for (let boy = 700; boy <= 1700; boy += 50) await bak(1536, boy);
  // Boş yerin yuvarlama yüzünden bir piksel oynadığı ölçü.
  await bak(1024, 1840);
  assert.deepEqual(titreyen, []);
  // Yeniden ölçülünce de liste ve sayfa kaydırıldığı yerde kalır.
  await bak(1240, 520);
  const yerler = () => p.evaluate(() => ['.weekwork .fitlist', '.scroll'].map((s) => Math.round(document.querySelector(s)!.scrollTop)));
  await p.evaluate(() => { document.querySelector('.weekwork .fitlist')!.scrollTop = 200; document.querySelector('.scroll')!.scrollTop = 150; });
  await p.evaluate(() => (window as any).asistan.call('run', { type: 'task.add', title: 'Sonradan gelen iş', projectId: null, week: '2026-12-21', day: null }));
  await satir(p, 'Sonradan gelen iş').waitFor({ state: 'attached' });
  await otur(p);
  assert.deepEqual(await yerler(), [200, 150]);
});
