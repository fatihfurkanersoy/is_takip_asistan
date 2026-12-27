// GitLab sekmesi: Ekip planı ve Tüm işler. Beklenen değerler elle yazılıdır; bugün 23 Aralık 2026 Çarşamba, kullanıcı Deniz’dir.
import assert from 'node:assert/strict';
import type { Locator, Page } from 'playwright-core';
import { dugme, grup, kayitlar, otur } from './yardim.ts';
import { ahmet, deniz, eda, ornekIs, osman, uyeler, type OrnekKisi } from '../ekip-ornek.ts';
import { ekipIsi } from '../sahte-gitlab.ts';
import { ayrinti, baglan, cek, cizelge, cubuk, dene, git, herkes, kisiler, kutu, liste, sayilar, sec, sekme, yenile, yeniden } from './ekip-yardim.ts';

// Kendiliğinden gelen sıra: en çok işi olan önce, eşitlikte ada göre.
const EKIP = [
  ['Deniz Yılmaz Kara', '6 iş, 1 geciken', '#47 #38@ #52 #2@ #1 #56@'], ['Ahmet', '3 iş, 1 geciken', '#47@ #49 #2@'],
  ['Eda', '3 iş, 1 geciken', '#71 #52@ #56'], ['Osman', '3 iş', '#2@ #1@ #42'], ['Atanmamış', '1 iş', '#75'],
];
const aralik = (p: Page) => p.locator('.gl-when b').innerText();
const etiket = async (p: Page, ad: RegExp) => (await dugme(p, ad).innerText()).trim();
const tarihsiz = (p: Page) => p.locator('.gl-pickers .gl-check').innerText();
const odak = (p: Page) => p.evaluate(() => { const x = document.activeElement as HTMLElement; return x.ariaLabel ?? x.textContent!.trim(); });
/** Çubuğun başı, sonu ve gecikmenin başladığı yer; sol kenardan gün olarak. Kaydırma çubuğu gelince genişlik ancak sıradaki çizimde oturur. */
const yer = (p: Page, iid: number, ad?: string, gun = 21) => cubuk(p, iid, ad).first().evaluate(async (x, n) => {
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  const g = document.querySelector('.gl-days')!.getBoundingClientRect(), r = x.getBoundingClientRect(), lag = x.querySelector('.gl-lag')?.getBoundingClientRect();
  return [r.left, r.right, ...(lag ? [lag.left] : [])].map((px) => Math.round(((px - g.left) / g.width) * n * 10) / 10);
}, gun);
async function surukle(p: Page, neyi: Locator, dx: number, nereden: { x: number; y: number }, dy = 0) {
  const r = (await neyi.boundingBox())!;
  await p.mouse.move(r.x + nereden.x, r.y + nereden.y);
  await p.mouse.down();
  await p.mouse.move(r.x + nereden.x + dx / 2, r.y + nereden.y + dy / 2, { steps: 4 });
  await p.mouse.move(r.x + nereden.x + dx, r.y + nereden.y + dy, { steps: 4 });
  await p.mouse.up();
}

