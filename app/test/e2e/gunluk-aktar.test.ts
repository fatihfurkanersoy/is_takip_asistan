// Günlüğü Obsidian’a aktarma ve istatistikler. Pano ile kaydetme penceresi taklit edilir, kullanıcınınkine dokunulmaz.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { ElectronApplication, Page } from 'playwright-core';
import { CARSAMBA } from '../core/calisma-ornek.ts';
import { ac, boyut, dugme, gunlukAc, kayitlar, kok, komut, otur, temiz, type Uygulama } from './yardim.ts';

const ORNEK = fs.readFileSync(path.join(kok, 'test/core/calisma-ornek.md'), 'utf8').replaceAll('\r\n', '\n');
interface Sahte { pano: string[]; pencere: number; oneri: string; bozuk: boolean }
/** Kaydetme penceresi `dosya` yolunu seçer, boşsa vazgeçer. Pano bellekte durur. */
const taklit = (app: ElectronApplication, dosya: string | null) => app.evaluate(({ dialog, clipboard }, yol) => {
  const g = globalThis as unknown as { sahte: Sahte };
  g.sahte = { pano: [], pencere: 0, oneri: '', bozuk: false };
  clipboard.writeText = (async (x: string) => { if (!g.sahte.bozuk) g.sahte.pano.push(x); }) as never;
  clipboard.readText = (async () => (g.sahte.bozuk ? 'başka programın metni' : g.sahte.pano.at(-1) ?? '')) as never;
  dialog.showSaveDialog = (async (...x: { defaultPath?: string }[]) => {
    g.sahte.pencere++;
    g.sahte.oneri = x.at(-1)!.defaultPath!;
    await new Promise((r) => setTimeout(r, 150));
    return { canceled: !yol, filePath: yol ?? '' };
  }) as never;
}, dosya);
const sahte = (app: ElectronApplication) => app.evaluate(() => (globalThis as unknown as { sahte: Sahte }).sahte);
const bozukPano = (app: ElectronApplication) => app.evaluate(() => { (globalThis as unknown as { sahte: Sahte }).sahte.bozuk = true; });
const dene = (ad: string, govde: (u: Uygulama) => Promise<void>, { bos = false } = {}) =>
  test(ad, async () => {
    const u = await (bos ? ac({ ornek: false, saat: `${CARSAMBA}T18:00:05` }) : gunlukAc());
    try {
      await u.p.keyboard.press('4');
      await u.p.locator('.workday').first().waitFor();
      await govde(u);
      await temiz(u);
    } finally {
      await u.kapat();
    }
  });
const sayim = (p: Page) => p.locator('.exportview [role=status]').first();
const onizleme = async (p: Page) => (await p.locator('.mdview').textContent())!;
const alan = (p: Page, ad: 'Başlangıç' | 'Bitiş') => p.locator('.export').getByLabel(ad, { exact: true });

await dene('örnek dönem önizleme, pano ve dosyada aynıdır, Obsidian örneğiyle birebir eşleşir', async ({ app, p, klasor }) => {
  const dosya = path.join(klasor, 'Ölçüm günlüğü.md'), once = await kayitlar(p);
  await taklit(app, dosya);
  await dugme(p, 'Dışa aktar').click();
  // Günlükte bakılan on gün seçili gelir, sayılar ve ad işlemden önce görünür.
  assert.deepEqual([await alan(p, 'Başlangıç').inputValue(), await alan(p, 'Bitiş').inputValue()], ['2026-12-14', '2026-12-23']);
  await sayim(p).getByText('10 gün · 17 çalışma').waitFor();
  assert.equal(await p.locator('.filename').textContent(), 'calisma-2026-12-14_2026-12-23.md');
  const kisa = await onizleme(p);
  assert.ok(ORNEK.startsWith(kisa.trimEnd()) && kisa.length < ORNEK.length / 2, 'önizleme ilk üç günle açılır');

  // Kısaltılmış önizleme panoyu ve dosyayı kısaltmaz.
  await dugme(p, 'Panoya kopyala').click();
  await p.locator('.toast').getByText('Panoya kopyalandı: 10 gün · 17 çalışma').waitFor();
  assert.equal((await sahte(app)).pano[0], ORNEK);
  await dugme(p, 'Dosyaya kaydet').dblclick();
  await p.locator('.toast').getByText('Dosyaya kaydedildi: Ölçüm günlüğü.md').waitFor();
  const yazilan = fs.readFileSync(dosya);
  assert.equal(yazilan.toString('utf8'), ORNEK);
  assert.notDeepEqual([...yazilan.subarray(0, 3)], [0xef, 0xbb, 0xbf], 'başında işaret olmayan UTF-8');
  assert.deepEqual([(await sahte(app)).pencere, (await sahte(app)).oneri], [1, 'calisma-2026-12-14_2026-12-23.md'], 'çift tıklama ikinci pencere açmaz');

  await dugme(p, 'Tümünü göster').click();
  assert.equal((await onizleme(p)).trimEnd(), ORNEK.trimEnd());
  assert.deepEqual([await p.locator('.mdview .ticked').count(), await p.locator('.mdview .open').count()], [12, 5]);
  assert.deepEqual(await kayitlar(p), once, 'aktarmak kaydı ve işaretleri değiştirmez');
});

