// Ayarlar, geçmiş, yedek, örnek veriler ve klavye.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { cagir, ac, bitir, dugme, grup, kayitlar, komut, satir, satirlar, sayi, type Uygulama } from './yardim.ts';

async function dene(ad: string, secenek: Parameters<typeof ac>[0], is: (u: Uygulama) => Promise<void>) {
  await test(ad, async () => {
    const u = await ac(secenek);
    try {
      await is(u);
      assert.deepEqual(u.hatalar, []);
    } finally {
      await u.kapat();
    }
  });
}
const adlar = async (u: Uygulama, g: 'day' | 'pool') => (await satirlar(u.p, g).locator('.namebtn > span:first-child').allTextContents()).map((x) => x.trim());

await dene('ilk açılışta karşılama görünür, örnek veriler kendi kayıtlara karışmaz', { ornek: false }, async ({ p }) => {
  await dugme(p, 'Örnek verilerle gez').click();
  await satir(p, 'CAN hattını yükte test et').waitFor();
  await bitir(p, 'Eda ile şemayı incele');
  await dugme(p, 'Kendi kayıtlarıma dön').click();
  await p.getByRole('heading', { name: 'Haftanın işleri burada duracak' }).waitFor();
  assert.deepEqual(await sayi(p), [0, 0]);
  await dugme(p, 'Proje ekle').click();
  await p.getByLabel('Proje adı').fill('Ev taşıma');
  await p.keyboard.press('Enter');
  await p.getByRole('heading', { name: 'Ev taşıma' }).waitFor();
});

await dene('kapatılan bölüm her yerden kalkar, kayıtlar durur', {}, async ({ p }) => {
  await p.locator('.shelf').waitFor();
  await dugme(p, 'Ayarlar').click();
  assert.equal(await p.getByRole('switch', { name: 'Günlük özeti' }).count(), 0, 'kartı kalkan ayar da kalktı');
  await p.getByRole('switch', { name: 'Bekleyenler' }).click();
  await p.getByRole('switch', { name: 'Kaldığın yer kartları' }).click();
  await p.getByRole('switch', { name: 'İşlemci çizimi' }).click();
  await p.getByRole('switch', { name: 'Rocket.Chat mesajları' }).click();
  await dugme(p, 'Planım').click();
  assert.equal(await p.getByRole('button', { name: /^Bekleyenler/ }).count(), 0);
  assert.equal(await p.locator('.shelf, .drawing').count(), 0);
  // Bekleyenler kapalıyken Diğer işler yine açılır.
  await dugme(p, /^Diğer işler/).click();
  await p.getByRole('group', { name: 'Bu haftanın son günü olmayanları' }).waitFor();
  await dugme(p, /^Görevler/).click();
  await dugme(p, 'Hızlı ekle').click();
  assert.equal(await dugme(p, 'Bekleyen').count(), 0);
  await p.keyboard.press('Escape');
  await dugme(p, 'Projeler').click();
  assert.equal(await p.locator('.tile-end').getByText('bekliyor').count(), 0);
  await p.locator('.phead', { hasText: 'Motor ECU' }).click();
  assert.equal(await p.getByText('Rocket.Chat').count(), 0);
  await dugme(p, 'Ayarlar').click();
  await p.getByRole('switch', { name: 'Bekleyenler' }).click();
  await dugme(p, 'Planım').click();
  assert.match((await p.getByRole('button', { name: /^Bekleyenler/ }).textContent())!, /2/);
  assert.equal(await p.locator('.weekwork .timebtn').count(), 9);
  await dugme(p, 'Çalışma Günlüğü').click();
  assert.ok(await p.locator('.workrow').count() > 0);
});