await dene('iki görünüm aynı işleri doğru sırada, sayıda ve kişide gösterir', async ({ p }) => {
  await baglan(p);
  await dugme(p, 'Planım').click();
  await p.keyboard.press('5');
  await p.locator('.gl-plan').waitFor();
  assert.deepEqual(await p.locator('.navs button').allInnerTexts(), ['Planım', 'Projeler', 'Takvim', 'Çalışma Günlüğü', 'GitLab', 'Chat']);
  assert.equal(await dugme(p, 'GitLab').getAttribute('aria-current'), 'page');
  await p.locator('.gl-read').getByText('Son okuma 09:50').waitFor();
  // İlk giriş: Ekip planı ve Bana özel.
  assert.deepEqual([await dugme(p, 'Ekip planı').getAttribute('aria-pressed'), await dugme(p, 'Bana özel').getAttribute('aria-pressed')], ['true', 'true']);
  assert.deepEqual([await cizelge(p), await sayilar(p), await etiket(p, /^Kişiler/), await tarihsiz(p)], [[EKIP[0]], '6 iş 1 geciken', 'Kişiler (1)', 'Tarihsizleri göster (1)']);
  assert.equal(await aralik(p), '14 Ara 2026 – 3 Oca 2027');
  assert.deepEqual([await p.locator('.gl-corner').innerText(), await p.locator('.gl-project').innerText()], ['Kişi\n1 kişi', 'isler']);

  // Süzgeçler ve görünüm değişince sunucuya gidilmez.
  const istek = git.istekler.length;
  await dugme(p, 'Bana özel').click();
  assert.deepEqual([await cizelge(p), await sayilar(p), await etiket(p, /^Kişiler/), await tarihsiz(p)], [EKIP, '10 farklı iş 2 geciken', 'Kişiler', 'Tarihsizleri göster (2)']);
  assert.equal(await p.locator('.gl-job.bar').count(), 16);
  assert.equal(await p.locator('.gl-corner').innerText(), 'Ekip\n4 kişi', 'Atanmamış kişi sayılmaz');
  // Görüntüde bütün gruplar görünsün, bildirim üstlerini örtmesin.
  await dugme(p, 'Bildirimi kapat').click();
  await p.locator('.notice').waitFor({ state: 'detached' });
  await cek(p, 'ekip-plani');

  // İki kişi: Bana özel açılıp kapanınca aynı ikisine dönülür.
  await sec(p, 'Deniz', 'Ahmet');
  const ikisi = [EKIP.slice(0, 2), '7 farklı iş 1 geciken', 'Kişiler (2)', 'Tarihsizleri göster (1)'];
  const bak = async () => [await cizelge(p), await sayilar(p), await etiket(p, /^Kişiler/), await tarihsiz(p)];
  assert.deepEqual(await bak(), ikisi);
  assert.equal(await p.locator('.gl-job.bar').count(), 9);
  await dugme(p, 'Bana özel').click();
  assert.deepEqual(await cizelge(p), [EKIP[0]]);
  await dugme(p, 'Bana özel').click();
  assert.deepEqual(await bak(), ikisi);
  // Kişiler’den yalnız kendisi seçilince de Bana özel açık görünür.
  await sec(p, 'Deniz');
  assert.equal(await dugme(p, 'Bana özel').getAttribute('aria-pressed'), 'true');
  await sec(p, 'Deniz', 'Eda');
  assert.equal(await dugme(p, 'Bana özel').getAttribute('aria-pressed'), 'false');

  // Seçim liste görünümüne de geçer, orada kişi sınırı kalkınca her iş bir kez yazar.
  await dugme(p, 'Tüm işler').click();
  assert.deepEqual([await liste(p), await sayilar(p)], ['#47 #71 #38 #52 #2 #1 #56', '7 iş 2 geciken']);
  await herkes(p);
  assert.deepEqual([await liste(p), await sayilar(p)], ['#47 #71 #38 #52 #49 #2 #75 #1 #56 #42', '10 iş 2 geciken']);
  assert.deepEqual(await p.locator('.gl-line.heads span').allInnerTexts(), ['Issue', 'Kişiler', 'Son tarih ↑', 'Kalan süre']);
  assert.equal(await p.locator('.gl-when').count(), 0, 'listede tarih gezintisi yoktur');
  // Satırın içi, ekrana geldikten bir kare sonra çizilir. Ondan önce yazısı boş okunur.
  const satir = async (iid: number) => { await otur(p); return (await p.locator(`[data-iid="${iid}"]`).innerText()).split('\n').filter(Boolean); };
  assert.deepEqual(await satir(47), ['#47', 'Ölçüm raporu', 'DK', 'Deniz', 'A', '@ahmet', '20 Ara 2026', '3 gün gecikti']);
  assert.deepEqual(await satir(71), ['#71', 'Akım sınırı', 'E', 'Eda', '22 Ara 2026', '1 gün gecikti']);
  assert.deepEqual(await satir(38), ['#38', 'Mesaj kontrolü', 'DK', '@deniz', '23 Ara 2026', 'Bugün']);
  assert.deepEqual(await satir(52), ['#52', 'Kart doğrulama', 'DK', 'Deniz', 'E', '@eda', '25 Ara 2026', '2 gün kaldı']);
  assert.deepEqual(await satir(2), ['#2', 'Arayüz taslağı', 'DK', '@deniz', 'A', '@ahmet', 'O', '@osman', '29 Ara 2026', '6 gün kaldı']);
  assert.deepEqual(await satir(75), ['#75', 'Hata kayıtları', 'Atanmamış', '30 Ara 2026', '7 gün kaldı']);

  // Tarihsizler sonda. Dönüm noktasının tarihi son tarih yerine geçmez.
  await p.getByLabel('Tarihsizleri göster').check();
  assert.deepEqual([await liste(p), await sayilar(p)], ['#47 #71 #38 #52 #49 #2 #75 #1 #56 #42 #61 #67', '12 iş 2 geciken']);
  assert.deepEqual((await satir(67)).slice(-2), ['Son tarih yok', '—']);
  await dugme(p, 'Ekip planı').click();
  assert.deepEqual((await cizelge(p)).map((x) => x[2]), ['#47 #38@ #52 #2@ #1 #56@ #61@', '#47@ #49 #2@ #61@', '#2@ #1@ #42 #67', '#71 #52@ #56', '#75'], 'tarihsiz iş de sayılınca Osman öne geçer');
  assert.equal((await cubuk(p, 67).innerText()).replace(/\s+/g, ' '), '#67 Deneme planı Son tarih yok');
  assert.equal(await cubuk(p, 67).locator('.gl-fill').count(), 0, 'uydurma çubuk çizilmez');
  await p.getByLabel('Tarihsizleri göster').uncheck();
  assert.equal(git.istekler.length, istek, 'süzgeçler sunucuya sormaz');
}, { boy: 780 });

