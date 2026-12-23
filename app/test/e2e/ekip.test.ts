// GitLab sekmesi: Ekip planı ve Tüm işler. Beklenen değerler elle yazılıdır; bugün 23 Aralık 2026 Çarşamba, kullanıcı Deniz’dir.
import assert from 'node:assert/strict';
import type { Locator, Page } from 'playwright-core';
import { dugme, grup, kayitlar } from './yardim.ts';
import { ayrinti, baglan, cek, cizelge, cubuk, dene, git, herkes, kisiler, liste, sayilar, sec, sekme } from './ekip-yardim.ts';

const EKIP = [
  ['Deniz Yılmaz Kara', '6 iş, 1 geciken', '#47 #38@ #52 #2@ #1 #56@'], ['Ahmet', '3 iş, 1 geciken', '#47@ #49 #2@'],
  ['Osman', '3 iş', '#2@ #1@ #42'], ['Eda', '3 iş, 1 geciken', '#71 #52@ #56'], ['Atanmamış', '1 iş', '#75'],
];
const aralik = (p: Page) => p.locator('.gl-when b').innerText();
const etiket = async (p: Page, ad: RegExp) => (await dugme(p, ad).innerText()).trim();
const tarihsiz = (p: Page) => p.locator('.gl-pickers .gl-check').innerText();
const odak = (p: Page) => p.evaluate(() => { const x = document.activeElement as HTMLElement; return x.ariaLabel ?? x.textContent!.trim(); });
/** Çubuğun başı, sonu ve gecikmenin başladığı yer; sol kenardan gün olarak. */
const yer = (p: Page, iid: number, ad?: string, gun = 21) => cubuk(p, iid, ad).first().evaluate((x, n) => {
  const g = document.querySelector('.gl-days')!.getBoundingClientRect(), r = x.getBoundingClientRect(), lag = x.querySelector('.gl-lag')?.getBoundingClientRect();
  return [r.left, r.right, ...(lag ? [lag.left] : [])].map((px) => Math.round(((px - g.left) / g.width) * n * 10) / 10);
}, gun);
async function surukle(p: Page, kutu: Locator, dx: number, nereden: { x: number; y: number }) {
  const r = (await kutu.boundingBox())!;
  await p.mouse.move(r.x + nereden.x, r.y + nereden.y);
  await p.mouse.down();
  await p.mouse.move(r.x + nereden.x + dx / 2, r.y + nereden.y, { steps: 4 });
  await p.mouse.move(r.x + nereden.x + dx, r.y + nereden.y, { steps: 4 });
  await p.mouse.up();
}

await dene('iki görünüm aynı işleri doğru sırada, sayıda ve kişide gösterir', async ({ p }) => {
  await baglan(p);
  await dugme(p, 'Planım').click();
  await p.keyboard.press('5');
  await p.locator('.gl-plan').waitFor();
  assert.deepEqual(await p.locator('.navs button').allInnerTexts(), ['Planım', 'Projeler', 'Takvim', 'Çalışma Günlüğü', 'GitLab']);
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
  const satir = async (iid: number) => (await p.locator(`[data-iid="${iid}"]`).innerText()).split('\n').filter(Boolean);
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
  assert.deepEqual((await cizelge(p)).map((x) => x[2]), ['#47 #38@ #52 #2@ #1 #56@ #61@', '#47@ #49 #2@ #61@', '#2@ #1@ #42 #67', '#71 #52@ #56', '#75']);
  assert.equal((await cubuk(p, 67).innerText()).replace(/\s+/g, ' '), '#67 Deneme planı Son tarih yok');
  assert.equal(await cubuk(p, 67).locator('.gl-fill').count(), 0, 'uydurma çubuk çizilmez');
  await p.getByLabel('Tarihsizleri göster').uncheck();
  assert.equal(git.istekler.length, istek, 'süzgeçler sunucuya sormaz');
}, { boy: 1120 });