await dene('geçersiz ve boş aralık nedeniyle söylenir, iptal hiçbir şey yazmaz', async ({ app, p, klasor }) => {
  await taklit(app, null);
  await dugme(p, 'Dışa aktar').click();
  const kopyala = dugme(p, 'Panoya kopyala'), kaydet = dugme(p, 'Dosyaya kaydet');
  for (const [bas, son, neden] of [['2026-12-23', '2026-12-14', 'Bitiş, başlangıçtan önce olamaz.'], ['', '2026-12-14', 'Başlangıç ve bitiş tarihini seç.'], ['2026-11-01', '2026-11-30', 'Bu tarihlerde çalışma ya da mesai yazılmamış. Son kaydın 23 Aralık 2026 gününde.']] as const) {
    await alan(p, 'Başlangıç').fill(bas);
    await alan(p, 'Bitiş').fill(son);
    await p.locator('.export').getByText(neden).waitFor();
    assert.deepEqual([await kopyala.isDisabled(), await kaydet.isDisabled(), await p.locator('.mdview').count()], [true, true, 0], neden);
  }
  // Tek gün: iki ucu da içindedir.
  await alan(p, 'Başlangıç').fill('2026-12-17');
  await alan(p, 'Bitiş').fill('2026-12-17');
  await sayim(p).getByText('1 gün · 0 çalışma').waitFor();
  assert.equal(await onizleme(p), '# ARALIK 2026\n\n## 14.12.2026 – 20.12.2026\n\n### Perşembe · 17.12.2026 · İZİNLİ\n');
  assert.equal(await p.locator('.filename').textContent(), 'calisma-2026-12-17.md');

  const dosyalar = () => fs.readdirSync(klasor, { recursive: true }).filter((x) => String(x).endsWith('.md'));
  await kaydet.click();
  await p.waitForTimeout(400);
  assert.deepEqual([(await sahte(app)).pencere, dosyalar(), await p.getByText('Dosyaya kaydedildi').count()], [1, [], 0]);

  // Yazılamayan klasör ve başkasının elindeki pano, kısa bir uyarıyla söylenir.
  await taklit(app, path.join(klasor, 'olmayan', 'klasor', 'x.md'));
  await kaydet.click();
  await p.locator('.toast').getByText('Dosya yazılamadı. Başka bir klasör seçip yeniden dene.').waitFor();
  await bozukPano(app);
  await kopyala.click();
  await p.locator('.toast').getByText('Panoya kopyalanamadı. Birazdan yeniden dene.').waitFor();
  assert.deepEqual(dosyalar(), []);
});