await dene('çubuklar açılıştan son güne uzanır, çizelge yalnız kendisi kayar', async ({ p }) => {
  await baglan(p);
  await dugme(p, 'Planım').click();
  await dugme(p, '24 Aralık Perşembe').click();
  const secili = () => grup(p, 'day').locator('h3').innerText(), secim = await secili();
  await sekme(p);
  await dugme(p, 'Bana özel').click();
  // Açılış gününün başından son günün sonuna; gecikende bugünün sonuna kadar, gecikme son günden sonra başlar.
  assert.deepEqual([await yer(p, 47), await yer(p, 38), await yer(p, 52), await yer(p, 56), await yer(p, 71), await yer(p, 75)], [[0, 10, 7], [0, 10], [2, 12], [7, 19], [0, 10, 9], [5, 17]]);
  assert.deepEqual(await yer(p, 42), [2, 21], 'uzak son tarih sağda sürer');
  assert.match(await cubuk(p, 42).getAttribute('class') ?? '', /\bafter\b/);
  assert.match(await cubuk(p, 47).first().getAttribute('class') ?? '', /\bbefore\b/);
  const cizgi = await p.evaluate(() => {
    const g = document.querySelector('.gl-days')!.getBoundingClientRect(), r = document.querySelector('.now-line')!.getBoundingClientRect(), b = document.querySelector('.gl-body')!.getBoundingClientRect();
    return [Math.round((((r.left + r.right) / 2 - g.left) / g.width) * 210) / 10, r.height === b.height];
  });
  assert.deepEqual(cizgi, [9.5, true], 'bugün çizgisi bütün satırlardan geçer');
  const yazi = async (iid: number) => (await cubuk(p, iid).first().locator('.gl-due').innerText());
  assert.deepEqual([await yazi(47), await yazi(71), await yazi(38), await yazi(52), await yazi(42)], ['20 Ara · 3 gün gecikti', '22 Ara · 1 gün gecikti', '23 Ara · Bugün', '25 Ara · 2 gün kaldı', '9 Oca · 17 gün kaldı →']);
  const renk = (iid: number) => cubuk(p, iid).first().locator('.gl-fill').evaluate((x) => getComputedStyle(x).backgroundImage.match(/rgb\([^)]+\)/g)!.slice(0, 2).join(' '));
  assert.deepEqual([await renk(47), await renk(38), await renk(52)], ['rgb(220, 80, 70) rgb(197, 54, 44)', 'rgb(71, 131, 227) rgb(44, 101, 204)', 'rgb(71, 131, 227) rgb(44, 101, 204)']);

  // Kaydırmanın hiçbir türü sunucuya sormaz.
  const istek = git.istekler.length, basta = '14 Ara 2026 – 3 Oca 2027';
  await dugme(p, 'Önceki hafta').click();
  assert.equal(await aralik(p), '7 Ara – 27 Ara 2026');
  await p.keyboard.press('ArrowLeft');
  assert.equal(await aralik(p), '30 Kas – 20 Ara 2026');
  assert.deepEqual(await yer(p, 47), [3, 21, 21], '3 Aralık’taki açılış günü göründü');
  await p.keyboard.press('b');
  assert.equal(await aralik(p), basta);
  await p.keyboard.press('ArrowRight');
  assert.equal(await aralik(p), '21 Ara 2026 – 10 Oca 2027');
  assert.deepEqual(await yer(p, 42), [0, 20], 'uzak son tarih göründü');
  await dugme(p, 'Bugün').click();

  // Tekerlek günlerin üstünde yakınlaştırır, imlecin altındaki gün yerinde kalır. Geri çevrilince başlanan yere dönülür.
  const olcek = p.getByLabel('Ölçek'), gunler = (await p.locator('.gl-days').boundingBox())!, kaydi = () => p.evaluate(() => document.querySelector('.scroll')!.scrollTop);
  const bugunde = gunler.x + (gunler.width * 9.5) / 21, altinda = () => p.locator('.gl-cell').evaluateAll((l, x) => l.find((c) => { const r = c.getBoundingClientRect(); return x >= r.left && x < r.right; })!.getAttribute('title'), bugunde);
  const cevir = async (y: number) => { await p.mouse.wheel(0, y); await otur(p); return olcek.inputValue(); };
  await p.mouse.move(bugunde, gunler.y + 150);
  assert.deepEqual([await cevir(-300), await altinda(), await olcek.locator('option:checked').innerText()], ['13', '23 Aralık 2026', '13 gün']);
  assert.deepEqual([await cevir(300), await aralik(p)], ['21', basta]);
  assert.deepEqual([await cevir(400), await altinda()], ['38', '23 Aralık 2026']);
  // Uçlar bir hafta ile yirmi altı haftadır.
  assert.deepEqual([await cevir(-3000), await altinda(), await dugme(p, 'Yakınlaştır').isDisabled()], ['7', '23 Aralık 2026', true]);
  assert.deepEqual([await cevir(6000), await dugme(p, 'Uzaklaştır').isDisabled()], ['182', true]);
  await p.locator('.gl-days.month').waitFor();
  assert.equal(await kaydi(), 0, 'sayfa yerinde kaldı');
  // Düğmeler hazır ölçekler arasında gider.
  const basinca = async (ad: string) => { await dugme(p, ad).click(); return olcek.inputValue(); };
  assert.deepEqual([await basinca('Yakınlaştır'), await basinca('Yakınlaştır'), await basinca('Yakınlaştır'), await basinca('Uzaklaştır'), await basinca('Yakınlaştır'), await basinca('Yakınlaştır')], ['91', '56', '28', '56', '28', '21']);
  await dugme(p, 'Bugün').click();
  assert.equal(await aralik(p), basta);

  // Shift ile çizelge, kişilerin üstünde sayfa kayar.
  await p.mouse.move(bugunde, gunler.y + 150);
  await p.keyboard.down('Shift');
  await p.mouse.wheel(0, 200);
  await p.keyboard.up('Shift');
  await p.waitForFunction((x) => document.querySelector('.gl-when b')!.textContent !== x, basta);
  assert.deepEqual([await kaydi(), await olcek.inputValue()], [0, '21']);
  await dugme(p, 'Bugün').click();
  await p.mouse.move(gunler.x - 60, gunler.y + 150);
  await p.mouse.wheel(0, 60);
  await p.waitForFunction(() => document.querySelector('.scroll')!.scrollTop > 0);
  assert.equal(await aralik(p), basta);
  await p.evaluate(() => document.querySelector('.scroll')!.scrollTo(0, 0));

  // Tutup çekince çizelge gelir, işin üstünden tutulsa da. İş değişmez, ayrıntısı açılmaz.
  const gun = gunler.width / 21, once = await kayitlar(p);
  await surukle(p, p.locator('.gl-group.me .gl-lane'), gun * 3, { x: 40, y: 137 });
  assert.equal(await aralik(p), '11 Ara – 31 Ara 2026');
  await surukle(p, cubuk(p, 52).first(), gun * 4, { x: 80, y: 10 });
  assert.deepEqual([await aralik(p), await ayrinti(p).count()], ['7 Ara – 27 Ara 2026', 0]);
  // Aşağı yukarı çekince sayfa kayar.
  await surukle(p, cubuk(p, 52).first(), 4, { x: 80, y: 10 }, -50);
  assert.deepEqual([await aralik(p), await kaydi(), await ayrinti(p).count()], ['7 Ara – 27 Ara 2026', 50, 0]);
  await p.evaluate(() => document.querySelector('.scroll')!.scrollTo(0, 0));
  assert.deepEqual(await kayitlar(p), once);

  // Alttaki çubuk: klavyeyle, tutularak ve boş yerine basılarak.
  const ray = p.getByRole('scrollbar', { name: 'Zaman çizelgesi' });
  await ray.focus();
  await p.keyboard.press('Home');
  const bas = await aralik(p);
  await p.keyboard.press('End');
  assert.notEqual(await aralik(p), bas);
  assert.equal(await ray.getAttribute('aria-valuenow'), await ray.getAttribute('aria-valuemax'));
  // Görünmeyen işin numarası ve kalan süresi kenarda durur, basınca çizelge ona gider.
  const uzak = cubuk(p, 47).first();
  assert.match(await uzak.getAttribute('class') ?? '', /away left/);
  assert.equal((await uzak.innerText()).replace(/\s+/g, ' ').trim(), '#47 20 Ara · 3 gün gecikti');
  await uzak.click();
  assert.match(await cubuk(p, 47).first().getAttribute('class') ?? '', /\bbar\b/);
  const cizgide = (await ray.boundingBox())!;
  await p.mouse.click(cizgide.x + 5, cizgide.y + 4);
  assert.equal(await aralik(p), bas);
  await surukle(p, ray.locator('i'), 300, { x: 20, y: 4 });
  assert.notEqual(await aralik(p), bas);

  // Hazır ölçekler. Dört hafta da gün gün bölünür, gün sığmayınca başlık haftaya geçer.
  await dugme(p, 'Bugün').click();
  const araliklar: string[] = [];
  for (const [gunler, birim] of [['7', 'day'], ['14', 'day'], ['28', 'day'], ['56', 'week'], ['91', 'week'], ['21', 'day']] as const) {
    await olcek.selectOption(gunler);
    araliklar.push(await aralik(p));
    await p.locator(`.gl-days.${birim}`).waitFor();
    assert.deepEqual(await cizelge(p), EKIP, `${gunler} günde de aynı işler`);
  }
  assert.deepEqual(araliklar, ['21 Ara – 27 Ara 2026', '21 Ara 2026 – 3 Oca 2027', '14 Ara 2026 – 10 Oca 2027', '14 Ara 2026 – 7 Şub 2027', '14 Ara 2026 – 14 Mar 2027', basta]);
  assert.equal(git.istekler.length, istek, 'kaydırmak ve ölçek sunucuya sormaz');

  // Planım’da seçili gün yerinde kaldı.
  await dugme(p, 'Planım').click();
  assert.match(secim, /^Perşembe/);
  assert.equal(await secili(), secim);
}, { boy: 620 });