await dene('vurgu rengi hemen değişir', {}, async ({ p }) => {
  const zemin = () => p.evaluate(() => getComputedStyle(document.querySelector('.addnew')!).backgroundColor);
  await dugme(p, 'Ayarlar').click();
  assert.equal(await p.getByRole('radio', { name: 'Renk 1' }).getAttribute('aria-checked'), 'true');
  const once = await zemin();
  await p.getByRole('radio', { name: 'Renk 4' }).click();
  await p.waitForFunction(() => getComputedStyle(document.querySelector('.iz')!).getPropertyValue('--steel') === '#b99afe');
  assert.notEqual(await zemin(), once);
  // Seçilen vurgu çizimin tonunu da değiştirir, odak rengi ondan bağımsızdır.
  await dugme(p, 'Planım').click();
  assert.equal(await p.evaluate(() => getComputedStyle(document.querySelector('.ribbon .drawing')!).getPropertyValue('--wash')), '#b99afe');
  await dugme(p, 'Odaklan, 40 A koruma testini yap').first().click();
  await p.locator('.closer').waitFor();
  assert.equal(await p.evaluate(() => getComputedStyle(document.querySelector('.closer .focus-label')!).color), 'rgb(255, 208, 82)');
});

await dene('geçmişten bir ana dönülür ve bundan da vazgeçilir', {}, async (u) => {
  const { p } = u;
  await bitir(p, 'Eda ile şemayı incele');
  await dugme(p, 'Günü boşalt').click();
  await bitir(p, '40 A koruma testini yap');
  await p.keyboard.press('Control+k');
  await p.keyboard.type('geçmiş');
  await p.keyboard.press('Enter');
  await p.getByRole('heading', { name: 'Geçmiş' }).waitFor();
  await p.getByRole('button', { name: /Buraya dön, .* Görev tamamlandı/ }).click();
  await p.getByRole('status').getByText('anına dönüldü').waitFor();
  await dugme(p, 'Planım').click();
  assert.deepEqual(await sayi(p), [2, 3]);
  await p.keyboard.press('Control+z');
  await p.waitForFunction(() => document.querySelectorAll('[data-group=pool] .line').length === 4);
  assert.deepEqual(await sayi(p), [0, 4]);
});

await dene('yedek alınır, yedeğe dönülür', { ornek: false }, async (u) => {
  const { p, app } = u, dosya = path.join(os.tmpdir(), `asistan-yedek-${process.pid}.db`);
  const secim = (d: string) => app.evaluate(({ dialog }, f) => {
    dialog.showSaveDialog = (async () => ({ canceled: false, filePath: f })) as never;
    dialog.showOpenDialog = (async () => ({ canceled: false, filePaths: [f] })) as never;
  }, d);
  const ekle = async (ad: string) => {
    await p.keyboard.press('Control+n');
    await p.keyboard.type(ad);
    await p.keyboard.press('Enter');
    await satir(p, ad).waitFor();
  };
  try {
    await secim(dosya);
    await ekle('Yedekten önce');
    const onceki = await komut(p, { type: 'work.add', day: '2026-12-18', title: 'Yedekten önceki çalışma', minutes: 95 });
    await dugme(p, 'Ayarlar').click();
    await dugme(p, 'Yedek al').click();
    await p.getByText('Yedek kaydedildi').waitFor();
    await dugme(p, 'Planım').click();
    await ekle('Yedekten sonra');
    await komut(p, { type: 'work.edit', id: onceki, minutes: 600 });
    await komut(p, { type: 'work.add', day: '2026-12-18', title: 'Yedekten sonraki çalışma', minutes: 20 });
    await dugme(p, 'Ayarlar').click();
    await dugme(p, 'Yedekten dön').click();
    await p.getByText('0 proje, 1 görev, 0 toplantı').waitFor();
    await dugme(p, 'Bu yedeğe dön').click();
    await p.getByText('Yedekteki kayıtlara dönüldü').waitFor();
    await dugme(p, 'Planım').click();
    await satir(p, 'Yedekten önce').waitFor();
    assert.equal(await satir(p, 'Yedekten sonra').count(), 0);
    assert.deepEqual(Object.values((await kayitlar(p)).workEntries).map((e) => [e.title, e.minutes]), [['Yedekten önceki çalışma', 95]], 'günlük de yedekteki hâlinde');
    // Seçilmiş yedek örnek verilerden uygulanamaz, kendi kayıtlarına dönünce yeniden seçilir.
    await dugme(p, 'Ayarlar').click();
    await dugme(p, 'Yedekten dön').click();
    await p.getByText('GitLab’daki süreler ve Chat arşivi değişmez').waitFor();
    await cagir(p, 'demo', true);
    await dugme(p, 'Ayarlar').click();
    await p.getByText('Veri klasörü').waitFor();
    assert.deepEqual(await Promise.all(['Yedek al', 'Yedekten dön', 'Bu yedeğe dön'].map((ad) => dugme(p, ad).count())), [0, 0, 0]);
    for (const is of ['backup', 'pickBackup', 'restore']) await assert.rejects(cagir(p, is as 'backup'), /kendi kayıtların/);
    await dugme(p, 'Kendi kayıtlarıma dön').click();
    await p.locator('.demobar').waitFor({ state: 'detached' });
    await assert.rejects(cagir(p, 'restore'), /Önce bir yedek seç/);
    // Asistan yedeği olmayan dosya reddedilir.
    fs.writeFileSync(dosya, 'merhaba');
    await dugme(p, 'Ayarlar').click();
    await dugme(p, 'Yedekten dön').click();
    await p.getByText('sağlam bir Asistan yedeği değil').waitFor();
  } finally {
    fs.rmSync(dosya, { force: true });
  }
});

