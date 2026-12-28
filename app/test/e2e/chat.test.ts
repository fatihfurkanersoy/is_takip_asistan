// Chat ekranı, belgedeki örnek mesajlarla: gün özeti, konuşmalar, onaylı kayıtlar, arama ve Özelleştir.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import type { Page } from 'playwright-core';
import { ac, boyut, cagir, cikti, dugme, kayitlar, otur, type Uygulama } from './yardim.ts';

const SAAT = '2027-01-05T12:00:00';
async function dene(ad: string, is: (u: Uygulama) => Promise<void>, { en = 1280, boy = 900, saat = SAAT } = {}) {
  await test(ad, async () => {
    const u = await ac({ saat, en, boy });
    try {
      await dugme(u.p, 'Chat').click();
      await u.p.locator('.ch-focus').first().waitFor();
      await is(u);
      assert.deepEqual(u.hatalar, []);
    } catch (hata) {
      await cek(u.p, 'chat-takilan').catch(() => {});
      throw hata;
    } finally {
      await u.kapat();
    }
  });
}
const cek = (p: Page, ad: string) => p.screenshot({ path: path.join(cikti, `${ad}.png`) });
const kart = (p: Page, ad: string) => p.locator('.ch-focus', { hasText: ad });
const proje = (p: Page, ad: string) => p.locator('.ch-project').filter({ has: p.getByRole('button', { name: new RegExp(`^${ad}`) }).and(p.locator('.ch-group')) });
const satir = (p: Page, ad: string) => p.locator('.ch-project .ch-entry', { hasText: ad });
const sonuclar = (p: Page) => p.locator('.ch-hit');
const ara = (p: Page) => p.getByRole('textbox', { name: 'Mesajlarda ara' });
/** Yatay kaydırma çıkmamalı. */
const tasma = (p: Page) => p.evaluate(() => { const s = document.querySelector('.chat')!.closest('.scroll')!; return Math.max(s.scrollWidth - s.clientWidth, ...[...document.querySelectorAll('.chat *')].filter((x) => !x.closest('svg, .ch-crop, .ch-frame, [popover]')).map((x) => Math.round(x.getBoundingClientRect().right - s.getBoundingClientRect().right))); });
async function filtre(p: Page, alan: string, yazi: string) {
  if (!await p.locator('#ch-suzgec').isVisible()) await p.getByRole('button', { name: /^Filtreler/ }).click();
  const kutu = p.locator('#ch-suzgec').getByRole('combobox', { name: alan, exact: true });
  await kutu.fill(yazi);
  await kutu.press('Enter');
  await p.locator('#ch-suzgec .ch-chip', { hasText: yazi }).waitFor();
}

await dene('gün özeti taslaktaki gibidir: 8 proje, 55 mesaj, 30 konu, iki öncelik, üç teslim', async ({ p }) => {
  await p.getByRole('heading', { name: '5 Ocak Salı' }).waitFor();
  assert.match((await p.locator('.ch-line').textContent())!, /4–5 Ocak · 8 proje · 55 mesaj · 30 konu.*Son kontrol 12:00/);
  assert.deepEqual(await p.locator('.ch-focus h3').allTextContents(), ['Bugün 15:30 · Batarya testi', 'CAN kesintisini incele']);
  assert.deepEqual(await p.locator('.ch-stop b').allTextContents(), ['v3.8 işini bildir', 'Test dokümanını tamamla', 'SIM listesini gönder']);
  assert.equal(await p.locator('.ch-project').count(), 8);
  assert.match((await proje(p, 'Motor ECU').locator('.ch-group').textContent())!, /12 mesaj · 5 konu/);
  await p.getByText('8 proje · 15 görev ve 2 toplantı önerisi').waitFor();
  await dugme(p, 'Diğer bekleyenler (16)').click();
  assert.equal(await p.locator('.ch-pile .ch-entry').count(), 16);
  await dugme(p, 'Diğer bekleyenler (16)').click();
  await dugme(p, 'Tüm tarihler (9)').click();
  assert.equal(await p.locator('.ch-list .ch-entry').count(), 9);
});