await dene('sığmayan ad çubukta kesilir, yanında S3 etiketi yazar; üzerine gelince tamamı ve ayrıntısı görünür', async ({ p }) => {
  const UZUN = 'Uzun kabloda paket kaybının yeniden üretilmesi ve kök nedeninin bulunması için ölçüm düzeninin hazırlanması ve raporlanması', isi = (iid: number) => git.isler.find((i) => i.iid === iid)!;
  Object.assign(isi(56), { title: UZUN, labels: ['S1_Donanım', 'S3_Yazılım_Geliştirme'] });
  Object.assign(isi(38), { labels: ['S3_Test'], created_at: '2026-12-16T12:00:00Z' });
  Object.assign(isi(71), { title: `${UZUN}, ikinci`, labels: [] });
  await baglan(p);
  await dugme(p, 'Bildirimi kapat').click();
  await sekme(p);
  await dugme(p, 'Bana özel').click();
  /** Yanında yazanlar ve adın çubuktaki hâli. */
  const bak = (iid: number) => cubuk(p, iid).first().evaluate((x) => {
    const ad = x.querySelector<HTMLElement>('.gl-name');
    return [ad ? (ad.scrollWidth > ad.clientWidth ? 'kesik' : 'tam') : 'yok', x.querySelector('.gl-kind')?.textContent ?? '', x.querySelector('.gl-due')?.textContent ?? ''];
  });
  await otur(p);
  assert.deepEqual([await bak(56), await bak(38), await bak(71)], [['kesik', 'Yazılım Geliştirme', '1 Oca · 9 gün kaldı'], ['tam', '', '23 Ara · Bugün'], ['kesik', '', '22 Ara · 1 gün gecikti']], 'etiketi olmayanın yanında yalnız kalan süre yazar');
  // Hiçbir ölçekte ad çubuğun, yandaki yazı da çizelgenin dışına çıkmaz.
  const olcek = p.getByLabel('Ölçek');
  for (const gun of ['7', '14', '28', '56', '91', '182']) {
    await (gun === '182' ? dugme(p, 'Uzaklaştır').click() : olcek.selectOption(gun));
    await otur(p);
    assert.equal(await olcek.inputValue(), gun);
    assert.deepEqual(await p.locator('.gl-job.bar').evaluateAll((l) => l.flatMap((x) => {
      const b = x.getBoundingClientRect(), g = document.querySelector('.gl-days')!.getBoundingClientRect(), ad = x.querySelector('.gl-name')?.getBoundingClientRect(), dis = x.querySelector('.gl-out')?.getBoundingClientRect();
      return [ad && (ad.left < b.left || ad.right > b.right) && 'ad', dis && (dis.left < g.left - 1 || dis.right > g.right + 1) && 'yan'].filter(Boolean).map((ne) => `${ne} ${(x as HTMLElement).dataset.iid}`);
    })), [], `${gun} gün`);
  }
  assert.deepEqual(await bak(38), ['yok', 'Test', '23 Ara · Bugün'], 'yarım yılda ada yer kalmaz, etiketi yazar');
  await olcek.selectOption('21');
  await otur(p);

  // Kutu imlecin üstünde açılır, işin çubuğunu ve alttaki satırları örtmez.
  const yeri = async () => (await kutu(p).boundingBox())!, satirlar = async () => (await kutu(p).innerText()).split('\n').map((x) => x.trim()).filter(Boolean);
  const uzerine = async (is: Locator, block: ScrollLogicalPosition) => {
    await is.evaluate((x, block) => x.scrollIntoView({ block }), block);
    await otur(p);
    await is.hover();
  };
  await uzerine(cubuk(p, 56, 'Eda'), 'center');
  assert.deepEqual(await satirlar(), [UZUN, '#56', '21 Ara 2026 – 1 Oca 2027', '9 gün kaldı', 'Atanan', 'Eda', 'Etiketlenen', 'Deniz Yılmaz Kara', 'S1_Donanım', 'S3_Yazılım_Geliştirme']);
  const ustte = await yeri(), cubugu = (await cubuk(p, 56, 'Eda').boundingBox())!;
  assert.ok(ustte.y + ustte.height <= cubugu.y + cubugu.height / 2, 'üstte');
  await cek(p, 'ekip-kutu');
  // Pencerenin kenarlarında içeride kalır, üstte yer yoksa alta geçer.
  const icerde = async (ad: string) => { const r = await yeri(), [w, h] = await p.evaluate(() => [innerWidth, innerHeight]); assert.ok(r.x >= 0 && r.y >= 0 && r.x + r.width <= w! && r.y + r.height <= h!, `${ad} ${JSON.stringify(r)}`); return r; };
  const sag = (await cubuk(p, 56, 'Eda').boundingBox())!;
  await p.mouse.move(sag.x + sag.width - 3, sag.y + 8);
  assert.ok((await icerde('sağda')).x < sag.x + sag.width - 3, 'sola kaydı');
  await uzerine(cubuk(p, 75), 'end');
  await icerde('altta');
  await uzerine(cubuk(p, 56, 'Deniz'), 'start');
  const enUstte = (await cubuk(p, 56, 'Deniz').boundingBox())!;
  assert.ok((await icerde('üstte')).y > enUstte.y + enUstte.height, 'alta geçti');
  // İmleç çizelgeden çıkınca ve ölçek değişince kapanır, basınca yerini ayrıntıya bırakır.
  await p.mouse.move(5, 5);
  assert.equal(await kutu(p).count(), 0);
  await p.evaluate(() => document.querySelector('.scroll')!.scrollTo(0, 0));
  await cubuk(p, 47).first().hover();
  assert.equal(await kutu(p).count(), 1);
  await p.mouse.wheel(0, -200);
  await otur(p);
  assert.equal(await kutu(p).count(), 0);
  await cubuk(p, 47).first().click();
  await ayrinti(p).waitFor();
  assert.equal(await kutu(p).count(), 0, 'aynı bilgi iki kez görünmez');
  await p.keyboard.press('Escape');
  await ayrinti(p).waitFor({ state: 'detached' });
  // Klavyeyle seçilen işte de çıkar, Esc yalnız onu kapatır.
  await p.mouse.move(5, 5);
  await cubuk(p, 47).first().focus();
  await p.keyboard.press('ArrowDown');
  assert.equal((await satirlar())[0], 'Mesaj kontrolü');
  await p.keyboard.press('Escape');
  assert.deepEqual([await kutu(p).count(), await odak(p), await dugme(p, 'GitLab').getAttribute('aria-current')], [0, '#38 Mesaj kontrolü, yalnız etiketlendi, 23 Ara, Bugün', 'page']);
}, { boy: 520 });