await dene('çubuklar açılıştan son güne uzanır, çizelge yalnız kendisi kayar', async ({ p }) => {
  await baglan(p);
  await dugme(p, 'Planım').click();
  await dugme(p, '24 Aralık Perşembe').click();
  const secili = () => grup(p, 'day').locator('h3').innerText(), secim = await secili();
  await sekme(p);
  await dugme(p, 'Bana özel').click();
  // Açılışın ortasından son günün ortasına; gecikende bugüne kadar, gecikme son günden başlar.
  assert.deepEqual([await yer(p, 47), await yer(p, 38), await yer(p, 52), await yer(p, 56), await yer(p, 71), await yer(p, 75)], [[0, 9.5, 6.5], [0, 9.5], [2.5, 11.5], [7.5, 18.5], [0, 9.5, 8.5], [5.5, 16.5]]);
  assert.deepEqual(await yer(p, 42), [2.5, 21], 'uzak son tarih sağda sürer');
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
  assert.deepEqual([await renk(47), await renk(38), await renk(52)], ['rgb(240, 87, 74) rgb(214, 58, 47)', 'rgb(79, 143, 247) rgb(47, 111, 224)', 'rgb(79, 143, 247) rgb(47, 111, 224)']);

  // Kaydırmanın hiçbir türü sunucuya sormaz.
  const istek = git.istekler.length, basta = '14 Ara 2026 – 3 Oca 2027';
  await dugme(p, 'Önceki hafta').click();
  assert.equal(await aralik(p), '7 Ara – 27 Ara 2026');
  await p.keyboard.press('ArrowLeft');
  assert.equal(await aralik(p), '30 Kas – 20 Ara 2026');
  assert.deepEqual(await yer(p, 47), [3.5, 21, 20.5], '3 Aralık’taki açılış günü göründü');
  await p.keyboard.press('b');
  assert.equal(await aralik(p), basta);
  await p.keyboard.press('ArrowRight');
  assert.equal(await aralik(p), '21 Ara 2026 – 10 Oca 2027');
  assert.deepEqual(await yer(p, 42), [0, 19.5], 'uzak son tarih göründü');
  await dugme(p, 'Bugün').click();

  // Shift ve tekerlek yana, tek başına tekerlek aşağı kaydırır.
  const grid = (await p.locator('.gl-body').boundingBox())!, kaydi = () => p.evaluate(() => document.querySelector('.scroll')!.scrollTop);
  await p.mouse.move(grid.x + 700, grid.y + 200);
  await p.keyboard.down('Shift');
  await p.mouse.wheel(0, 200);
  await p.keyboard.up('Shift');
  await p.waitForFunction((x) => document.querySelector('.gl-when b')!.textContent !== x, basta);
  assert.equal(await kaydi(), 0);
  await p.mouse.wheel(0, 120);
  await p.waitForFunction(() => document.querySelector('.scroll')!.scrollTop > 0);
  await dugme(p, 'Bugün').click();
  await p.evaluate(() => document.querySelector('.scroll')!.scrollTo(0, 0));

  // Boş yerden tutulan çizelge gelir. Çubuğu sürüklemek ne çizelgeyi ne işi değiştirir, ayrıntıyı da açmaz.
  const gun = (await p.locator('.gl-days').boundingBox())!.width / 21;
  await surukle(p, p.locator('.gl-group.me .gl-lane'), gun * 3, { x: 40, y: 110 });
  assert.equal(await aralik(p), '11 Ara – 31 Ara 2026');
  const once = await kayitlar(p);
  await surukle(p, cubuk(p, 52).first(), gun * 4, { x: 80, y: 15 });
  assert.deepEqual([await aralik(p), await ayrinti(p).count()], ['11 Ara – 31 Ara 2026', 0]);
  assert.deepEqual(await kayitlar(p), once);

  // Alttaki çubuk: klavyeyle, tutularak ve boş yerine basılarak.
  const ray = p.getByRole('scrollbar', { name: 'Zaman çizelgesi' });
  await ray.focus();
  await p.keyboard.press('Home');
  const bas = await aralik(p);
  await p.keyboard.press('End');
  assert.notEqual(await aralik(p), bas);
  assert.equal(await ray.getAttribute('aria-valuenow'), await ray.getAttribute('aria-valuemax'));
  // Görünmeyen işin adı kenarda durur, basınca çizelge ona gider.
  const uzak = cubuk(p, 47).first();
  assert.match(await uzak.getAttribute('class') ?? '', /away left/);
  assert.match(await uzak.innerText(), /Ölçüm raporu/);
  await uzak.click();
  assert.match(await cubuk(p, 47).first().getAttribute('class') ?? '', /\bbar\b/);
  const kutu = (await ray.boundingBox())!;
  await p.mouse.click(kutu.x + 5, kutu.y + 4);
  assert.equal(await aralik(p), bas);
  await surukle(p, ray.locator('i'), 300, { x: 20, y: 4 });
  assert.notEqual(await aralik(p), bas);

  // Ölçekler. Gün sığmayınca başlık haftaya geçer.
  await dugme(p, 'Bugün').click();
  const olcek = p.getByLabel('Ölçek'), araliklar: string[] = [];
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
});

await dene('Kişiler ve Filtreler menüleri hemen uygulanır, açık kalır, iki görünümde de geçerlidir', async ({ p }) => {
  for (const [iid, labels] of [[47, ['ölçüm']], [49, ['ölçüm', 'kart']], [42, ['kart']]] as const) Object.assign(git.isler.find((i) => i.iid === iid)!, { labels: [...labels] });
  await baglan(p);
  await sekme(p);
  const menu = kisiler(p), isaretli = () => menu.locator('input:checked').count();
  await dugme(p, /^Kişiler/).click();
  assert.deepEqual(await menu.locator('.gl-pick .gl-about').allInnerTexts(), ['Deniz Yılmaz Kara\n@deniz', 'Ahmet\n@ahmet', 'Osman\n@osman', 'Eda\n@eda', 'Atanmamış']);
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
  assert.deepEqual((await cizelge(p)).map((x) => x[0]), ['Osman', 'Eda', 'Atanmamış']);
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
  assert.deepEqual((await cizelge(p)).filter((x) => x[2]), [['Deniz Yılmaz Kara', '1 iş, 1 geciken', '#47'], ['Ahmet', '1 iş, 1 geciken', '#47@']]);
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
  assert.match(await p.locator('[data-iid="47"]').innerText(), /Deniz[\s\S]*@ahmet/);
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
  await p.locator('[data-iid="75"]').click({ position: { x: 900, y: 30 } });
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
