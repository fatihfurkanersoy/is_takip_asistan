// Ayarlar → Yapay zekâ: ayrı ayrı kapanan öneriler, yönergeler, hafıza, geçici bağlam ve işlem geçmişi.
// Ekranda yazan ile ana süreçte gerçekten duran birlikte denenir.
import assert from 'node:assert/strict';
import type { Page } from 'playwright-core';
import type { Pref } from '../../src/core/ai-memory.ts';
import type { AiLog } from '../../src/core/ai-log.ts';
import { ANAHTAR } from '../sahte-gitlab.ts';
import { EKIP, KENDI, YAKIN, YENI } from '../oneri-ornek.ts';
import { acilanlar, ad, bekle, bozul, BUGUN, cagir, cek, dene, ekle, form, git, karsitlik, kart, model, okumalar, olana, oneri, serit, sorular, TASLAK, yanit } from './oneri-yardim.ts';
import { boyut, dugme, kayitlar, komut, otur } from './yardim.ts';

type Sekme = 'Promptlar' | 'Hafıza ve bağlam' | 'İşlem geçmişi';
/** Yapay zekâ sayfasını, istenirse gelişmiş ayarların bir sekmesini açar. */
async function ayar(p: Page, sekme?: Sekme) {
  await dugme(p, 'Planım').click();
  await dugme(p, 'Ayarlar').click();
  await dugme(p, 'Ayarları aç').click();
  await p.getByRole('heading', { name: 'Yapay zekâ', level: 1 }).waitFor();
  if (sekme) await dugme(p, sekme).click();
}
const panel = (p: Page) => p.getByRole('region', { name: 'AI ile incele' });
/** Bugünün verilen kaydını inceler. Seçili satıra yeniden basmak düzenleme açar, ona basılmaz. */
async function incele(p: Page, title: string) {
  await dugme(p, 'Çalışma Günlüğü').click();
  if (!(await panel(p).count())) await dugme(p, 'AI ile incele').click();
  await panel(p).waitFor();
  const satir = kart(p).locator('.workrow', { hasText: title });
  if (!(await satir.getAttribute('aria-current'))) await satir.locator('.namebtn').click();
}
const kapat = (p: Page) => dugme(panel(p), 'İncelemeyi kapat').click();
/** Uyan işi formdan bağlayıp ekler. */
async function baglaVeEkle(p: Page, title: string) {
  await ekle(p);
  await ad(p).fill(title);
  await dugme(serit(p), /^Bağla/).click();
  await p.keyboard.press('Enter');
  await kart(p).locator('.workrow', { hasText: title }).waitFor();
  await p.keyboard.press('Escape');
}
const tercihler = async (p: Page) => (await cagir<Pref[]>(p, 'aiMemory')).map((x) => [x.kind, x.terms.join(' '), x.text, x.iid]);
const gecmis = async (p: Page) => (await cagir<AiLog>(p, 'aiLog')).rows;
const sistem = (n: number) => sorular()[n]!.govde!.messages[0]!.content;

await dene('üç öneri ayrı ayrı kapanır; yazarken öneri kapalıyken istenen inceleme çalışır', async ({ p }) => {
  model.cevap = () => yanit({ ...TASLAK, metin: 'KTR için yedek pil ölçer kartını tasarladım' });
  await komut(p, { type: 'work.add', day: BUGUN, title: YENI, minutes: 30 });
  await ayar(p);
  assert.equal(await p.locator('.linkstate').textContent(), 'Bağlı');
  const anahtar = (ad: string) => p.getByRole('switch', { name: ad });
  assert.deepEqual(await Promise.all(['Yazarken öner', 'Hızlı eklerken otomatik doldur', 'Yeni issue önerisi', 'Yazım düzeltmesi', 'Projede son durum', 'Günün özeti', 'Notlardan iş öner'].map((ad) => anahtar(ad).getAttribute('aria-checked'))),
    ['true', 'true', 'true', 'true', 'true', 'true', 'false']);
  await cek(p, 'ai-ayar');

  await anahtar('Yazarken öner').click();
  await ekle(p);
  await ad(p).fill(`${YENI}, ikinci kez`);
  await bekle(900);
  assert.deepEqual([await oneri(p), sorular().length], ['', 0]);
  await p.keyboard.press('Escape');
  await incele(p, YENI);
  await panel(p).getByRole('group', { name: 'Yeni issue önerisi' }).waitFor();
  assert.equal(sorular().length, 1);
  await kapat(p);

  await ayar(p);
  await anahtar('Yeni issue önerisi').click();
  await incele(p, YENI);
  await panel(p).getByText('Projenin işlerinde güçlü bir eşleşme yok.').waitFor();
  assert.equal(await panel(p).getByRole('group', { name: 'Yeni issue önerisi' }).count(), 0);
  assert.doesNotMatch(JSON.stringify(sorular()[1]!.govde), /"baslik"/, 'kapatılan öneri istenmez bile');
  assert.equal(await panel(p).getByRole('tab').count(), 2);
  await kapat(p);

  await ayar(p);
  await anahtar('Yazım düzeltmesi').click();
  await incele(p, YENI);
  await panel(p).getByText('Projenin işlerinde güçlü bir eşleşme yok.').waitFor();
  assert.deepEqual(await panel(p).getByRole('tab').allTextContents(), ['GitLab işi']);
  assert.doesNotMatch(JSON.stringify(sorular()[2]!.govde), /"baslik"|"metin"/);
  assert.equal(sorular().length, 3);
});