await dene('Kişiler ve Filtreler menüleri hemen uygulanır, açık kalır, iki görünümde de geçerlidir', async ({ p }) => {
  for (const [iid, labels] of [[47, ['ölçüm']], [49, ['ölçüm', 'kart']], [42, ['kart']]] as const) Object.assign(git.isler.find((i) => i.iid === iid)!, { labels: [...labels] });
  await baglan(p);
  await sekme(p);
  const menu = kisiler(p), isaretli = () => menu.locator('input:checked').count();
  await dugme(p, /^Kişiler/).click();
  assert.deepEqual(await menu.locator('.gl-pick .gl-about').allInnerTexts(), ['Deniz Yılmaz Kara\n@deniz', 'Ahmet\n@ahmet', 'Eda\n@eda', 'Osman\n@osman', 'Atanmamış']);
  assert.deepEqual([await menu.locator('.gl-me').innerText(), await isaretli()], ['Ben', 1]);
  await menu.getByText('@eda').click();
  assert.deepEqual([await menu.isVisible(), (await cizelge(p)).length, await isaretli()], [true, 2, 2]);
  await menu.locator('.gl-pick', { hasText: 'Atanmamış' }).click();
  assert.deepEqual((await cizelge(p)).map((x) => x[0]), ['Deniz Yılmaz Kara', 'Eda', 'Atanmamış']);
  await dugme(menu, 'Tümünü seç').click();
  assert.deepEqual([await cizelge(p), await isaretli()], [EKIP, 5]);
  // Boşlukla seçilir, oklarla gezilir; oklar çizelgeyi, Esc de sekmeyi değiştirmez.
  await menu.locator('input').first().focus();
  await p.keyboard.press('Space');
  await p.keyboard.press('ArrowDown');
  await p.keyboard.press('Space');
  assert.deepEqual((await cizelge(p)).map((x) => x[0]), ['Eda', 'Osman', 'Atanmamış']);
  assert.equal(await aralik(p), '14 Ara 2026 – 3 Oca 2027');
  await cek(p, 'ekip-kisiler');
  await p.keyboard.press('Escape');
  await menu.waitFor({ state: 'hidden' });
  assert.match(await odak(p), /^Kişiler/, 'odak düğmeye döndü');
  // Hiç kimse seçili değilse söylenir.
  await dugme(p, /^Kişiler/).click();
  for (const ad of ['Osman', 'Eda', 'Atanmamış']) await menu.locator('.gl-pick', { hasText: ad }).click();
  await p.keyboard.press('Escape');
  await p.getByRole('heading', { name: 'Kimse seçili değil' }).waitFor();
  await dugme(p, 'Tümünü seç').click();
  assert.deepEqual(await cizelge(p), EKIP);

  const suz = p.getByRole('dialog', { name: 'Filtreler' });
  await dugme(p, 'Filtreler').click();
  await suz.getByLabel('Numara ya da başlık').fill('#47');
  assert.deepEqual((await cizelge(p)).filter((x) => x[2]), [['Ahmet', '1 iş, 1 geciken', '#47@'], ['Deniz Yılmaz Kara', '1 iş, 1 geciken', '#47']], 'sıra süzgeçten geçen işlere göredir');
  assert.equal(await sayilar(p), '1 farklı iş 1 geciken');
  // Alana yazılan kısayol harfleri ve oklar ekranı değiştirmez.
  await suz.getByLabel('Numara ya da başlık').fill('');
  await p.keyboard.type('b1');
  await p.keyboard.press('ArrowLeft');
  assert.deepEqual([await suz.getByLabel('Numara ya da başlık').inputValue(), await dugme(p, 'GitLab').getAttribute('aria-current')], ['b1', 'page']);
  await p.getByRole('heading', { name: 'Filtrelere uyan iş yok' }).waitFor();
  await suz.getByLabel('Numara ya da başlık').fill('KONTROLÜ');
  await p.keyboard.press('Escape');
  assert.equal(await dugme(p, 'Filtreler (1)').count(), 1);
  await dugme(p, 'Tüm işler').click();
  assert.equal(await liste(p), '#38 #49', 'arama listede de geçerli');
  await dugme(p, 'Filtreler (1)').click();
  await suz.getByLabel('Numara ya da başlık').fill('');
  await suz.getByLabel('GitLab etiketi').selectOption('ölçüm');
  assert.equal(await liste(p), '#47 #49');
  await suz.getByLabel('Yalnız gecikenler').check();
  assert.equal(await liste(p), '#47');
  await p.keyboard.press('Escape');
  await sec(p, 'Ahmet', 'Osman');
  await dugme(p, 'Filtreler (2)').click();
  await dugme(suz, 'Temizle').click();
  await p.keyboard.press('Escape');
  assert.deepEqual([await liste(p), await etiket(p, /^Kişiler/)], ['#47 #49 #2 #1 #42', 'Kişiler (2)'], 'kişi seçimine dokunmaz, öbür ilgili kişiler de okunur');
  await otur(p);
  assert.match(await p.locator('[data-iid="47"]').innerText(), /Deniz[\s\S]*@ahmet/);
});