await dene('hafta, ay ve bütün kayıtlar yıl sınırında satır yinelemez, başlıktaki işaretler görev üretmez', async ({ app, p }) => {
  await taklit(app, null);
  await komut(p, { type: 'work.add', day: '2026-01-01', title: 'Yılın ilk işi: çğıöşü ÇĞİÖŞÜ', minutes: 61 });
  await komut(p, { type: 'work.add', day: '2025-12-31', title: '- [x] (9 saat) sahte satır\n# sahte başlık', minutes: null });
  await dugme(p, 'Hafta').click();
  await dugme(p, 'Dışa aktar').click();
  assert.equal(await p.getByLabel('Seçili hafta').isChecked(), true);
  await sayim(p).getByText('3 gün · 8 çalışma').waitFor();
  assert.equal(await p.locator('.filename').textContent(), 'calisma-2026-12-21_2026-12-23.md');
  await p.getByLabel('Seçili ay').check();
  await sayim(p).getByText('10 gün · 17 çalışma').waitFor();
  assert.equal(await p.locator('.filename').textContent(), 'calisma-2026-12-01_2026-12-23.md');
  await p.getByLabel('Tüm kayıtlar').check();
  await sayim(p).getByText('12 gün · 19 çalışma').waitFor();
  assert.deepEqual([await alan(p, 'Başlangıç').inputValue(), await alan(p, 'Bitiş').inputValue()], ['2025-12-31', '2026-12-23']);
  await dugme(p, 'Panoya kopyala').click();
  await p.locator('.toast').getByText('Panoya kopyalandı: 12 gün').waitFor();
  const metin = (await sahte(app)).pano[0]!, satirlar = metin.split('\n');
  assert.deepEqual(satirlar.filter((x) => x.startsWith('# ')), ['# ARALIK 2026', '# OCAK 2026', '# ARALIK 2025']);
  assert.equal(satirlar.filter((x) => /^- \[[ x]\]/.test(x)).length, 19, 'her çalışma bir kez');
  assert.equal(satirlar.filter((x) => x.includes('Yılın ilk işi: çğıöşü ÇĞİÖŞÜ')).length, 1);
  assert.match(satirlar.find((x) => x.includes('sahte satır'))!, /^- \[ \] \(Süre girilmedi\) /, 'başlığın içindeki kutu işaret sayılmaz');
  // Tarihe dokunmak kendi aralığını seçer.
  await alan(p, 'Başlangıç').fill('2026-01-01');
  assert.equal(await p.getByLabel('Özel tarih aralığı').isChecked(), true);
  await sayim(p).getByText('11 gün · 18 çalışma').waitFor();
});