await dene('ilk gün eklenen kayıtlar yeniden başlatmayı beklemeden yedeklenir', { ornek: false, ilk: true, saat: '2026-12-21T09:49:55' }, async (u) => {
  const { p } = u, klasor = path.join(u.klasor, 'yedekler');
  assert.ok(!fs.existsSync(klasor), 'boşken yedek yok');
  await dugme(p, 'Kurulumu geç').click();
  await p.keyboard.press('Control+n');
  await p.keyboard.type('İlk iş');
  await p.keyboard.press('Enter');
  await satir(p, 'İlk iş').waitFor();
  await dugme(p, 'Ayarlar').click();
  // Dakika başında alınır, Ayarlar ekranı da kendiliğinden yenilenir.
  await p.getByText('Son yedek 21 Aralık').waitFor({ timeout: 9000 });
  assert.deepEqual(fs.readdirSync(klasor), ['asistan-2026-12-21.db']);
});

await dene('klavye: Alt ve ok tuşu sıralar, sayılar ekran değiştirir', {}, async (u) => {
  const { p } = u;
  assert.deepEqual(await adlar(u, 'day'), ['Dünkü testin raporunu yaz', 'Telemetri dalını birleştir', 'Eda ile şemayı incele']);
  await dugme(p, 'Odaklan, Dünkü testin raporunu yaz').first().focus();
  await p.keyboard.press('Alt+ArrowDown');
  await p.waitForFunction(() => document.querySelector('[data-group=day] .line:not(.meet) .namebtn')!.textContent!.includes('Telemetri'));
  await p.keyboard.press('Alt+ArrowDown');
  await p.waitForFunction(() => [...document.querySelectorAll('[data-group=day] .line:not(.meet)')].at(-1)!.textContent!.includes('Dünkü'));
  assert.deepEqual(await adlar(u, 'day'), ['Telemetri dalını birleştir', 'Eda ile şemayı incele', 'Dünkü testin raporunu yaz']);
  await p.keyboard.press('Alt+ArrowUp');
  await p.waitForFunction(() => document.querySelectorAll('[data-group=day] .line:not(.meet)')[1]!.textContent!.includes('Dünkü'));
  await p.keyboard.press('3');
  await p.getByRole('heading', { name: 'Takvim' }).waitFor();
  await p.keyboard.press('2');
  await p.getByRole('heading', { name: 'Projeler' }).waitFor();
  await p.keyboard.press('1');
  await grup(p, 'day').waitFor();
});