await dene('Kişi sırası ve etiketlenenler Filtreler’dedir, iki görünümde ve sayılarda aynı kurala uyar, yeniden açılınca durur', async (u) => {
  const suz = () => u.p.getByRole('dialog', { name: 'Filtreler' }), kimler = async () => (await cizelge(u.p)).map((x) => x[0]);
  const menude = async () => { await dugme(u.p, /^Kişiler/).click(); const l = await kisiler(u.p).locator('.gl-pick .gl-about b').allInnerTexts(); await u.p.keyboard.press('Escape'); return l; };
  const suzgecte = async (ne: () => Promise<unknown>) => { await dugme(u.p, 'Filtreler').click(); await ne(); await u.p.keyboard.press('Escape'); };
  // Kullanıcının işi az olsun ki kendiliğinden öne gelmediği görünsün: yalnız bir işe atanmış, birinde anılmıştır.
  await baglan(u.p);
  const istek = git.istekler.length;
  await sekme(u.p);
  await dugme(u.p, 'Bana özel').click();
  const COK = ['Ahmet', 'Eda', 'Osman', 'Deniz Yılmaz Kara', 'Atanmamış'];
  assert.deepEqual([await kimler(), await menude()], [COK, COK]);
  await dugme(u.p, 'Filtreler').click();
  assert.deepEqual([await suz().getByLabel('Kişi sırası').locator('option').allInnerTexts(), await suz().getByLabel('Kişi sırası').inputValue(), await suz().getByLabel('@etiketlenenleri dahil et').isChecked()], [['En çok işi olan', 'Ada göre', 'Önce ben'], 'most', true]);
  await cek(u.p, 'ekip-filtreler');
  await u.p.keyboard.press('Escape');
  await suzgecte(() => suz().getByLabel('Kişi sırası').selectOption({ label: 'Ada göre' }));
  assert.deepEqual([await kimler(), await menude()], [['Ahmet', 'Deniz Yılmaz Kara', 'Eda', 'Osman', 'Atanmamış'], ['Ahmet', 'Deniz Yılmaz Kara', 'Eda', 'Osman', 'Atanmamış']]);
  await suzgecte(() => suz().getByLabel('Kişi sırası').selectOption({ label: 'Önce ben' }));
  const BEN = ['Deniz Yılmaz Kara', 'Ahmet', 'Eda', 'Osman', 'Atanmamış'];
  assert.deepEqual([await kimler(), await menude()], [BEN, BEN]);
  // Seçim değişince ne menüdeki sıra oynar ne de Önce ben kullanıcıyı seçime ekler.
  await sec(u.p, 'Osman', 'Ahmet');
  assert.deepEqual([await kimler(), await menude(), await dugme(u.p, 'Bana özel').getAttribute('aria-pressed')], [['Ahmet', 'Osman'], BEN, 'false']);
  await dugme(u.p, 'Tüm işler').click();
  assert.equal(await liste(u.p), '#11 #12 #14 #17', 'liste son tarih sırasında kalır');
  await dugme(u.p, 'Ekip planı').click();
  await herkes(u.p);

  // Etiketlenenler kapanınca iş gerçek sahibinde kalır, sahipsiz iş Atanmamış’a geçer. Sayı düğmede görünmez, Temizle ona dokunmaz.
  assert.deepEqual([await sayilar(u.p), (await cizelge(u.p)).at(0), (await cizelge(u.p)).at(-1)], ['8 farklı iş', ['Deniz Yılmaz Kara', '2 iş', '#16 #17@'], ['Atanmamış', '1 iş', '#18']]);
  await suzgecte(async () => { await suz().getByLabel('@etiketlenenleri dahil et').uncheck(); assert.ok(await dugme(suz(), 'Temizle').isDisabled()); });
  assert.deepEqual(await cizelge(u.p), [['Deniz Yılmaz Kara', '1 iş', '#16'], ['Eda', '2 iş', '#13 #15'], ['Ahmet', '1 iş', '#11'], ['Osman', '1 iş', '#12'], ['Atanmamış', '3 iş', '#14 #17 #18']]);
  assert.deepEqual([await sayilar(u.p), await u.p.locator('.gl-legend li').allInnerTexts()], ['8 farklı iş', ['Devam ediyor', 'Geciken', 'Gecikme süresi', 'Bugün']]);
  await dugme(u.p, 'Tüm işler').click();
  await otur(u.p);
  assert.deepEqual((await u.p.locator('[data-iid="17"]').innerText()).split('\n').filter(Boolean).slice(0, 3), ['#17', 'Ortak iş', 'Atanmamış']);
  await dugme(u.p, 'Bana özel').click();
  assert.deepEqual([await liste(u.p), await sayilar(u.p)], ['#16', '1 iş']);
  // Seçiliyken işi kalmayan kişi menüde durur ve seçimden çıkarılır.
  await dugme(u.p, 'Ekip planı').click();
  git.isler.find((i) => i.iid === 16)!.assignees = [];
  git.isler.find((i) => i.iid === 16)!.updated_at = '2026-12-23T06:48:00Z';
  await yenile(u.p);
  assert.deepEqual(await cizelge(u.p), [['Deniz Yılmaz Kara', '0 iş', '']]);
  await dugme(u.p, 'Tüm işler').click();
  await u.p.getByText('Sana atanan açık iş bulunmadı.').waitFor();
  await dugme(u.p, /^Kişiler/).click();
  await kisiler(u.p).locator('.gl-pick', { hasText: 'Eda' }).click();
  await kisiler(u.p).locator('.gl-pick', { hasText: 'Deniz' }).click();
  await u.p.keyboard.press('Escape');
  await dugme(u.p, 'Ekip planı').click();
  assert.deepEqual(await kimler(), ['Eda']);
  assert.ok(git.istekler.slice(istek).every((x) => !/assignee|scope=assigned/.test(x.yol)), 'süzgeç kişisel okumayı başlatmaz');

  // Tercihler programla birlikte kapanmaz; arama gibi geçici süzgeçler kapanır.
  await yeniden(u);
  await sekme(u.p);
  await dugme(u.p, 'Filtreler').click();
  assert.deepEqual([await suz().getByLabel('Kişi sırası').inputValue(), await suz().getByLabel('@etiketlenenleri dahil et').isChecked()], ['me', false]);
  await u.p.keyboard.press('Escape');
  assert.deepEqual(await kimler(), ['Eda']);
}, {
  isler: [
    ornekIs(11, 'Ahmet’in işi', '2026-12-14', '2026-12-24', [ahmet]), ornekIs(12, 'Osman’ın işi', '2026-12-14', '2026-12-25', [osman], '@ahmet bakacak'),
    ornekIs(13, 'Eda’nın işi', '2026-12-14', '2026-12-26', [eda]), ornekIs(14, 'Sahipsiz ortak iş', '2026-12-14', '2026-12-27', [], '@ahmet ve @osman'),
    ornekIs(15, 'Eda’nın öbür işi', '2026-12-14', '2026-12-28', [eda]), ornekIs(16, 'Deniz’in işi', '2026-12-14', '2026-12-29', [deniz]),
    ornekIs(17, 'Ortak iş', '2026-12-14', '2026-12-30', [], '@deniz @ahmet @osman @eda'), ornekIs(18, 'Kimsenin işi', '2026-12-14', '2026-12-31', []),
  ],
});

