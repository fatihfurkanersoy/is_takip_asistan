// Kabul senaryolarında geçmeyen ekran davranışları: sürükleme, sağ tık, arama ve bildirimler.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Locator, Page } from 'playwright-core';
import { ac, bitir, boyut, buyudu, cagir, dugme, grup, komut, otur, satir, satirlar, sayi, type Uygulama } from './yardim.ts';

const dene = (ad: string, is: (u: Uygulama) => Promise<void>) =>
  test(ad, async () => {
    const u = await ac();
    try {
      await is(u);
      assert.deepEqual(u.hatalar, []);
    } finally {
      await u.kapat();
    }
  });
const TEST = '40 A koruma testini yap';
/** Fareyle basılı tutup götürür. Takvimde tarayıcının sürükle bırakı değil, kendi hareketimiz var. */
async function cek(p: Page, kutu: Locator, dx: number, dy: number, nereden: { x: number; y: number }) {
  const r = (await kutu.boundingBox())!, x = r.x + nereden.x, y = r.y + nereden.y;
  await p.mouse.move(x, y);
  await p.mouse.down();
  await p.mouse.move(x + dx / 2, y + dy / 2, { steps: 4 });
  await p.mouse.move(x + dx, y + dy, { steps: 4 });
  await p.mouse.up();
}

/** Üst çubuğun sığmadığı yer: pencere düğmelerine, menüye ya da pencerenin kenarına değen genişlikler. */
const sigmayan = (p: Page) => p.evaluate(() => {
  const r = (s: string) => document.querySelector(s)!.getBoundingClientRect(), olcek = document.createElement('i');
  olcek.style.cssText = 'position:fixed;top:0;left:env(titlebar-area-x,0px);width:env(titlebar-area-width,100vw);height:1px';
  document.body.append(olcek);
  const bos = olcek.getBoundingClientRect().right, menu = r('.navs'), sag = r('.actions'), sol = Math.abs(menu.top - sag.top) < 30 ? menu : r('.brand');
  olcek.remove();
  return [r('.addnew').right > bos - 4 && 'pencere düğmeleri', sol.right > sag.left - 8 && 'soldaki', menu.right > innerWidth && 'kenar'].filter(Boolean);
});
dene('üst çubuk her genişlikte pencere düğmelerinin soluna sığar', async (u) => {
  const { app, p } = u, kotu: string[] = [];
  // Yazı küçüldükçe pencere düğmeleri daha çok yer tutar. En geniş yazı tipi Inter’dir.
  for (const [yazi, fontId] of [[90, 'inter'], [110, 'dm-sans']] as const) {
    await cagir(p, 'settings', { textSize: yazi, fontId });
    await buyudu(u, p, yazi);
    for (const en of [420, 500, 591, 640, 760, 905, 960, 1000, 1001, 1056, 1100, 1160, 1161, 1200, 1220, 1221, 1240, 1300, 1360, 1361, 1440]) {
      await boyut(app, en, 700);
      await otur(p);
      const x = await sigmayan(p);
      if (x.length) kotu.push(`%${yazi} ${en}: ${x.join(', ')}`);
    }
  }
  assert.deepEqual(kotu, []);
});

dene('iş sürüklenerek güne alınır, başka güne ve haftaya taşınır', async ({ p }) => {
  await satir(p, TEST).dragTo(satirlar(p, 'day').nth(1));
  await satirlar(p, 'day').nth(3).waitFor();
  assert.match((await satirlar(p, 'day').nth(1).textContent())!, /40 A koruma/, 'bırakıldığı satırın önüne girer');
  await satir(p, TEST).dragTo(p.locator('.agenda .day').nth(3));
  await grup(p, 'pool').getByText(TEST).waitFor();
  assert.match((await satir(p, TEST).textContent())!, /Per/);
  await satir(p, TEST).dragTo(dugme(p, 'Sonraki hafta'));
  await satir(p, TEST).waitFor({ state: 'detached' });
  assert.deepEqual(await sayi(p), [3, 2]);
  await dugme(p, 'Sonraki hafta').click();
  await satir(p, TEST).waitFor();
});

dene('sağ tık seçenekleri aynı işi yapar, Esc menüyü kapatır', async ({ p }) => {
  await satir(p, TEST).click({ button: 'right' });
  await p.keyboard.press('Escape');
  assert.equal(await p.getByRole('menu').count(), 0);
  await satir(p, TEST).click({ button: 'right' });
  await p.getByRole('menuitem', { name: 'Gelecek haftaya bırak' }).click();
  await satir(p, TEST).waitFor({ state: 'detached' });
  await p.keyboard.press('Control+z');
  await satir(p, TEST).waitFor();
  await satir(p, TEST).click({ button: 'right' });
  await p.getByRole('menuitem', { name: 'Düzenle' }).click();
  await p.getByLabel('Başlık', { exact: true }).fill('50 A koruma testini yap');
  await p.keyboard.press('Enter');
  await satir(p, '50 A koruma testini yap').waitFor();
});