await dene('konuşma basılan yerin altında açılır, aynı anda yalnız biri açıktır, Esc kapatır', async ({ p }) => {
  // Örnekte ikinci öncelik açık gelir: fotoğraf ve bütün yanıtlar birlikte.
  const acik = p.locator('.ch-proof');
  await acik.getByText('Aynı aracı sabah ben de denedim').waitFor();
  assert.equal(await acik.locator('.ch-reply, .ch-msg.reply').count(), 3);
  await acik.getByText('arac17_0501.blf').waitFor();
  await satir(p, 'DBC eşlemesini doğrula').click();
  await p.locator('.ch-board .ch-proof', { hasText: 'DBC' }).waitFor();
  assert.equal(await acik.count(), 1, 'öbürü kapandı');
  const [ust, alt] = await Promise.all([proje(p, 'Telemetri').boundingBox(), acik.boundingBox()]);
  assert.ok(alt!.y >= ust!.y + ust!.height && alt!.y < ust!.y + ust!.height + 30, 'proje satırının hemen altında');
  await p.keyboard.press('Escape');
  await acik.waitFor({ state: 'detached' });
  await proje(p, 'Batarya').locator('.ch-group').click();
  assert.equal(await acik.count(), 5, 'proje adı bütün konularını açar');
  await p.locator('.ch-stop', { hasText: 'v3.8' }).click();
  assert.equal(await acik.count(), 1);
  await acik.getByText(/16\.00/).first().waitFor();
});