await dene('kaydı olmayan günlükte neden yazılır, süresi değişen kayıt açık kutuyla çıkar', async ({ app, p }) => {
  await taklit(app, null);
  await dugme(p, 'Dışa aktar').click();
  await p.getByText('Günlükte henüz kayıt yok.').waitFor();
  await p.getByLabel('Tüm kayıtlar').check();
  await p.getByText('Günlükte henüz kayıt yok.').waitFor();
  const id = await komut(p, { type: 'work.add', day: CARSAMBA, title: 'Kart ölçümü', minutes: 120 });
  await komut(p, { type: 'work.mark', id, done: true });
  await sayim(p).getByText('1 gün · 1 çalışma').waitFor();
  assert.match(await onizleme(p), /\n### Çarşamba · 23\.12\.2026 · Mesai girilmedi\n\n- \[x\] \(2 saat\) Kart ölçümü · elle işaretlendi\n$/);
  await komut(p, { type: 'work.edit', id, minutes: 300 });
  await p.locator('.mdview .open').waitFor();
  assert.match(await onizleme(p), /\n- \[ \] \(5 saat\) Kart ölçümü .*GitLab kontrolü gerekli, önceki işaret 2 saat/);
}, { bos: true });

await dene('istatistikler yalnız günlükten açılır, dönünce aynı tarih, süzgeç ve kaydırma yeri durur', async ({ app, p }) => {
  assert.equal(await p.locator('.mast').getByText('İstatistik').count(), 0);
  await dugme(p, 'Ay').click();
  const yer = () => p.evaluate(() => Math.round(document.querySelector('.scroll')!.scrollTop));
  await p.evaluate(() => document.querySelector('.scroll')!.scrollTo(0, 500));
  await otur(p);
  // Sayfa aşağıdayken basılır: düğme görünmese de klavyeyle erişilir.
  await dugme(p, 'İstatistikler').evaluate((x: HTMLElement) => x.click());
  await p.locator('.stats').waitFor();
  assert.deepEqual([await yer(), await dugme(p, /^Tarih aralığı seç/).textContent().then((x) => x!.trim())], [0, '1 – 23 Aralık 2026'], 'istatistik bakılan dönemle açılır');
  await dugme(p, 'Yıl').click();
  await p.locator('.yeargrid').waitFor();
  await p.keyboard.press('Escape');
  await p.locator('.worklog').waitFor();
  await otur(p);
  assert.deepEqual([await yer(), await dugme(p, /^Tarih seç/).textContent()], [500, '1 – 23 Aralık 2026']);
  assert.equal(await p.evaluate(() => (document.activeElement as HTMLElement).dataset.opens), 'stats', 'odak açan düğmede');

  // Aynısı dışa aktarma için de geçerlidir, süzgeç de korunur.
  await boyut(app, 1240, 380);
  await dugme(p, /^GitLab’a girilecekler/).click();
  await p.evaluate(() => document.querySelector('.scroll')!.scrollTo(0, 300));
  await otur(p);
  const once = await yer();
  assert.ok(once > 100, `kaydırma ${once}`);
  await dugme(p, 'Dışa aktar').evaluate((x: HTMLElement) => x.click());
  await p.locator('.export').waitFor();
  await dugme(p, 'Kapat').click();
  await otur(p);
  assert.deepEqual([await yer(), await p.locator('.sieve').getAttribute('aria-pressed')], [once, 'true']);
});

await dene('istatistikler örnekteki toplamları verir, tablo aynı sayıları yazar', async ({ p }) => {
  await dugme(p, 'İstatistikler').click();
  const metin = async (secici: string) => (await p.locator(secici).textContent())!.replace(/\s+/g, ' ').trim();
  const toplam = await metin('.totals');
  assert.match(toplam, /Kayıtlı çalışma 66 sa 40 dk ?· 1 çalışmada süre yok/);
  assert.match(toplam, /Net mesai 65 sa 30 dk ?· 7 gün/);
  assert.match(toplam, /6 sa eksik · 1 gün mesai girilmedi/);
  assert.deepEqual(await p.locator('.share').evaluateAll((all) => all.map((x) => `${x.querySelector('.ell')!.textContent} ${x.querySelector('b')!.textContent}`)), [
    'Sensör Kartı 17 sa 15 dk', 'Motor ECU 16 sa 30 dk', 'Telemetri 10 sa 45 dk', 'Batarya 10 sa', 'Test Standı 7 sa 30 dk', 'Planlayıcı 4 sa 40 dk',
  ]);
  assert.deepEqual(await p.locator('.job').evaluateAll((all) => all.slice(0, 4).map((x) => x.textContent!.replace(/\s+/g, ' ').trim())), [
    'Sensör kartı yerleşimi9 sa', 'Dayanım testi raporu7 sa 30 dk', 'Kayıt sunucusunu kurma5 sa 45 dk', 'Saha testine hazırlık · 2 gün5 sa',
  ]);
  const gitlab = await metin('section[aria-label="Projeler ve GitLab"] .statspart');
  assert.match(gitlab, /Elle işaretledin 55 sa 25 dk/);
  assert.match(gitlab, /Bekleyen 5 kayıt, 11 sa 15 dk/);

  // Her sütunun sayısı yazar, ekran okuyucu bütün bilgiyi alır.
  assert.deepEqual(await p.locator('.colvalue').allTextContents(), ['9 sa', '7 sa', '9 sa', 'İzinli', '11 sa 30 dk', '9 sa', 'Tatil', '7 sa 10 dk', '8 sa', '6 sa']);
  assert.equal(await p.locator('.column').nth(8).getAttribute('aria-label'), '22 Aralık Salı, Kayıtlı 8 sa, Net 9 sa, 1 sa eksik, 1 süresiz');
  assert.equal(await p.locator('.column').nth(7).getAttribute('aria-label'), '21 Aralık Pazartesi, Kayıtlı 7 sa 10 dk, Mesai girilmedi', 'mesaisi olmayan gün net mesaiyle karşılaştırılmaz');
  await dugme(p, 'Tablo').click();
  const tablo = await p.locator('.stats tbody tr').evaluateAll((all) => all.map((x) => [...x.children].map((y) => y.textContent!.trim()).join(' | ')));
  assert.deepEqual([tablo.length, tablo[0], tablo[1], tablo[2], tablo[3]], [
    10, '23 Aralık Çarşamba | 6 sa | 9 sa | 3 sa eksik', '22 Aralık Salı | 8 sa | 9 sa | 1 sa eksik · 1 süresiz', '21 Aralık Pazartesi | 7 sa 10 dk | – | Mesai girilmedi', '20 Aralık Pazar | – | – | Tatil',
  ]);
  await dugme(p, 'Haftalık').click();
  assert.deepEqual(await p.locator('.stats tbody tr').evaluateAll((all) => all.map((x) => [...x.children].slice(1, 3).map((y) => y.textContent!.trim()))), [['21 sa 10 dk', '18 sa'], ['45 sa 30 dk', '47 sa 30 dk']]);
});

await dene('sütun o günü açar, bekleyenler süzülmüş günlüğe götürür', async ({ p }) => {
  await dugme(p, 'İstatistikler').click();
  // Sütunlar tek sekme durağıdır, aralarında oklarla gezilir.
  await p.locator('.column[tabindex="0"]').focus();
  await p.keyboard.press('ArrowLeft');
  await p.keyboard.press('ArrowLeft');
  assert.match(await p.evaluate(() => document.activeElement!.ariaLabel!), /^21 Aralık Pazartesi/);
  assert.equal(await p.locator('.stats').count(), 1, 'oklar dönemi değiştirmez');
  await p.keyboard.press('Enter');
  const gun = p.locator('.workday[data-day="2026-12-21"]');
  await gun.waitFor();
  assert.equal(await gun.getAttribute('data-flash'), 'true');

  await dugme(p, 'İstatistikler').click();
  await dugme(p, /^GitLab’a girilecekleri aç/).click();
  await p.locator('.sieve[aria-pressed=true]').waitFor();
  assert.equal(await p.locator('.workrow').count(), 5);
});

await dene('yılın yoğunluğu, elle seçilen aralık ve boş dönem', async ({ p }) => {
  await komut(p, { type: 'work.add', day: '2025-12-30', title: 'Geçen yılın işi', minutes: 200 });
  await dugme(p, 'İstatistikler').click();
  await dugme(p, 'Yıl').click();
  const duzey = (gun: string) => p.locator(`.yeargrid [data-day="${gun}"]`);
  assert.deepEqual(await Promise.all(['2026-12-23', '2026-12-18', '2026-12-17', '2026-12-13'].map((x) => duzey(x).getAttribute('data-level'))), ['3', '4', '0', '0']);
  assert.equal(await duzey('2026-12-18').getAttribute('aria-label'), '18 Aralık Cuma, 11 sa 30 dk, Tamam');
  assert.equal(await duzey('2026-12-17').getAttribute('aria-label'), '17 Aralık Perşembe, İzinli');
  assert.deepEqual([await p.locator('.yeargrid button').count(), await duzey('2026-12-24').count()], [357, 0], 'yılın başından bugüne, gelecek günler basılmaz');
  assert.match((await p.locator('section[aria-label="2026 yoğunluğu"]').textContent())!, /8 günde 17 çalışma/);
  await dugme(p, 'Önceki dönem').click();
  await p.locator('section[aria-label="2025 yoğunluğu"]').getByText('1 günde 1 çalışma').waitFor();
  assert.equal(await duzey('2025-12-30').getAttribute('data-level'), '2');
  await dugme(p, 'Sonraki dönem').click();

  await dugme(p, /^Tarih aralığı seç/).click();
  const bas = p.locator('.rangepick').getByLabel('Başlangıç'), son = p.locator('.rangepick').getByLabel('Bitiş');
  await bas.fill('2026-12-18');
  await son.fill('2026-12-19');
  await son.press('Tab');
  await p.locator('.totals').getByText('20 sa 30 dk').first().waitFor();
  await son.fill('2026-12-10');
  await son.press('Tab');
  await p.getByText('Bitiş, başlangıçtan önce olamaz.').waitFor();
  assert.match((await p.locator('.totals').textContent())!, /20 sa 30 dk/, 'geçersiz aralık sayıları değiştirmez');
  await son.fill('2026-12-18');
  await son.press('Tab');
  await p.locator('.colvalue').getByText('11 sa 30 dk').waitFor();
  assert.equal(await p.locator('.column').count(), 1);
  await dugme(p, 'Hafta').click();
  for (let i = 0; i < 2; i++) await dugme(p, 'Önceki dönem').click();
  await p.getByText('Bu dönemde yazılmış çalışma ya da mesai yok.').waitFor();
});

await dene('fazla mesai yalnız normal düzen yazılınca hesaplanır', async ({ p }) => {
  await dugme(p, 'İstatistikler').click();
  const kutu = p.locator('section[aria-label="İşler ve fazla mesai"] .statspart');
  await kutu.getByText('Hesaplamak için normal çalışma süreni belirle.').waitFor();
  assert.equal(await kutu.locator('h3 b').count(), 0, 'tahmin edilmez');
  await dugme(p, 'Çalışma düzenini ayarla').click();
  const sure = p.getByLabel('Bir günün normal süresi');
  await sure.fill('9.5');
  await sure.press('Enter');
  await sure.press('Tab');
  await sure.fill('9');
  await sure.press('Tab');
  // Cuma 2 sa 30 dk uzun. Cumartesi 9 saat çalışılmış, normali 5 saat.
  await kutu.locator('h3 b').getByText('6 sa 30 dk').waitFor();
  await kutu.getByText('Normal düzenin Pzt Sal Çar Per Cum, günde 9 sa · Cmt 5 sa.').waitFor();
  await kutu.getByText('Mesaisi girilmemiş 1 gün hesaba girmedi.').waitFor();
  const cumartesi = p.getByLabel('Cumartesinin normal süresi');
  assert.equal(await cumartesi.inputValue(), '5 sa');
  await cumartesi.fill('6');
  await cumartesi.press('Tab');
  await kutu.locator('h3 b').getByText('5 sa 30 dk').waitFor();
  // Boş bırakılınca önerilen süreye döner, normal günlerden çıkınca tamamı fazladır.
  await cumartesi.fill('');
  await cumartesi.press('Tab');
  await kutu.locator('h3 b').getByText('6 sa 30 dk').waitFor();
  assert.equal(await cumartesi.inputValue(), '5 sa');
  await dugme(p, 'Cumartesi').click();
  await kutu.locator('h3 b').getByText('11 sa 30 dk').waitFor();
  assert.equal(await cumartesi.count(), 0);
  await dugme(p, 'Cumartesi').click();
  await kutu.locator('h3 b').getByText('6 sa 30 dk').waitFor();
  await dugme(p, 'Tamam').click();
  // Aynı düzen Ayarlar’da da durur.
  await dugme(p, 'Ayarlar').click();
  assert.equal(await p.getByLabel('Bir günün normal süresi').inputValue(), '9 sa');
  assert.deepEqual([await dugme(p, 'Cumartesi').getAttribute('aria-pressed'), await dugme(p, 'Pazar').getAttribute('aria-pressed'), await p.getByLabel('Cumartesinin normal süresi').inputValue()], ['true', 'false', '5 sa']);
});

await dene('projesiz ve silinmiş projenin işi istatistikte kaybolmaz', async ({ p }) => {
  const s = await kayitlar(p), motor = Object.values(s.projects).find((x) => x.name === 'Motor ECU')!.id;
  await komut(p, { type: 'work.add', day: CARSAMBA, title: 'Ofis taşınması', minutes: 100 });
  await komut(p, { type: 'project.remove', id: motor });
  await dugme(p, 'İstatistikler').click();
  const paylar = await p.locator('.share').evaluateAll((all) => all.map((x) => `${x.querySelector('.ell')!.textContent} ${x.querySelector('b')!.textContent}`));
  assert.ok(paylar.includes('Motor ECU 16 sa 30 dk'), paylar.join(', '));
  assert.ok(paylar.includes('Projesiz 1 sa 40 dk'), paylar.join(', '));
});