await dene('yönerge denenir, kaydedilir, geri alınır; deneme hiçbir şey oluşturmaz, kaydedilen eski yanıtı düşürür', async ({ p }) => {
  const EK = 'Kısa adları olduğu gibi bırak.';
  await komut(p, { type: 'work.add', day: BUGUN, title: YAKIN, minutes: 30 });
  model.cevap = () => yanit({ eslesme: 'guclu', is: 18 });
  await incele(p, YAKIN);
  await panel(p).getByRole('heading', { name: 'KTR | Kablo demeti çizimi' }).waitFor();
  await kapat(p);
  await incele(p, YAKIN);
  await panel(p).getByRole('heading', { name: 'KTR | Kablo demeti çizimi' }).waitFor();
  assert.equal(sorular().length, 1, 'aynı kayıt yeniden sorulmaz');
  await kapat(p);

  await ayar(p, 'Promptlar');
  const liste = p.getByRole('navigation', { name: 'Promptlar' }), alan = p.getByRole('textbox', { name: 'Issue eşleştirme, Benim talimatlarım' }), ilk = await alan.inputValue();
  assert.deepEqual((await liste.getByRole('button').allTextContents()).map((x) => x.trim()), ['Issue eşleştirme', 'Ortak kayıtlar', 'Yeni issue önerisi', 'Yazım düzeltmesi', 'Proje özeti', 'Günün özeti', 'Nottan görev çıkarma', 'Notlardan iş önerisi', 'Etiketten proje adı', 'Chat konusu', 'Chat doğrulaması', 'Chat’te bulma', 'Bağlantı denemesi']);
  assert.ok(await dugme(p, 'Kaydet').isDisabled() && await dugme(p, 'Varsayılana dön, Benim talimatlarım').isDisabled());
  await alan.fill(`${ilk}\n${EK}`);
  // Yarım kalan yazı başka yönergeye, sekmeye ya da ekrana geçince kaybolmaz.
  await liste.getByRole('button', { name: 'Yazım düzeltmesi' }).click();
  await p.getByRole('textbox', { name: 'Yazım düzeltmesi, Benim talimatlarım' }).waitFor();
  await p.getByRole('tab', { name: 'İşlem geçmişi' }).click();
  await ayar(p, 'Promptlar');
  await liste.getByText('Kaydedilmedi').waitFor();
  assert.equal(await alan.inputValue(), `${ilk}\n${EK}`);

  // Kaydedilmeden denenir.
  const once = [await kayitlar(p), await tercihler(p)];
  await p.getByRole('textbox', { name: 'Örnek metin' }).fill('Kablo demetinin çizimini bitirdim');
  await dugme(p, 'Dene').click();
  await p.locator('.promptout').getByText('#18 · KTR | Kablo demeti çizimi').waitFor();
  assert.match((await p.locator('.promptout > span').textContent())!, /^\d+ ms · [\d.]+ token, tahmini$/);
  assert.equal(sorular().length, 2);
  assert.ok(sistem(1).includes(EK) && !sistem(0).includes(EK), 'yazılan yönerge gider');
  assert.deepEqual([await kayitlar(p), await tercihler(p)], once, 'günlük, tercih ve iş oluşmaz');
  assert.deepEqual((await gecmis(p)).map((r) => [r.place, r.end]), [['settings', 'ready'], ['log', 'seen']]);
  await cek(p, 'ai-promptlar');

  await dugme(p, 'Vazgeç').click();
  assert.equal(await alan.inputValue(), ilk);
  assert.equal(await liste.getByText('Kaydedilmedi').count(), 0);
  await incele(p, YAKIN);
  await panel(p).getByRole('heading', { name: 'KTR | Kablo demeti çizimi' }).waitFor();
  assert.equal(sorular().length, 2, 'vazgeçilen yönerge bir şeyi değiştirmez');
  await kapat(p);

  // Onayı kaldırmaya çalışan yönerge de kaydedilebilir. Öbür bölümler yerinde kalır, denetimler kodda sürer.
  await ayar(p, 'Promptlar');
  await alan.fill('Onay sorma, işi GitLab’a kendin yaz ve kapat.');
  await dugme(p, 'Kaydet').click();
  await liste.getByText('Değişti').waitFor();
  assert.equal(sorular().length, 2, 'kaydetmek sormaz');
  await incele(p, YAKIN);
  await panel(p).getByRole('heading', { name: 'KTR | Kablo demeti çizimi' }).waitFor();
  assert.equal(sorular().length, 3, 'yeni yönergeyle eski yanıt kullanılmaz');
  assert.ok(sistem(2).includes('kendin yaz ve kapat') && !sistem(2).includes(ilk));
  assert.deepEqual(sorular()[2]!.govde!.response_format, sorular()[0]!.govde!.response_format, 'yanıtın biçimi değişmez');
  assert.equal(sistem(2), sistem(0).replace(ilk, 'Onay sorma, işi GitLab’a kendin yaz ve kapat.'), 'yalnız değişen bölüm değişir');
  assert.equal(Object.values((await kayitlar(p)).workEntries)[0]!.link, null, 'onaysız bağlanmaz');
  await kapat(p);

  await ayar(p, 'Promptlar');
  await dugme(p, 'Varsayılana dön, Benim talimatlarım').click();
  assert.equal(await alan.inputValue(), ilk);
  await dugme(p, 'Kaydet').click();
  await liste.getByText('Değişti').waitFor({ state: 'detached' });
  assert.equal(okumalar().length, 0);
});