await dene('fotoğraf büyür, klavyeyle yakınlaşır ve kapanınca odak geri döner', async ({ p }) => {
  const kucuk = p.locator('.ch-shot');
  await p.locator('.ch-frame img').waitFor();
  await kucuk.click();
  const kutu = p.locator('dialog.ch-photo');
  await kutu.getByText('%100').waitFor();
  assert.match((await kutu.locator('.ch-phead').textContent())!, /arac17_gosterge\.jpg.*Mert · Dün 16:20 · #motor-test/s);
  await p.keyboard.press('+');
  await kutu.getByText('%125').waitFor();
  await p.keyboard.press('0');
  await kutu.getByText('%100').waitFor();
  await kutu.locator('.ch-crop').dblclick();
  await kutu.getByText('%200').waitFor();
  await cek(p, 'chat-foto');
  await p.keyboard.press('Escape');
  await kutu.waitFor({ state: 'detached' });
  assert.ok(await kucuk.evaluate((x) => x === document.activeElement));
  assert.equal(await p.locator('.ch-proof').count(), 1, 'konuşma açık kaldı');
});

await dene('onaylamadan kayıt oluşmaz; toplantı ve görev bir kez eklenir, geri alınır', async ({ p }) => {
  const once = await kayitlar(p), say = async () => { const s = await kayitlar(p); return [Object.keys(s.tasks).length, Object.keys(s.meetings).length, Object.keys(s.notes).length]; };
  const bas = [Object.keys(once.tasks).length, Object.keys(once.meetings).length, Object.keys(once.notes).length];
  await kart(p, 'Batarya testi').getByRole('button', { name: 'Takvime ekle' }).click();
  const form = p.getByRole('form', { name: 'Takvime ekle' });
  assert.deepEqual([await form.getByLabel('Başlık').inputValue(), await form.getByLabel('Gün').inputValue(), await form.getByLabel('Saat').inputValue(), await form.getByLabel('Yer').inputValue()], ['Batarya testi', '2027-01-05', '15:30', 'Oda 2']);
  assert.deepEqual(await say(), bas, 'form açılınca kayıt oluşmaz');
  await cek(p, 'chat-form');
  await form.getByRole('button', { name: 'Takvime ekle' }).click();
  await p.locator('.ch-resolved', { hasText: 'Batarya testi · Takvimde' }).getByText('Katılım yanıtı bekleniyor').waitFor();
  assert.equal(await kart(p, 'Batarya testi').count(), 0, 'eklenen iş üstten çekilir');
  assert.deepEqual(await say(), [bas[0], bas[1]! + 1, bas[2]]);
  const m = Object.values((await kayitlar(p)).meetings).find((x) => x.title === 'Batarya testi' && x.day === '2027-01-05')!;
  assert.deepEqual([m.start, m.duration, m.place], [930, 30, 'Oda 2']);
  await kart(p, 'CAN kesintisini incele').getByRole('button', { name: 'Planım’a al' }).click();
  await p.getByRole('form', { name: 'Planım’a al' }).getByRole('button', { name: 'Planım’a al' }).click();
  await satir(p, 'CAN kesintisini incele').getByText('Planım’da').waitFor();
  assert.deepEqual(await say(), [bas[0]! + 1, bas[1]! + 1, bas[2]]);
  await p.keyboard.press('Control+z');
  await kart(p, 'CAN kesintisini incele').waitFor();
  assert.deepEqual(await say(), [bas[0], bas[1]! + 1, bas[2]], 'geri alınca görev gider, öneri döner');
  await dugme(p, 'Takvim').click();
  await p.getByText('Batarya testi').first().waitFor();
});

await dene('geçilen konu özetten çekilir, aramada kalır ve geri alınır', async ({ p }) => {
  await kart(p, 'CAN kesintisini incele').getByRole('button', { name: 'Geç', exact: true }).click();
  await kart(p, 'CAN kesintisini incele').waitFor({ state: 'detached' });
  assert.match((await p.locator('.ch-line').textContent())!, /55 mesaj/, 'mesaj sayısı arşivindir');
  await ara(p).fill('devir bir an sıfıra');
  await sonuclar(p).getByRole('button', { name: 'Özete geri al' }).click();
  await dugme(p, 'Özete dön').click();
  await kart(p, 'CAN kesintisini incele').waitFor();
});

await dene('arama yazarken gelir, yeni önce; konuyu açar, seçilmemiş mesajdan görev alır', async ({ p }) => {
  await ara(p).fill('v3.8');
  await sonuclar(p).first().waitFor();
  const metin = (await sonuclar(p).allTextContents()).join('\n');
  assert.match(metin, /v3\.8/);
  assert.ok(await p.locator('.ch-hit mark').count() > 0);
  await ara(p).fill('arac17_0501');
  await sonuclar(p).locator('.ch-file', { hasText: 'arac17_0501.blf' }).waitFor();
  await sonuclar(p).getByRole('button', { name: 'Konuyu aç', exact: true }).click();
  await sonuclar(p).locator('.ch-proof .ch-msg.found', { hasText: 'CAN kaydını ekledim' }).waitFor();
  await sonuclar(p).getByRole('button', { name: 'Kapat', exact: true }).click();
  await ara(p).fill('');
  await kart(p, 'Batarya testi').waitFor();
  await dugme(p, 'Tüm mesajlar').click();
  await p.getByText('Tüm mesajlar · 55').waitFor();
  assert.equal(await sonuclar(p).count(), 50);
  await dugme(p, 'Daha fazla göster (5 mesaj)').click();
  await sonuclar(p).nth(54).waitFor();
  const zamanlar = await p.locator('.ch-hit .ch-from time').evaluateAll((x) => x.map((t) => Date.parse((t as HTMLTimeElement).dateTime)));
  assert.deepEqual(zamanlar, zamanlar.toSorted((x, y) => y - x));
  await ara(p).fill('P0606');
  // Yazınca eski liste bir an daha durur, basılan satır yenisinin olmalı.
  await p.locator('.ch-hit:first-child mark', { hasText: 'P0606' }).first().waitFor();
  const ilk = sonuclar(p).first();
  await ilk.getByRole('button', { name: 'Planım’a al' }).click();
  await p.getByRole('form', { name: 'Planım’a al' }).getByRole('button', { name: 'Planım’a al' }).click();
  await ilk.getByText('Planım’da').waitFor();
});

await dene('filtreler birlikte uygulanır, çelişen seçim açıklanır ve tek tuşla kalkar', async ({ p }) => {
  await dugme(p, '@ben').click();
  assert.equal(await p.locator('.ch-focus').count(), 2, 'hızlı seçim özeti daraltır');
  await filtre(p, 'Gönderen', 'Mert');
  await p.keyboard.press('Escape');
  await p.getByRole('status').getByText('1 mesaj', { exact: true }).waitFor();
  await sonuclar(p).getByText('devir bir an sıfıra indi').waitFor();
  await ara(p).fill('kaydını ekledim');
  await p.getByText('Aynı mesajda eşleşme yok.').waitFor();
  await cek(p, 'chat-eslesme-yok');
  await dugme(p, '@ben filtresini kaldır').click();
  await sonuclar(p).getByText('CAN').first().waitFor();
  await dugme(p, 'Aramayı kaydet').click();
  await dugme(p, 'Temizle').click();
  await p.getByText('Tüm mesajlar · 55').waitFor();
  await p.getByRole('button', { name: /^Filtreler/ }).click();
  await p.locator('.ch-kept .ch-chip', { hasText: 'Mert' }).click();
  await p.getByRole('status').getByText('1 mesaj', { exact: true }).waitFor();
  await dugme(p, 'Özete dön').click();
  await kart(p, 'Batarya testi').waitFor();
});

await dene('seçenekler ve hariç tutulan söz ayrı görünür, biri kaldırılınca öbürü çalışmaya devam eder', async ({ p }) => {
  await dugme(p, 'AI ile bul').click();
  const soru = p.getByRole('textbox', { name: 'AI ile bul' });
  await soru.fill('sadece sıcaklık veya sadece sayaç ama ECU hariç');
  await soru.press('Enter');
  const secenek = p.locator('.ch-chip', { hasText: '“sıcaklık” ya da “sayaç”' });
  await secenek.waitFor();
  await p.getByText('2 mesaj', { exact: true }).waitFor();
  assert.equal(await sonuclar(p).filter({ hasText: 'Motor ECU sayaç' }).count(), 0);
  await p.locator('.ch-chip', { hasText: 'Hariç: “ECU”' }).click();
  await p.getByText('3 mesaj', { exact: true }).waitFor();
  await sonuclar(p).filter({ hasText: 'Motor ECU sayaç' }).waitFor();
  await secenek.click();
  await p.getByText('Tüm mesajlar · 55').waitFor();
});

await dene('AI ile bul cümleyi görünür koşullara çevirir, son sürümü gerekçesiyle gösterir', async ({ p }) => {
  await dugme(p, 'AI ile bul').click();
  const soru = p.getByRole('textbox', { name: 'AI ile bul' });
  await soru.fill('Ece’nin gönderdiği son filo raporu hangisi?');
  await soru.press('Enter');
  const kutu = p.locator('.ch-best');
  await kutu.getByRole('heading', { name: 'filo_v2.pdf' }).waitFor();
  await kutu.getByText(/Bulabildiğim (son|geçerli) sürüm/).waitFor();
  await kutu.getByRole('button', { name: 'Neden bu sürüm?' }).click();
  assert.ok((await kutu.locator('blockquote').textContent())!.length > 5);
  await p.locator('.ch-chip', { hasText: 'Gönderen: Ece' }).waitFor();
  await cek(p, 'chat-son-surum');
  await soru.fill('Geçen ay gönderdikleri');
  await soru.press('Enter');
  await p.getByText('Geçen ay bulunamadı').waitFor();
  await p.locator('.ch-chip', { hasText: 'Gönderen: Ece' }).waitFor();
});

await dene('Özelleştir: kanal başka başlığa taşınır, kaydetmeden çıkarken sorulur, tek konu ayrı kalır', async ({ p }) => {
  const sayilar = async () => [await proje(p, 'Telemetri').locator('.ch-sub').textContent(), await proje(p, 'Test Standı').locator('.ch-sub').textContent()].map((x) => /(\d+) konu/.exec(x!)![1]);
  assert.deepEqual(await sayilar(), ['5', '3']);
  await dugme(p, 'Özelleştir').click();
  await p.getByRole('button', { name: 'Gruplar ve projeler' }).and(p.locator('[aria-current]')).waitFor();
  const yer = p.getByRole('combobox', { name: 'araç-testleri: Chat’te göster' });
  await yer.selectOption({ label: 'Test Standı' });
  assert.match((await p.locator('.ch-moves').textContent())!, /1 konu taşınacak\. (Telemetri 5 → 4 · Test Standı 3 → 4|Test Standı 3 → 4 · Telemetri 5 → 4)/);
  await cek(p, 'chat-ozellestir');
  await dugme(p, 'Planım').click();
  await p.getByRole('dialog', { name: 'Değişiklikler kaydedilsin mi?' }).getByRole('button', { name: 'Burada kal' }).click();
  await yer.waitFor();
  await dugme(p, 'Vazgeç').click();
  await dugme(p, 'Kaydetmeden ayrıl').click();
  assert.deepEqual(await sayilar(), ['5', '3'], 'kaydetmeden çıkınca eskisi durur');
  await dugme(p, 'Özelleştir').click();
  await yer.selectOption({ label: 'Test Standı' });
  await dugme(p, 'Kaydet ve dön').click();
  await p.locator('.ch-project').first().waitFor();
  assert.deepEqual(await sayilar(), ['4', '4']);
  assert.match((await p.locator('.ch-line').textContent())!, /30 konu/);
  await satir(p, 'DBC eşlemesini doğrula').click();
  await p.locator('.ch-proof').getByRole('button', { name: 'Yalnız bu konuyu taşı' }).click();
  await p.getByRole('menuitem', { name: 'Gösterge Paneli' }).click();
  await proje(p, 'Gösterge Paneli').locator('.ch-entry', { hasText: 'DBC eşlemesini doğrula' }).waitFor();
  await dugme(p, 'Özelleştir').click();
  await yer.selectOption({ label: 'Konuya göre' });
  await dugme(p, 'Kaydet ve dön').click();
  await proje(p, 'Gösterge Paneli').locator('.ch-entry', { hasText: 'DBC eşlemesini doğrula' }).waitFor();
});

await dene('yeni başlık açılır, adı değişir, görünen ad ve proje eşleşmesi aramaya da yansır', async ({ p }) => {
  await dugme(p, 'Özelleştir').click();
  await p.getByRole('combobox', { name: 'hil: Chat’te göster' }).selectOption({ label: 'Yeni Chat başlığı…' });
  await p.getByRole('textbox', { name: 'Yeni Chat başlığı' }).fill('Simülasyon');
  await p.keyboard.press('Enter');
  assert.equal(await p.getByRole('combobox', { name: 'hil: Chat’te göster' }).locator('option:checked').textContent(), 'Simülasyon');
  await dugme(p, 'Ağ Geçidi başlığını yeniden adlandır').click();
  await p.getByRole('textbox', { name: 'Başlığın yeni adı' }).fill('Gateway');
  await p.keyboard.press('Enter');
  await dugme(p, 'motor-test: ad, amaç ve sessize alma').click();
  await p.getByLabel('Görünen ad').fill('Motor denemeleri');
  await p.getByRole('combobox', { name: 'motor-test: Asistan’a aktarırken' }).selectOption({ label: 'Batarya' });
  await dugme(p, 'Kaydet ve dön').click();
  await proje(p, 'Simülasyon').waitFor();
  await proje(p, 'Gateway').waitFor();
  await p.locator('.ch-proof .ch-where', { hasText: 'Motor denemeleri' }).waitFor();
  await p.locator('.ch-proof .ch-tie.bound', { hasText: 'Bağlı · Batarya' }).waitFor();
  await kart(p, 'CAN kesintisini incele').getByRole('button', { name: 'Planım’a al' }).click();
  assert.equal(await p.getByRole('form').getByLabel('Proje').locator('option:checked').textContent(), 'Batarya', 'iş Batarya’ya gider, Chat başlığı Motor ECU kalır');
});

await dene('görünüm tercihleri özeti değiştirir', async ({ p }) => {
  await dugme(p, 'Özelleştir').click();
  await dugme(p, 'Görünüm').click();
  await p.getByRole('combobox', { name: 'Öncelikli konu' }).selectOption('1');
  await p.getByRole('switch', { name: 'Haftanın teslimleri' }).click();
  await p.getByRole('switch', { name: 'Bilgi amaçlı gelişmeler' }).click();
  await p.getByRole('switch', { name: 'Sık satırlar' }).click();
  await dugme(p, 'Takvim ve uyarılar').click();
  await p.getByRole('switch', { name: 'Toplantı önerileri' }).click();
  await dugme(p, 'Kaydet ve dön').click();
  await p.locator('.ch-focus').first().waitFor();
  assert.deepEqual(await p.locator('.ch-focus h3').allTextContents(), ['CAN kesintisini incele']);
  assert.equal(await p.locator('.ch-rail').count(), 0);
  assert.equal(await satir(p, 'BMS v2.6 ertelendi').count(), 0);
});

await dene('ekranlar arasında yer, arama ve açık konuşma korunur', async ({ p }) => {
  await satir(p, 'DBC eşlemesini doğrula').click();
  await p.locator('.ch-proof', { hasText: 'DBC' }).waitFor();
  const kaydir = () => p.evaluate(() => document.querySelector('.chat')!.closest('.scroll')!.scrollTop);
  const yer = await kaydir();
  assert.ok(yer > 50);
  await p.keyboard.press('1');
  await p.locator('.weekwork').waitFor();
  await p.keyboard.press('6');
  await p.locator('.ch-proof', { hasText: 'DBC' }).waitFor();
  await otur(p);
  assert.ok(Math.abs(await kaydir() - yer) < 60, `${await kaydir()} ≈ ${yer}`);
  await ara(p).fill('toplantı');
  await sonuclar(p).first().waitFor();
  await dugme(p, 'Projeler').click();
  await dugme(p, 'Chat').click();
  assert.equal(await ara(p).inputValue(), 'toplantı');
  await sonuclar(p).first().waitFor();
  await dugme(p, 'Özete dön').click();
  await p.locator('.ch-project').first().waitFor();
  await otur(p);
  assert.ok(Math.abs(await kaydir() - yer) < 400);
});

await dene('iki temada, dar ve geniş pencerede taşma yok, bütün bilgiler okunur', async (u) => {
  const { p } = u;
  for (const [tema, en, boy] of [['light', 1920, 1000], ['dark', 1551, 850], ['light', 1024, 700], ['dark', 860, 800], ['light', 700, 900], ['dark', 520, 900], ['light', 420, 800]] as const) {
    await cagir(p, 'settings', { theme: tema, fontId: 'dm-sans' });
    await boyut(u.app, en, boy);
    await otur(p);
    assert.ok(await tasma(p) <= 0, `özet ${en}`);
    const kesik = await p.evaluate(() => [...document.querySelectorAll('.chat button, .chat h3, .chat h4')].filter((x) => x.scrollWidth > x.clientWidth + 1 && getComputedStyle(x).display !== 'inline').map((x) => x.textContent!.trim().slice(0, 40)));
    assert.deepEqual(kesik, [], `${en}`);
    await cek(p, `chat-${tema}-${en}`);
    await dugme(p, 'Özelleştir').click();
    await p.locator('.ch-map').first().waitFor();
    assert.ok(await tasma(p) <= 0, `Özelleştir ${en}`);
    await dugme(p, 'Vazgeç').click();
    await dugme(p, 'Tüm mesajlar').click();
    await sonuclar(p).first().waitFor();
    assert.ok(await tasma(p) <= 0, `arama ${en}`);
    await dugme(p, 'Özete dön').click();
    await p.locator('.ch-focus').first().waitFor();
    await kart(p, 'CAN kesintisini incele').getByRole('button', { name: /Fotoğraf · 3 yorum/ }).click();
    await p.locator('.ch-proof').waitFor();
  }
});