dene('takvim aylık açılır, aydan güne ve haftaya geçilir, seçilen görünüm durur', async ({ p }) => {
  const takvim = dugme(p, 'Takvim').first(), basili = () => p.locator('.views [aria-pressed=true]').innerText(), baslik = () => p.locator('.calhead h1').innerText();
  await takvim.click();
  assert.deepEqual([await basili(), await baslik(), await p.locator('.monthday').count()], ['Ay', 'Aralık 2026', 35]);
  await dugme(p, 'Sonraki ay').click();
  assert.equal(await baslik(), 'Ocak 2027');
  await dugme(p, 'Bugün').click();
  await p.keyboard.press('ArrowRight');
  assert.equal(await p.locator('.monthday.on .daynum').innerText(), '22');
  // Güne basınca ay yerinde kalır, alttaki panel o güne geçer. Hafta düğmesi seçili günün haftasını açar.
  await dugme(p, '31 Aralık Perşembe').click();
  assert.deepEqual([await basili(), await baslik(), await p.locator('.daypanel h2').innerText()], ['Ay', 'Aralık 2026', '31 Aralık Perşembe']);
  await dugme(p, 'Hafta').click();
  assert.deepEqual([await basili(), await baslik()], ['Hafta', '28 Aralık – 3 Ocak']);
  assert.equal(await p.locator('.calendar .day[aria-pressed=true]').getAttribute('aria-label'), '31 Aralık');
  await dugme(p, 'Planım').click();
  await takvim.click();
  assert.equal(await basili(), 'Hafta', 'başka ekrana gidip dönünce');
  await dugme(p, 'Ay').click();
  assert.equal(await baslik(), 'Aralık 2026');
  await dugme(p, 'Hafta').click();
  // Kayıtların kendisi değişince ekranlar da baştan başlar.
  await dugme(p, 'Kendi kayıtlarıma dön').click();
  await p.locator('.demobar').waitFor({ state: 'detached' });
  await takvim.click();
  assert.equal(await basili(), 'Ay');
});

dene('ay görünümünde görev kendi gününde durur, ayın listelerine girmez; GitLab yokken nedeni yazar', async ({ p }) => {
  for (const [title, due] of [['Kalibrasyon raporu', '2027-01-05'], ['Ay sonu dökümü', '2027-01-31'], ['Şubat işi', '2027-02-01'], ['Biten iş', '2027-01-10']] as const) {
    const id = await komut(p, { type: 'task.add', title, projectId: null, week: null, due });
    if (title === 'Biten iş') await komut(p, { type: 'task.done', id, done: true });
  }
  /** Ayın altındaki iki liste ile seçili günün teslimleri, ardından ayın hücrelerindeki teslimler. */
  const listeler = () => p.locator('.duepanel').evaluateAll((all) => all.map((x) => [x.querySelector('h2')!.textContent!.trim(), x.querySelector('.none')!.textContent, x.querySelectorAll('.duerow').length]));
  const gunun = () => p.locator('.daypanel .dueopen').allInnerTexts(), hucreler = () => p.locator('.month .calbar[data-tone] .chip').allInnerTexts();
  const NEDEN = 'Örnek verilerde GitLab bağlı değildir.';
  await dugme(p, 'Takvim').first().click();
  assert.deepEqual(await listeler(), [['Bu ayın teslimleri', NEDEN, 0], ['Gelecek ayın teslimleri', NEDEN, 0]]);
  await dugme(p, '24 Aralık Perşembe').click();
  assert.deepEqual(await gunun(), ['40 A koruma testini yap']);
  await dugme(p, '25 Aralık Cuma').click();
  assert.deepEqual(await gunun(), ['CAN hattını yükte test et']);
  await dugme(p, 'Sonraki ay').click();
  assert.deepEqual(await listeler(), [['Ocak ayının teslimleri', NEDEN, 0], ['Şubat ayının teslimleri', NEDEN, 0]]);
  assert.deepEqual((await hucreler()).filter((x) => x === 'Biten iş' || x === 'Kalibrasyon raporu' || x === 'Ay sonu dökümü'), ['Kalibrasyon raporu', 'Ay sonu dökümü']);
  await dugme(p, '5 Ocak Salı').click();
  assert.deepEqual(await gunun(), ['Kalibrasyon raporu']);
  await dugme(p, 'Bugün').click();
  await dugme(p, 'Hafta').click();
  assert.deepEqual(await p.locator('.weekdues .chip').allTextContents(), ['40 A koruma testini yap', 'CAN hattını yükte test et'], 'haftanın teslimleri saatlerin üstündedir');
});