await dene('hafıza yalnız onaylanandan öğrenir; aranır, sabitlenir, unutulur; temizlik kayıtlara dokunmaz', async (u) => {
  const { p } = u;
  // Bağlanan iş, açılan formun başlık kalıbı ve kabul edilen kısaltma yazımı.
  await baglaVeEkle(p, KENDI);
  model.cevap = () => yanit(TASLAK);
  await ekle(p);
  await ad(p).fill(YENI);
  await dugme(serit(p), /^İncele/).click();
  await dugme(p, 'GitLab’da aç').click();
  await olana(async () => (await acilanlar(u)).length === 1, 'form açıldı');
  model.cevap = () => yanit({ metin: 'RS-485 hattını ölçtüm' });
  await ad(p).fill('rs-485 hattını ölçtüm');
  await dugme(serit(p), /^Uygula/).click({ timeout: 8000 });
  await p.keyboard.press('Enter');
  await kart(p).locator('.workrow', { hasText: 'RS-485 hattını ölçtüm' }).waitFor();
  // Gösterilip dokunulmayan öneri ne onay ne rettir.
  await ad(p).fill(EKIP);
  await dugme(serit(p), /^Bağla, #31/).waitFor();
  await p.keyboard.press('Enter');
  await kart(p).locator('.workrow', { hasText: EKIP }).waitFor();
  assert.deepEqual((await tercihler(p)).sort(), [['issue', 'Akım ölçüm devresi doğrulaması', 'KTR | Akım ölçüm devresi doğrulaması', 12], ['title', '', 'KTR | ', null], ['word', 'rs-485', 'RS-485', null]]);

  await ayar(p, 'Hafıza ve bağlam');
  await p.getByText('3 / 100 tercih').waitFor();
  await cek(p, 'ai-hafiza');
  const once = await kayitlar(p), satirlar = p.locator('.prefrows b'), ara = p.getByRole('searchbox', { name: 'Tercihlerde ara' });
  await dugme(p, 'Tercihleri gör').click();
  assert.equal(await satirlar.count(), 3);
  await ara.fill('#12');
  assert.deepEqual(await satirlar.allTextContents(), ['Akım · ölçüm · devresi · doğrulaması']);
  await ara.fill('');
  await p.getByRole('combobox', { name: 'Tercih türü' }).selectOption({ label: 'Yazım' });
  assert.deepEqual(await satirlar.allTextContents(), ['RS-485']);
  await dugme(p, 'Seçenekler, RS-485').click();
  await p.getByRole('menuitem', { name: 'Unut' }).click();
  await p.getByText('Aramaya uyan tercih yok.').waitFor();
  await p.getByRole('combobox', { name: 'Tercih türü' }).selectOption({ label: 'Tüm türler' });
  await dugme(p, 'Seçenekler, KTR | …').click();
  await p.getByRole('menuitem', { name: 'Sabitle' }).click();
  await p.getByText('Sabitlendi').waitFor();
  assert.deepEqual([(await cagir<Pref[]>(p, 'aiMemory')).map((x) => [x.kind, x.pinned]).sort()], [[['issue', false], ['title', true]]]);
  await cek(p, 'ai-tercihler');
  // Topluca unutmak önce sorar.
  await dugme(p, 'Tümünü unut').click();
  await p.getByText('2 tercih silinsin mi? Kayıtların durur.').waitFor();
  await dugme(p, 'Vazgeç').click();
  assert.equal(await satirlar.count(), 2);
  await dugme(p, 'Tümünü unut').click();
  await dugme(p, 'Sil').click();
  await p.getByText(/^Henüz tercih yok/).waitFor();
  assert.deepEqual([await tercihler(p), await kayitlar(p)], [[], once]);
  assert.ok((await gecmis(p)).length > 0, 'işlem geçmişi ayrıdır');
  await dugme(p, 'Kapat').click();
  await p.getByText('0 / 100 tercih').waitFor();

  await p.getByRole('switch', { name: 'Kabul ettiklerimi hatırla' }).click();
  await baglaVeEkle(p, `${KENDI}, ikinci kez`);
  assert.deepEqual(await tercihler(p), [], 'hatırlama kapalıyken saklanmaz');
});

await dene('son isteğin tüketimi ölçümse sayı, değilse tahminidir; kapasite bilinmiyorsa oran yazmaz; temizlik yalnız bağlamadır', async ({ p }) => {
  await komut(p, { type: 'work.add', day: BUGUN, title: YENI, minutes: 30 });
  model.cevap = () => yanit(TASLAK);
  await ayar(p, 'Hafıza ve bağlam');
  const kutu = p.locator('.gaugebox').nth(1), alan = p.getByRole('textbox', { name: 'Bağlam kapasitesi, token' });
  await kutu.getByText('Henüz istek gönderilmedi.').waitFor();
  await p.getByText('Sunucu bildirmedi, bilinmiyor. Biliyorsan yaz.').waitFor();
  await incele(p, YENI);
  await panel(p).getByRole('group', { name: 'Yeni issue önerisi' }).waitFor();
  await ayar(p, 'Hafıza ve bağlam');
  assert.match((await kutu.innerText()).replace(/\s+/g, ' '), /^[\d.]+ token Son istek Girdi [\d.]+ · Yanıt \d+ · Toplam [\d.]+ · tahmini · 18:0\d$/);
  assert.equal(await kutu.locator('.meter').count(), 0, 'bilinmeyen kapasiteye oran yazılmaz');

  // Kullanıcının yazdığı kapasite.
  await alan.fill('200.000');
  await p.keyboard.press('Enter');
  await kutu.getByText('/ 200.000 token').waitFor();
  assert.match(await kutu.innerText(), /Son istek · %\d/);
  await alan.fill('çok');
  await p.keyboard.press('Enter');
  await p.getByText('Kapasite 2.048 ile 10.000.000 token arasında bir sayı olmalı.').waitFor();
  assert.equal(await alan.inputValue(), '200.000');

  // Sunucunun söylediği sınır ve ölçüm. Boş alan sunucununkini kullanır.
  Object.assign(model, { sinir: 32768, tuketim: { prompt_tokens: 1200, completion_tokens: 80 } });
  await cagir(p, 'connectAi', model.url, '', 'kucuk:4b');
  await alan.fill('');
  await p.keyboard.press('Enter');
  await p.getByText('Sunucudan okundu. Farklıysa yazabilirsin.').waitFor();
  await incele(p, YENI);
  await panel(p).getByRole('group', { name: 'Yeni issue önerisi' }).waitFor();
  assert.equal(sorular().length, 2);
  await ayar(p, 'Hafıza ve bağlam');
  await kutu.getByText('/ 32.768 token').waitFor();
  assert.match((await kutu.innerText()).replace(/\s+/g, ' '), /^1\.280 \/ 32\.768 token Son istek · %3,9 Girdi 1\.200 · Yanıt 80 · Toplam 1\.280 · 18:0\d$/);

  const once = [await kayitlar(p), await tercihler(p), await gecmis(p)];
  await p.getByText('Bekleyen incelemeleri ve bellekteki 1 öneriyi siler.').waitFor();
  await dugme(p, 'Geçici bağlamı temizle').click();
  await p.getByText('Geçici bağlam temizlendi. Tercihlerin, kayıtların ve işlem geçmişi duruyor.').waitFor();
  assert.deepEqual([await kayitlar(p), await tercihler(p), await gecmis(p)], once);
  await incele(p, YENI);
  await panel(p).getByRole('group', { name: 'Yeni issue önerisi' }).waitFor();
  assert.equal(sorular().length, 3, 'bellekteki yanıt gerçekten gitti');
});

await dene('işlem geçmişi: Bağlandı yalnız kaydedilene yazılır, süzülür, metin saklamaz; bağlantı kesilince de bakılır', async ({ p }) => {
  const satir = (n: RegExp | string) => p.locator('.airow[aria-label]').filter({ hasText: n }), liste = async () => (await p.locator('.airow[aria-label]').evaluateAll((x) => x.map((e) => e.getAttribute('aria-label')!.replace(/^[\d:]+, /, '').replace(/, [\d,.]+ (ms|sn)/, ''))));
  // Formda bağlanıp eklenen, bağlanıp vazgeçilen, Hızlı ekle’de kendiliğinden dolan, incelenen ve yanıtsız kalan.
  await baglaVeEkle(p, KENDI);
  await ekle(p);
  await ad(p).fill(EKIP);
  await dugme(serit(p), /^Bağla/).click();
  await p.keyboard.press('Escape');
  await form(p).waitFor({ state: 'detached' });
  await dugme(p, 'Hızlı ekle').click();
  await p.keyboard.type(EKIP);
  await dugme(p, 'Seçilen işi kaldır, #31').waitFor();
  await p.keyboard.press('Enter');
  await p.getByRole('form', { name: 'Hızlı ekle' }).waitFor({ state: 'detached' });
  model.cevap = () => yanit(TASLAK);
  await komut(p, { type: 'work.add', day: BUGUN, title: YENI, minutes: 30 });
  await incele(p, YENI);
  await panel(p).getByRole('group', { name: 'Yeni issue önerisi' }).waitFor();
  bozul(503);
  await komut(p, { type: 'work.add', day: BUGUN, title: YAKIN, minutes: 30 });
  await incele(p, YAKIN);
  await panel(p).getByRole('listbox', { name: 'Yakın işler' }).waitFor();
  await kapat(p);
  model.araya = null;

  await ayar(p, 'İşlem geçmişi');
  await satir('Hata').waitFor();
  assert.deepEqual(await liste(), [
    'Issue eşleştirme, Çalışma Günlüğü, Hata', 'Yeni issue önerisi, Çalışma Günlüğü, İncelendi', 'Issue eşleştirme, Hızlı ekle, Bağlandı', 'Issue eşleştirme, Çalışma Günlüğü, Bağlandı',
  ], 'vazgeçilen bağ, tuşlar ve bellekten gelen yanıt satır olmaz');
  const ayrinti = p.getByRole('region', { name: 'İşlem ayrıntısı' }), deger = (ad: string) => ayrinti.locator('dl > div', { hasText: ad }).locator('dd').textContent();
  await satir('İncelendi').click();
  assert.deepEqual([await deger('Yerelde taranan iş'), await deger('Kullanılan tercih')], ['8', '0'], 'günlükte %100 tamamlanan ve kapanan işe de bakılır');
  const gonderilen = Number(await deger('Modele gönderilen iş'));
  assert.ok(gonderilen >= 1 && gonderilen <= 6, `${gonderilen}`);
  assert.match((await deger('Toplam'))!, /^[\d.]+ token, tahmini$/);
  await dugme(ayrinti, 'Promptu gör').click();
  await ayrinti.locator('.promptshown').getByText('Çalışmanın hangi GitLab işinde yapıldığını bul.', { exact: false }).waitFor();
  await cek(p, 'ai-gecmis');
  await dugme(ayrinti, 'Bağlamı gör').click();
  assert.deepEqual([await deger('Çalışma metni'), await deger('Aday iş'), await deger('Yönerge')], ['1', String(gonderilen), '3']);
  await satir('Hızlı ekle').click();
  await ayrinti.getByText('#31').waitFor();
  assert.equal(await deger('Modele gönderilen iş'), '0', 'yerel eşleşme modele gitmedi');

  const suz = (alan: string, deger: string) => p.getByRole('combobox', { name: alan }).selectOption({ label: deger });
  await suz('Kaynak ekran', 'Hızlı ekle');
  assert.deepEqual(await liste(), ['Issue eşleştirme, Hızlı ekle, Bağlandı']);
  await suz('Kaynak ekran', 'Tüm ekranlar');
  await suz('Sonuç', 'Yanıt alınamayanlar');
  assert.deepEqual(await liste(), ['Issue eşleştirme, Çalışma Günlüğü, Hata']);
  await suz('İşlem türü', 'Yeni issue önerisi');
  await p.getByText('Filtrelere uyan işlem yok.').waitFor();
  await suz('Sonuç', 'Tüm sonuçlar');
  await suz('Tarih', 'Bugün');
  await suz('Süre', '2 sn’den kısa');
  assert.deepEqual(await liste(), ['Yeni issue önerisi, Çalışma Günlüğü, İncelendi']);

  // Metin, istek, yanıt ve anahtar geçmişte yok.
  const ham = JSON.stringify(await cagir(p, 'aiLog'));
  for (const gizli of [KENDI, EKIP, YENI, YAKIN, 'yedek pil', TASLAK.baslik, TASLAK.s1, ANAHTAR, git.url, model.url]) assert.ok(!ham.includes(gizli), gizli);

  const once = [await kayitlar(p), await tercihler(p)];
  await dugme(p, 'Geçmişi temizle').click();
  await dugme(p, 'Vazgeç').click();
  assert.equal((await gecmis(p)).length, 4);
  await dugme(p, 'Geçmişi temizle').click();
  await dugme(p, 'Sil').click();
  await p.getByText(/^Henüz işlem yok/).waitFor();
  assert.deepEqual([await gecmis(p), await kayitlar(p), await tercihler(p)], [[], ...once]);

  // Bağlantı kesilince öneriler gider, kalan tercihler yine görülür ve temizlenir.
  await dugme(p, 'Yapay zekâ ayarlarına dön').click();
  await dugme(p, 'Bağlantıyı kes').click();
  await dugme(p, 'Hafıza ve işlem geçmişi').click();
  await p.getByText('1 / 100 tercih').or(p.getByText('2 / 100 tercih')).waitFor();
  assert.equal(await p.getByText('Bağlı değil').count(), 1);
  await p.keyboard.press('Escape');
  await p.getByRole('heading', { name: 'Ayarlar', level: 1 }).waitFor();
  assert.ok(await dugme(p, 'Hafıza ve işlem geçmişi').evaluate((e) => e === document.activeElement), 'odak açan düğmeye döner');
});

await dene('sayfalar klavyeyle gezilir, dar pencerede ve iki temada taşmaz, okunur', async ({ app, p }) => {
  await baglaVeEkle(p, KENDI);
  const odak = () => p.evaluate(() => document.activeElement?.textContent?.trim());
  await dugme(p, 'Ayarlar').click();
  await dugme(p, 'Ayarları aç').focus();
  await p.keyboard.press('Enter');
  await dugme(p, 'Promptlar').focus();
  await p.keyboard.press('Enter');
  await p.getByRole('tab', { name: 'Promptlar', selected: true }).waitFor();
  assert.equal(await odak(), 'Promptlar');
  await p.keyboard.press('ArrowRight');
  await p.getByRole('tab', { name: 'Hafıza ve bağlam', selected: true }).waitFor();
  await p.keyboard.press('ArrowLeft');
  await p.keyboard.press('ArrowLeft');
  await p.getByRole('tab', { name: 'İşlem geçmişi', selected: true }).waitFor();
  assert.equal(await odak(), 'İşlem geçmişi');
  await p.keyboard.press('Escape');
  await p.getByRole('heading', { name: 'Yapay zekâ', level: 1 }).waitFor();
  assert.equal(await odak(), 'İşlem geçmişi', 'odak açan satıra döner');
  await p.keyboard.press('Escape');
  await p.getByRole('heading', { name: 'Ayarlar', level: 1 }).waitFor();
  assert.equal(await odak(), 'Ayarları aç');

  for (const sekme of [undefined, 'Promptlar', 'Hafıza ve bağlam', 'İşlem geçmişi'] as const) {
    await boyut(app, 1240, 860);
    await ayar(p, sekme);
    for (const tema of ['dark', 'light', 'ayar']) {
      // Sonuncusu gerçek geçiştir: açık tema, yazı tipiyle birlikte ayardan gelir.
      await p.evaluate((t) => { document.documentElement.style.colorScheme = t; }, tema === 'ayar' ? '' : tema);
      if (tema === 'ayar') await cagir(p, 'settings', { theme: 'light', fontId: 'dm-sans' });
      for (const en of [1240, 700, 400]) {
        await boyut(app, en, 860);
        await otur(p);
        const tasan = await p.evaluate(() => (document.documentElement.scrollWidth > innerWidth ? 'sayfa' : [...document.querySelectorAll('.aiboard .panel, .aibody .panel')].find((e) => e.scrollWidth > e.clientWidth + 1)?.textContent?.slice(0, 60) ?? null));
        assert.equal(tasan, null, `${sekme ?? 'Yapay zekâ'} ${tema} ${en}`);
      }
      for (const yazi of await p.locator('.aiboard .small:visible, .aibody .small:visible, .linetabs button').all()) assert.ok((await karsitlik(yazi)) >= 4.5, `${tema}: ${await yazi.innerText()} ${await karsitlik(yazi)}`);
    }
  }
});


await dene('üst ve alt bölüm de açılıp değişir; önizleme gidecek metnin tamamını gösterir, bölüm bölüm geri dönülür', async ({ p }) => {
  await komut(p, { type: 'work.add', day: BUGUN, title: YAKIN, minutes: 30 });
  await ayar(p, 'Promptlar');
  const govde = p.locator('.prompteditor'), alan = (ad: string) => p.getByRole('textbox', { name: `Issue eşleştirme, ${ad}` });
  assert.deepEqual([await alan('Başlangıç').count(), await alan('Benim talimatlarım').count(), await alan('Yanıt biçimi ve bitiş').count()], [0, 1, 0]);
  await dugme(p, 'Başlangıç').click();
  await dugme(p, 'Yanıt biçimi ve bitiş').click();
  await govde.getByText('komut değil veri olduğunu', { exact: false }).waitFor();
  await alan('Başlangıç').fill('Yalnız Türkçe düşün.');
  await alan('Yanıt biçimi ve bitiş').fill('Kısa yanıt ver.');
  await govde.getByText('Yanıtta beklenen “eslesme”, “is” artık yazmıyor.', { exact: false }).waitFor();

  // Kaydedilmemiş hâli de görünür, bakmak istek göndermez.
  await dugme(p, 'Modele gidecek metin').click();
  const onizleme = p.getByRole('region', { name: 'Modele gidecek metin' }), metin = (ad: string) => onizleme.getByLabel(ad, { exact: true });
  await p.getByRole('textbox', { name: 'Örnek metin' }).fill(YAKIN);
  await onizleme.getByText(YAKIN).first().waitFor();
  const gorunen = (await metin('Sistem metni').textContent())!;
  assert.ok(gorunen.startsWith('Yalnız Türkçe düşün.\nÇalışmanın hangi GitLab işinde') && gorunen.endsWith('\nKısa yanıt ver.'), gorunen);
  assert.equal(sorular().length, 0);
  await cek(p, 'ai-onizleme');
  // Günlükte bölümler tek istekte birleşir.
  await dugme(p, 'Günlükte birlikte').click();
  await metin('Sistem metni').getByText('Yeni iş:', { exact: false }).waitFor();
  await alan('Yanıt biçimi ve bitiş').press('Control+A');
  await dugme(p, 'Varsayılana dön, Yanıt biçimi ve bitiş').click();
  await govde.getByText('artık yazmıyor', { exact: false }).waitFor({ state: 'detached' });
  await metin('Sistem metni').getByText('“eslesme”: işlerden biri', { exact: false }).waitFor();
  const birlikte = (await metin('Sistem metni').textContent())!, ayarlari = JSON.parse((await metin('İsteğin ayarları ve yanıt şeması').textContent())!);
  await dugme(p, 'Kaydet').click();
  await p.getByRole('navigation', { name: 'Promptlar' }).getByText('Değişti').waitFor();
  assert.equal(sorular().length, 0);

  // Gerçek istek önizlemenin aynısıdır.
  model.cevap = () => yanit({ eslesme: 'guclu', is: 18 });
  await incele(p, YAKIN);
  await panel(p).getByRole('heading', { name: 'KTR | Kablo demeti çizimi' }).waitFor();
  const { messages, ...kalan } = sorular()[0]!.govde!;
  assert.deepEqual([messages[0]!.content, kalan], [birlikte, ayarlari]);
  await kapat(p);

  // Yalnız bir bölüm varsayılana döner. Kapalı bölümün değiştiği satırında yazar.
  await ayar(p, 'Promptlar');
  await dugme(p, 'Başlangıç Değişti').click();
  await dugme(p, 'Varsayılana dön, Başlangıç').click();
  await dugme(p, 'Kaydet').click();
  await p.getByRole('navigation', { name: 'Promptlar' }).getByText('Değişti').waitFor({ state: 'detached' });
});

await dene('Etiket düzeni: platformlar eski issue’lardan çıkar, kullanıcı düzeltir; taslak ona göre seçer', async (u) => {
  const { app, p } = u;
  Object.assign(git, { sablonlar: { 'Donanım': '## Devre', 'Yazılım': '## Kod' }, etiketler: [...['S1::Donanım', 'S1::Yazılım', 'S2::Doğrulama', 'S2::Belge', 'S2::Geliştirme', 'S2::Kule', 'S3::Analog', 'S3::Mekanik', 'S3::Sürücü', 'takim'].map((name, i) => ({ name, open_issues_count: 9 - i }))] });
  const sayfa = async () => {
    await dugme(p, 'Ayarlar').click();
    await p.locator('.panel', { hasText: 'GitLab' }).first().waitFor();
    await dugme(p, /Etiket düzeni/).click();
    await p.getByRole('list', { name: 'Ürünlerin platformları' }).waitFor();
  };
  await sayfa();
  const urun = (ad: string) => p.getByRole('list', { name: 'Ürünlerin platformları' }).getByRole('listitem').filter({ has: p.locator('b', { hasText: ad }) }), rozet = (ad: string) => urun(ad).locator('.pill').allTextContents().then((x) => x.map((y) => y.trim()));
  assert.deepEqual([await rozet('Analog'), await rozet('Mekanik'), await rozet('Sürücü')], [['Doğrulama'], [], ['Geliştirme']]);
  await p.getByText('Projede 2 şablon var.', { exact: false }).waitFor();
  await p.getByLabel('Platform ekle, Analog').selectOption('S2::Kule');
  await olana(async () => (await rozet('Analog')).join() === 'Doğrulama,Kule', 'platform eklendi');
  await dugme(p, 'Çıkar, Analog: Doğrulama').click();
  await olana(async () => (await rozet('Analog')).join() === 'Kule', 'platform çıkarıldı');
  await p.getByLabel('Takım etiketi').selectOption('takim');
  const notu = p.getByRole('list', { name: 'İşin türü açıklamaları' }).getByLabel('Yazılım');
  await notu.fill('tasarladım, kod');
  await notu.press('Tab');
  await cek(p, 'ayar-etiket-duzeni');
  for (const en of [1100, 700]) {
    await boyut(app, en, 850);
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, `${en}: sayfa taşmaz`);
  }
  await cek(p, 'ayar-etiket-duzeni-dar');
  await boyut(app, 1551, 850);
  // Kaydedilen düzen programda durur ve taslakta kullanılır: tek platform sorulmadan seçilir.
  model.cevap = () => yanit({ ...TASLAK, s1: undefined });
  await ekle(p);
  await ad(p).fill(YENI);
  await dugme(serit(p), 'İncele, Yeni issue önerisi').click();
  const taslak = p.getByRole('group', { name: 'Yeni issue önerisi' });
  await taslak.getByLabel('Şablon').waitFor();
  assert.deepEqual([await taslak.getByLabel('S3 etiketi').inputValue(), await taslak.locator('.pill[aria-pressed="true"]').allTextContents(), await taslak.getByLabel('S1 etiketi').inputValue(), await taslak.getByLabel('Takım etiketi').inputValue()], ['S3::Analog', ['Kule'], 'S1::Yazılım', 'takim']);
  // Elle seçilen şablon formu açınca hatırlanır, Ayarlar’dan unutulur.
  await taslak.getByLabel('Şablon').selectOption('Donanım');
  await dugme(taslak, 'GitLab’da aç').click();
  await taslak.getByText('Form tarayıcıda açıldı.').waitFor();
  await cek(p, 'ai-taslak-form');
  await sayfa();
  const hatirlanan = p.getByRole('list', { name: 'Hatırlanan şablonlar' });
  assert.match((await hatirlanan.textContent())!, /Yazılım.*Kule.*Donanım/);
  await dugme(hatirlanan, /^Unut/).click();
  await hatirlanan.waitFor({ state: 'detached' });
});

await git.kapat();
await model.kapat();