await dene('işi olmayan üye menüde ve çizelgede yoktur, yorumda anılınca gelir, seçilmişse işi bitince de durur', async ({ p }) => {
  git.uyeler = [...uyeler, ...['Selin', 'Can', 'Naz', 'Efe', 'Ada', 'Ege'].map((name, i): OrnekKisi => ({ id: 105 + i, username: name.toLowerCase(), name, avatar_url: null }))];
  await baglan(p);
  await sekme(p);
  await dugme(p, 'Bana özel').click();
  const menu = kisiler(p), adlar = () => menu.locator('.gl-pick .gl-about b').allInnerTexts(), ac = () => dugme(p, /^Kişiler/).click();
  const DORT = ['Deniz Yılmaz Kara', 'Ahmet', 'Eda', 'Osman', 'Atanmamış'];
  await ac();
  assert.deepEqual([await adlar(), await menu.locator('input:not([type=checkbox])').count(), await cizelge(p)], [DORT, 0, EKIP], 'on üyeden dördünün işi var');
  await p.keyboard.press('Escape');

  const oneriler = Object.keys((await kayitlar(p)).suggestions), konu = git.isler.find((i) => i.iid === 42)!;
  const degistir = (saat: string, ek: object) => Object.assign(konu, ekipIsi(git, { ...(konu as any), updated_at: `2026-12-23T${saat}:00Z`, ...ek }));
  git.yorumlar[42] = [{ id: 900, system: false, body: '@selin bakabilir misin?' }];
  degistir('06:30', {});
  await yenile(p);
  assert.deepEqual(await cizelge(p), [...EKIP.slice(0, 4), ['Selin', '1 iş', '#42@'], EKIP[4]], 'en az işi olan en sonda');
  await sec(p, 'Eda', 'Selin');
  assert.deepEqual((await cizelge(p)).map((x) => x[0]), ['Eda', 'Selin']);

  // İşi kapanınca seçim durur, boş satırla görünür ve menüden çıkarılabilir.
  degistir('06:40', { state: 'closed' });
  await yenile(p);
  assert.deepEqual([(await cizelge(p)).at(-1), await etiket(p, /^Kişiler/)], [['Selin', '0 iş', ''], 'Kişiler (2)']);
  await ac();
  assert.deepEqual(await adlar(), [...DORT.slice(0, 4), 'Selin', 'Atanmamış']);
  const selin = menu.locator('.gl-pick', { hasText: 'Selin' });
  await selin.click();
  assert.deepEqual([(await cizelge(p)).map((x) => x[0]), await selin.locator('input').isChecked()], [['Eda'], false]);
  await selin.click();
  assert.deepEqual((await cizelge(p)).map((x) => x[0]), ['Eda', 'Selin'], 'menü kapanmadan geri seçilebilir');
  await selin.click();
  await p.keyboard.press('Escape');
  await menu.waitFor({ state: 'hidden' });
  await ac();
  assert.deepEqual(await adlar(), DORT);
  await p.keyboard.press('Escape');
  assert.deepEqual(Object.keys((await kayitlar(p)).suggestions), oneriler, 'ekipten kişisel öneri üretilmez');
});