dene('takvimde toplantı sürüklenir, uzatılır, boş yere çizilir', async ({ p }) => {
  await dugme(p, 'Takvim').first().click();
  await dugme(p, 'Hafta').click();
  const kutu = p.locator('.calendar .event', { hasText: 'Sürüm planı' }), yer = p.getByRole('button', { name: '26 Aralık 13:00 toplantı ekle' });
  const saat = (await yer.boundingBox())!.height;
  assert.equal(await kutu.getAttribute('title'), '09:00 – 10:00 Sürüm planı');
  await cek(p, kutu, 0, saat * 2, { x: 30, y: 10 });
  await p.locator('.calendar .event[title^="11:00 – 12:00"]').waitFor();
  const boy = (await kutu.boundingBox())!.height;
  await cek(p, kutu, 0, saat / 2, { x: 30, y: boy - 2 });
  await p.locator('.calendar .event[title^="11:00 – 12:30"]').waitFor();
  await cek(p, yer, 0, saat, { x: 30, y: 8 });
  await p.getByLabel('Başlık', { exact: true }).fill('Hafta sonu denemesi');
  assert.deepEqual([await p.getByLabel('Gün', { exact: true }).inputValue(), await p.getByLabel('Başlangıç', { exact: true }).inputValue()], ['2026-12-26', '13:00']);
  await p.keyboard.press('Enter');
  await p.locator('.calendar .event', { hasText: 'Hafta sonu denemesi' }).waitFor();
});

dene('takvim 08:00 ile 21:00 arasını kaydırmadan gösterir, kısa toplantı okunur', async ({ app, p }) => {
  await boyut(app, 1551, 880);
  await dugme(p, 'Takvim').first().click();
  await dugme(p, 'Hafta').click();
  assert.deepEqual(await p.locator('.calendar .hours .time').allTextContents(), ['08:00', '10:00', '12:00', '14:00', '16:00', '18:00', '20:00']);
  const son = (await p.getByRole('button', { name: '21 Aralık 20:00 toplantı ekle' }).boundingBox())!;
  assert.ok(son.y + son.height <= 880, `günün sonu ${son.y + son.height} pikselde`);
  // Yarım saatlik toplantının başlığı da saati de kesilmeden görünür.
  const kutu = p.locator('.calendar .event', { hasText: 'Batarya toplantısı' });
  assert.match((await kutu.innerText()).replace(/\s+/g, ' '), /Batarya toplantısı 10:00 – 10:30/);
  assert.ok(await kutu.evaluate((x) => [x, ...x.children].every((y) => y.scrollHeight <= y.clientHeight + 1 && y.scrollWidth <= y.clientWidth + 1)));
});

dene('pencere genişledikçe içerik de sağa sola açılır', async ({ app, p }) => {
  /** İçeriğin solundaki ve sağındaki boşluk, bir de yana taşan piksel. Kaydırma çubuğu sağdaki boşluğun içindedir. */
  const bosluk = () => p.evaluate(() => {
    const sayfa = document.querySelector('.page')!, { left, right } = sayfa.getBoundingClientRect(), { paddingLeft, paddingRight } = getComputedStyle(sayfa), kutu = document.querySelector<HTMLElement>('.scroll')!;
    return [Math.round(left + parseFloat(paddingLeft)), Math.round(innerWidth - right + parseFloat(paddingRight)), kutu.scrollWidth - kutu.offsetWidth];
  });
  assert.deepEqual(await bosluk(), [14, 14, 0], 'tasarımdaki ölçü değişmez');
  await boyut(app, 1900, 925);
  for (const ekran of ['Planım', 'Projeler', 'Takvim', 'Çalışma Günlüğü', 'Ayarlar']) {
    await dugme(p, ekran).first().click();
    assert.deepEqual(await bosluk(), [20, 20, 0], ekran);
  }
  await dugme(p, 'Projeler').click();
  const ust = await p.locator('.board .tile').evaluateAll((l) => l.map((x) => Math.round(x.getBoundingClientRect().top)));
  assert.equal(new Set(ust).size, 1, 'dört proje yan yana sığar');
});

dene('aramadan gelinen tamamlanmış iş, projesinde açık listede görünür', async ({ p }) => {
  await bitir(p, TEST);
  await p.keyboard.press('Control+k');
  await p.keyboard.type('koruma testini');
  await p.keyboard.press('Enter');
  await p.locator('.hero h1', { hasText: 'Batarya' }).waitFor();
  await p.locator('.task[data-flash]', { hasText: TEST }).waitFor();
});

dene('bildirim fare üstündeyken bekler, kapatılınca sonraki yine kendiliğinden kaybolur', async ({ p }) => {
  const bildirim = p.locator('.toast .notice');
  await p.clock.install();
  await dugme(p, 'Günü boşalt').click();
  await bildirim.hover();
  await p.clock.runFor(20_000);
  assert.equal(await bildirim.count(), 1);
  // Fare kapatma düğmesinin üstünde kalır, yeni bildirim onun altına gelir.
  await dugme(p, 'Bildirimi kapat').click();
  await bildirim.waitFor({ state: 'detached' });
  await p.keyboard.press('Control+z');
  await bildirim.waitFor();
  await p.clock.runFor(8000);
  await bildirim.waitFor({ state: 'detached' });
});