await dene('ayrıntı klavyeyle ve fareyle açılır, yalnız okunur; kişi satırı daralır', async ({ p, app }) => {
  await app.evaluate(({ shell }) => {
    shell.openExternal = async (url) => void ((globalThis as { acilan?: string }).acilan = url);
  });
  await baglan(p);
  await sekme(p);
  await dugme(p, 'Bana özel').click();
  await cubuk(p, 47).first().focus();
  assert.equal(await odak(p), '#47 Ölçüm raporu, 20 Ara, 3 gün gecikti');
  await p.keyboard.press('ArrowDown');
  assert.equal(await odak(p), '#38 Mesaj kontrolü, yalnız etiketlendi, 23 Ara, Bugün');
  await p.keyboard.press('ArrowUp');
  await p.keyboard.press('Enter');
  const kart = ayrinti(p);
  assert.deepEqual((await kart.innerText()).split('\n').filter(Boolean), [
    '#47', 'Ölçüm raporu', 'Açıldığı gün', '3 Aralık 2026, Perşembe', 'Son tarih', '20 Aralık 2026, Pazar', '3 gün gecikti', 'Atanan', 'DK', 'Deniz Yılmaz Kara@deniz', 'Etiketlenen', 'A', 'Ahmet@ahmet', 'GitLab’da aç',
  ]);
  assert.deepEqual((await kart.locator('button').allInnerTexts()).map((x) => x.trim()), ['', 'GitLab’da aç'], 'kapatmaktan ve bağlantıdan başka düğme yok');
  assert.equal(await kart.locator('input,select,textarea').count(), 0);
  await dugme(kart, 'GitLab’da aç').click();
  assert.equal(await app.evaluate(() => (globalThis as { acilan?: string }).acilan), `${git.url}/ekip/isler/-/issues/47`);
  await p.keyboard.press('Escape');
  await kart.waitFor({ state: 'detached' });
  assert.equal(await odak(p), '#47 Ölçüm raporu, 20 Ara, 3 gün gecikti', 'odak çubuğa döndü');

  // Fareyle basılan işin hemen altında açılır, başka işe basınca ona geçer, dışarı basınca kapanır.
  await cubuk(p, 52).first().click();
  const [k, c] = [(await kart.boundingBox())!, (await cubuk(p, 52).first().boundingBox())!];
  assert.ok(k.y > c.y + c.height && k.y < c.y + c.height + 14, `kutu ${k.y}, çubuk ${c.y + c.height}`);
  await cek(p, 'ekip-ayrinti');
  await cubuk(p, 47).first().click();
  await kart.getByRole('heading', { name: 'Ölçüm raporu' }).waitFor();
  await p.locator('.gl-legend').click();
  await kart.waitFor({ state: 'detached' });
  await cubuk(p, 47).first().click();
  await kart.waitFor();
  await cubuk(p, 47).first().click();
  await kart.waitFor({ state: 'detached' });
  // Tarihsiz ve listedeki işte de aynı kutu.
  await p.getByLabel('Tarihsizleri göster').check();
  await cubuk(p, 67).click();
  await kart.getByText('Son tarih yok').waitFor();
  await p.keyboard.press('Escape');
  await dugme(p, 'Tüm işler').click();
  await p.locator('[data-iid="75"]').click({ position: { x: 900, y: 20 } });
  await kart.getByText('Kimseye atanmamış').waitFor();
  await p.keyboard.press('Escape');
  await dugme(p, 'Ekip planı').click();

  const ben = p.locator('.gl-group.me'), ok = dugme(ben, /işleri/);
  assert.equal(await ok.getAttribute('aria-expanded'), 'true');
  await ok.click();
  assert.deepEqual([await ok.getAttribute('aria-expanded'), await ben.locator('.gl-job').count(), (await ben.boundingBox())!.height < 80], ['false', 0, true]);
  assert.match(await ben.innerText(), /Deniz Yılmaz Kara[\s\S]*7 iş[\s\S]*1 geciken/, 'daralınca ad ve sayılar kalır');
  await ok.focus();
  await p.keyboard.press('Enter');
  assert.equal(await ben.locator('.gl-job').count(), 7);
});

await git.kapat();
