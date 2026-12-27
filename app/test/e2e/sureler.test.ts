// GitLab süreleri: eşitleme, tikle gönderme, işareti kaldırma, silme ve gizleme, uyarı paneli, zil ve eksik izin. Hepsi sahte GitLab ile.
import type { ServerResponse } from 'node:http';
import assert from 'node:assert/strict';
import { cek, dene, dugme, git, gunluk, kayit, kutu, madde, okundu, ornekHafta, panel, projeler, satir, sunucuda, sure, uyarilar, yaz, yazilan } from './sure-yardim.ts';
import { cagir, kayitlar, komut } from './yardim.ts';
import { olana } from '../bekle.ts';
import { ahmet } from '../ekip-ornek.ts';
import { sahteIs } from '../sahte-gitlab.ts';

const durum = (p: Parameters<typeof satir>[0], ad: string) => satir(p, ad).locator('.sync').innerText();
const isaret = (p: Parameters<typeof satir>[0], ad: string) => kutu(p, ad).getAttribute('aria-checked');
const kapat = (p: Parameters<typeof satir>[0]) => panel(p).getByRole('button', { name: 'Kapat' }).click();

await dene('günlük açılınca eşitlenir: eksik olan eklenir, farklı olan uyarır, zile tek bildirim düşer', ornekHafta, async ({ p }) => {
  assert.deepEqual([await durum(p, 'Sunucu bakımı desteği'), await isaret(p, 'Sunucu bakımı desteği')], ['GitLab’dan', 'true']);
  assert.deepEqual([await durum(p, 'Sürücü kartı testleri'), await isaret(p, 'Sürücü kartı testleri')], ['GitLab’da 30 dk eksik', 'mixed']);
  assert.equal(await satir(p, 'Isıl test ve raporu').locator('.sync').count(), 0, 'eşleşen satırda yazı yoktur');
  assert.equal(await p.locator('.gitlabcard > :first-child span').innerText(), '20 / 22 eşleşti');
  await p.locator('.gitlabcard').getByText('Son kontrol 13.42').waitFor();

  // Üçgen araçların en solundadır. Sayısı yalnız bekleyen farklardır, zil bunları saymaz.
  assert.deepEqual(await p.locator('.warner').evaluate((x) => [x.textContent!.trim(), x === x.parentElement!.firstElementChild]), ['1', true]);
  await dugme(p, 'Bildirimler, 1 yeni').click();
  const zil = p.getByRole('dialog', { name: 'Bildirimler' });
  await zil.getByText('2 çalışma günlüğe eklendi · 19 kayıt eşleşti').waitFor();
  await dugme(p, 'Bildirimler').waitFor();
  await zil.locator('.bellrow').click();
  // Bildirim günlüğü ve uyarı panelini açar.
  await panel(p).getByText('GitLab’dan eklenenler').waitFor();
  assert.deepEqual(await panel(p).locator('.addedrow').allInnerTexts().then((x) => x.map((y) => y.replace(/\s+/g, ' '))), ['Sunucu bakımı desteği 30 dk', 'Yeni çalışana kurulum yardımı 30 dk']);

  // Eksik süre tek tıkla eklenir, var olan kayıt durur.
  await dugme(madde(p, 'Sürücü kartı testleri'), '30 dk ekle').click();
  await madde(p, 'Sürücü kartı testleri').waitFor({ state: 'detached' });
  await kapat(p);
  assert.deepEqual([yazilan(), sunucuda().filter((x) => x[1] === '2026-12-26' && x[0] === 142)], [['ekle'], [[142, '2026-12-26', 60, 'Sürücü kartı testleri'], [142, '2026-12-26', 30, 'Sürücü kartı testleri']]]);
  assert.deepEqual([await isaret(p, 'Sürücü kartı testleri'), await p.locator('.warner').innerText()], ['true', '']);
  // Yeniden okumak bir şey eklemez, zil yeniden çalmaz.
  const once = Object.keys((await kayitlar(p)).workEntries).length;
  await dugme(p, 'Yenile').click();
  await okundu(p);
  assert.deepEqual([Object.keys((await kayitlar(p)).workEntries).length, await dugme(p, 'Bildirimler').count(), yazilan()], [once, 1, ['ekle']]);
});

await dene('boş kutu süreyi bir kez gönderir, işareti kaldırınca GitLab’daki kaydın akıbeti sorulur', async (p) => {
  const k = await projeler(p);
  await yaz(p, '2026-12-26', 'Ölçüm raporu', 45, 138, false, k['Motor ECU']);
  await yaz(p, '2026-12-26', 'Süresiz iş', null, 138);
  await yaz(p, '2026-12-26', 'Bağsız iş', 30);
}, async ({ p }) => {
  assert.equal(await durum(p, 'Ölçüm raporu'), 'GitLab’a gönder');
  // Yanıt gecikirken yeniden basmak ikinci kayıt açmaz.
  git.gecikme = 120;
  await kutu(p, 'Ölçüm raporu').click();
  await satir(p, 'Ölçüm raporu').getByText('Gönderiliyor…').waitFor();
  await kutu(p, 'Ölçüm raporu').click();
  await kutu(p, 'Ölçüm raporu').click();
  await okundu(p);
  git.gecikme = 0;
  assert.deepEqual([yazilan(), sunucuda(), await isaret(p, 'Ölçüm raporu')], [['ekle'], [[138, '2026-12-26', 45, 'Ölçüm raporu']], 'true']);

  // İşi olmayan satır tiklenir, istek gitmez. Süresi olmayan satır formunu açar.
  await kutu(p, 'Bağsız iş').click();
  assert.equal(await isaret(p, 'Bağsız iş'), 'true');
  await kutu(p, 'Süresiz iş').click();
  await p.getByText('Önce süresini yaz, sonra GitLab’a gönder.').waitFor();
  await p.locator('.workform').getByRole('textbox', { name: 'Süre' }).waitFor();
  await p.keyboard.press('Escape');
  assert.equal(yazilan().length, 1);

  // Vazgeç hiçbir şeyi değiştirmez, “Yalnızca işareti kaldır” kaydı GitLab’da bırakır.
  const soru = p.getByRole('dialog', { name: 'GitLab’dan da silinsin mi?' });
  await kutu(p, 'Ölçüm raporu').click();
  await soru.getByText('26 Aralık 2026').waitFor();
  await p.keyboard.press('Escape');
  await soru.waitFor({ state: 'detached' });
  assert.equal(await isaret(p, 'Ölçüm raporu'), 'true');
  await kutu(p, 'Ölçüm raporu').click();
  await dugme(soru, 'Yalnızca işareti kaldır').click();
  await olana(async () => (await durum(p, 'Ölçüm raporu')) === 'GitLab’da kayıt var', 'uyarı yazdı');
  assert.deepEqual([await isaret(p, 'Ölçüm raporu'), sunucuda().length], ['false', 1]);
  // Eşitleme tercihi bozmaz. Yeniden tiklemek süreyi ikinci kez yazmaz.
  await dugme(p, 'Yenile').click();
  await okundu(p);
  assert.equal(await durum(p, 'Ölçüm raporu'), 'GitLab’da kayıt var');
  await kutu(p, 'Ölçüm raporu').click();
  await p.getByText('Süre GitLab’da zaten vardı, yeniden yazılmadı.').waitFor();
  assert.deepEqual([yazilan(), await isaret(p, 'Ölçüm raporu')], [['ekle'], 'true']);

  await kutu(p, 'Ölçüm raporu').click();
  await dugme(soru, 'GitLab’dan da sil').click();
  await olana(async () => (await isaret(p, 'Ölçüm raporu')) === 'false' && !sunucuda().length, 'kayıt silindi');
  await okundu(p);
  assert.deepEqual([await durum(p, 'Ölçüm raporu'), (await kayit(p, 'Ölçüm raporu'))?.minutes, yazilan()], ['GitLab’a gönder', 45, ['ekle', 'sil']]);
});

await dene('GitLab işine bağlı olmayan iş: kutusu kesik çizgilidir, tikleyince yeşile dönmez ve altta tek uyarı çıkar', async (p) => {
  await yaz(p, '2026-12-26', 'Bağlı iş', 60, 138);
  await yaz(p, '2026-12-26', 'Depo sayımı', 25);
  await yaz(p, '2026-12-26', 'Bilgisayar kurulumu', 40);
  await komut(p, { type: 'work.add', day: '2026-12-26', title: 'Yan proje', minutes: 30, link: { project: 'baska/isler', iid: 7, url: `${git.url}/baska/isler/-/issues/7` } });
}, async ({ p }) => {
  const cizim = (ad: string) => kutu(p, ad).locator('i').evaluate((x) => { const s = getComputedStyle(x); return [s.borderTopStyle, s.backgroundColor === 'rgba(0, 0, 0, 0)' ? 'boş' : 'dolu']; });
  const bildirim = p.locator('.notice'), BAGSIZ = 'Bu iş GitLab’a bağlanmadan tiklendi, süresi gönderilmedi.';
  const kapatildi = async () => { await bildirim.getByRole('button', { name: 'Bildirimi kapat' }).click(); await bildirim.waitFor({ state: 'detached' }); };
  if (await bildirim.count()) await kapatildi();
  assert.deepEqual([await cizim('Bağlı iş'), await cizim('Depo sayımı'), await cizim('Yan proje')], [['solid', 'boş'], ['dashed', 'boş'], ['dashed', 'boş']], 'tiklemeden de belli olur');

  // Her tikte bir kez, sayfanın altında ve tek bildirim olarak çıkar. Satırlara yazı eklenmez.
  for (const ad of ['Depo sayımı', 'Bilgisayar kurulumu']) {
    await kutu(p, ad).click();
    await bildirim.getByText(BAGSIZ).waitFor();
    assert.deepEqual([await bildirim.count(), await isaret(p, ad), await cizim(ad), await satir(p, ad).locator('.sync, .marknote').count()], [1, 'true', ['dashed', 'boş'], 0]);
    await p.waitForTimeout(250);
    const { top, bottom } = await bildirim.evaluate((x) => x.getBoundingClientRect());
    assert.ok(top > 780 && bottom <= 900, `bildirim ${top}–${bottom}`);
    await kapatildi();
  }
  await kutu(p, 'Yan proje').click();
  await bildirim.getByText('Bu iş bağlı projede değil, süresi GitLab’a gönderilmedi.').waitFor();
  await kapatildi();
  // Tiki kaldırmak uyarmaz. Bağlı olmayan satır eşleşenlere sayılmaz, süresi değişince tiki bozulmaz.
  await kutu(p, 'Yan proje').click();
  await olana(async () => (await isaret(p, 'Yan proje')) === 'false', 'tik kalktı');
  await komut(p, { type: 'work.edit', id: (await kayit(p, 'Bilgisayar kurulumu'))!.id, minutes: 55 });
  assert.deepEqual([await bildirim.count(), await p.locator('.gitlabcard > :first-child span').innerText(), await isaret(p, 'Bilgisayar kurulumu'), yazilan()], [0, '0 / 4 eşleşti', 'true', []]);

  // Tikli satır sonradan işe bağlanınca gönderilmiş görünmez, gönderilmeyi bekler.
  const form = p.locator('.workform');
  await satir(p, 'Depo sayımı').locator('.namebtn').click();
  assert.equal(await form.getByRole('checkbox', { name: 'GitLab’a bağlı değil, Depo sayımı' }).getAttribute('aria-checked'), 'true');
  await form.getByLabel('GitLab işi').fill('#142');
  await olana(async () => (await form.getByRole('checkbox', { name: 'Kaydedince GitLab’a gönder, Depo sayımı' }).getAttribute('aria-checked')) === 'false', 'kutu gönderilecek oldu');
  await dugme(form, 'Kaydet').click();
  await form.waitFor({ state: 'detached' });
  assert.deepEqual([await durum(p, 'Depo sayımı'), await isaret(p, 'Depo sayımı'), await cizim('Depo sayımı'), yazilan()], ['GitLab’a gönder', 'false', ['solid', 'boş'], []]);
  await kutu(p, 'Depo sayımı').click();
  await olana(() => sunucuda().length === 1, 'gönderildi');
  await okundu(p);
  assert.deepEqual([await cizim('Depo sayımı'), await bildirim.count()], [['solid', 'dolu'], 0], 'giden süre yeşildir');

  // Formdan tiklemek de aynı uyarıyı verir. Tikle gönderme kapalıyken kutular elle işarettir, uyarı çıkmaz.
  await satir(p, 'Yan proje').locator('.namebtn').click();
  await form.getByRole('checkbox').click();
  await dugme(form, 'Kaydet').click();
  await bildirim.getByText('Bu iş bağlı projede değil').waitFor();
  await kapatildi();
  await cagir(p, 'settings', { gitlab: { send: false } });
  await olana(async () => (await cizim('Yan proje')).join() === 'solid,boş', 'elle işaret yeşil değildir');
  await kutu(p, 'Yan proje').click();
  await kutu(p, 'Yan proje').click();
  await olana(async () => (await isaret(p, 'Yan proje')) === 'true', 'yeniden işaretlendi');
  assert.equal(await bildirim.count(), 0);
});

await dene('silmek yerine gizleme önerilir, gizlenen Ayarlar’dan geri konur, silinen GitLab’dan da gider', async (p) => {
  await yaz(p, '2026-12-25', 'Gizlenecek', 60, 142, true);
  await yaz(p, '2026-12-25', 'Silinecek', 30, 138, true);
  await yaz(p, '2026-12-25', 'Yalnız burada', 15);
  git.sureler = [sure(142, '2026-12-25', 60, 'Gizlenecek'), sure(138, '2026-12-25', 30, 'Silinecek')];
}, async ({ p }) => {
  const sil = async (ad: string) => { await satir(p, ad).click({ button: 'right' }); await p.getByRole('menuitem', { name: /^Sil/ }).click(); };
  const soru = p.getByRole('dialog', { name: 'Silmek yerine gizlensin mi?' });
  // GitLab’da kaydı olmayan satır eskisi gibi hemen silinir.
  await sil('Yalnız burada');
  await satir(p, 'Yalnız burada').waitFor({ state: 'detached' });
  await sil('Gizlenecek');
  await soru.waitFor();
  assert.equal(await p.evaluate(() => document.activeElement?.textContent?.trim()), 'Gizle', 'önerilen seçenek odaktadır');
  await dugme(soru, 'Gizle').click();
  await satir(p, 'Gizlenecek').waitFor({ state: 'detached' });
  await sil('Silinecek');
  await dugme(soru, 'GitLab’dan da sil').click();
  await satir(p, 'Silinecek').waitFor({ state: 'detached' });
  await okundu(p);
  assert.deepEqual([yazilan(), sunucuda()], [['sil'], [[142, '2026-12-25', 60, 'Gizlenecek']]]);
  // Gizlenen kayıt yeniden okununca günlüğe dönmez.
  await dugme(p, 'Yenile').click();
  await okundu(p);
  assert.deepEqual(Object.keys((await kayitlar(p)).workEntries), []);
  await dugme(p, 'Ayarlar').click();
  await p.getByText('1 kayıt, GitLab’da duruyor ama günlükte görünmüyor').waitFor();
  await p.locator('[data-opens=hidden]').click();
  await dugme(p, 'Günlüğe geri koy, Gizlenecek').click();
  await p.getByText(/^Gizlenmiş çalışma yok/).waitFor();
  await p.keyboard.press('Escape');
  await gunluk(p);
  assert.deepEqual([await isaret(p, 'Gizlenecek'), yazilan().length], ['true', 1]);
});

await dene('karşılığı belli olmayan kayıt sorulur, fark iki yönden kapatılır ya da öyle bırakılır', async (p) => {
  const k = await projeler(p), T = k.Telemetri!, M = k['Motor ECU']!;
  await yaz(p, '2026-12-23', 'Kalibrasyon ölçümü', 60, 205, false, T);
  await yaz(p, '2026-12-23', 'Kalibrasyon raporu', 60, 205, false, T);
  await yaz(p, '2026-12-24', 'Fazla girilmiş', 60, 142, true, M);
  await yaz(p, '2026-12-25', 'Kısa kalmış', 90, 142, true, M);
  await yaz(p, '2026-12-26', 'Öyle kalacak', 120, 138, true, M);
  git.sureler = [sure(205, '2026-12-23', 60, 'Kalibrasyon'), sure(142, '2026-12-24', 90, 'Fazla girilmiş'), sure(142, '2026-12-25', 60, 'Kısa kalmış'), sure(138, '2026-12-26', 90, 'Öyle kalacak'), sure(96, '2026-12-22', 28 * 60, 'Haftalık toplam')];
}, async ({ p }) => {
  assert.equal(await p.locator('.warner').innerText(), '5');
  assert.equal(await kayit(p, 'Haftalık toplam'), undefined, '24 saati aşan tek kayıt eklenmez');
  // Belirsiz satırın kutusu göndermez, seçimi açar.
  await kutu(p, 'Kalibrasyon raporu').click();
  await panel(p).locator('[data-now]').getByText('Bu kayıt hangi çalışmanın?').waitFor();
  assert.ok(await dugme(panel(p), 'Eşleştir').isDisabled());
  await panel(p).getByRole('radio', { name: /Kalibrasyon raporu/ }).check();
  await dugme(panel(p), 'Eşleştir').click();
  await olana(async () => (await isaret(p, 'Kalibrasyon raporu')) === 'true', 'eşleşti');
  assert.equal(await isaret(p, 'Kalibrasyon ölçümü'), 'false');

  // Fazla süre için kayıt silineceğinden ne olacağı yazar ve ayrıca onay istenir.
  await dugme(madde(p, 'Fazla girilmiş'), 'GitLab’ı 1 sa yap').click();
  await madde(p, 'Fazla girilmiş').getByText(/silinip yerine 1 sa yazılacak/).waitFor();
  assert.deepEqual(yazilan(), []);
  await dugme(madde(p, 'Fazla girilmiş'), 'Onayla').click();
  await madde(p, 'Fazla girilmiş').waitFor({ state: 'detached' });
  assert.deepEqual([yazilan(), sunucuda().filter((x) => x[1] === '2026-12-24')], [['sil', 'ekle'], [[142, '2026-12-24', 60, 'Fazla girilmiş']]]);
  // Öbür yön GitLab’a istek göndermez.
  await dugme(madde(p, 'Kısa kalmış'), 'Günlüğü 1 sa yap').click();
  await madde(p, 'Kısa kalmış').waitFor({ state: 'detached' });
  assert.deepEqual([(await kayit(p, 'Kısa kalmış'))?.minutes, await isaret(p, 'Kısa kalmış'), yazilan().length], [60, 'true', 2]);
  // “Böyle kalsın” sayıdan düşer, satırdaki yazı kalır.
  await dugme(madde(p, 'Öyle kalacak'), 'Böyle kalsın').click();
  await panel(p).getByText('Böyle bırakılanlar').waitFor();
  await kapat(p);
  assert.deepEqual([await p.locator('.warner').innerText(), await durum(p, 'Öyle kalacak'), await satir(p, 'Öyle kalacak').locator('.sync.calm').count()], ['1', 'GitLab’da 30 dk eksik', 1]);
  // Escape yalnız paneli kapatır.
  await uyarilar(p);
  await p.keyboard.press('Escape');
  await panel(p).waitFor({ state: 'hidden' });
  assert.equal(await p.locator('.loghead').count(), 1);
});

for (const [olay, ad] of [['kopuk', 'sunucuya varmadan kopan'], ['kayip', 'yazılıp yanıtı kaybolan']] as const) {
  await dene(`${ad} gönderim kendiliğinden tekrarlanmaz, sonucu okununca belli olur`, (p) => yaz(p, '2026-12-26', 'Kopan gönderim', 60, 138).then(() => {}), async ({ p }) => {
    git.yazmada = [olay];
    await kutu(p, 'Kopan gönderim').click();
    await p.getByText(/^GitLab’dan yanıt gelmedi/).waitFor();
    // Tarayıcı motoru eski bir bağlantı kopunca isteği kendisi yineler. Süre yazan istek bunun dışındadır.
    assert.equal(yazilan().length, 1, 'istek bir kez gitti');
    if (olay === 'kopuk') await satir(p, 'Kopan gönderim').getByText('Sonuç belirsiz').waitFor();
    await kutu(p, 'Kopan gönderim').click();
    await dugme(p, 'Yenile').click();
    if (olay === 'kayip') await olana(async () => (await isaret(p, 'Kopan gönderim')) === 'true', 'yazıldığı anlaşıldı');
    await okundu(p);
    assert.deepEqual([yazilan().length, sunucuda()], [1, olay === 'kayip' ? [[138, '2026-12-26', 60, 'Kopan gönderim']] : []]);
  });
}

await dene('bağlanınca bütün geçmiş bir kez alınır, bitene kadar gönderme bekler', async (p) => {
  await yaz(p, '2026-12-26', 'Bugünün işi', 60, 138);
}, async ({ p }) => {
  // Kurulum bağlanırken alınmıştı. Bağlantı başka hesapla yenilenince onun geçmişi baştan gelir.
  git.hesaplar['glpat-ahmet'] = ahmet;
  git.sureler = Array.from({ length: 250 }, (_, i) => sure(142, `${2024 + (i % 3)}-0${1 + (i % 9)}-15`, 30, `Eski çalışma ${i}`, { kim: 'ahmet' }));
  git.araya = (yol, yanit) => { if (!yol.startsWith('/api/graphql') || !git.istekler.at(-1)!.yol.includes('after%22%3A%22')) return false; tutulan.push(yanit); return true; };
  const tutulan: ServerResponse[] = [];
  await cagir(p, 'connectGitLab', `${git.url}/ekip/isler/-/issues`, 'glpat-ahmet');
  await p.locator('.gitlabcard').getByText('Süreler alınıyor, 100 / 250').waitFor();
  await kutu(p, 'Bugünün işi').click();
  await p.getByText('GitLab’daki sürelerin ilk kez alınıyor. Bitince gönderebilirsin.').waitFor();
  await p.locator('.warner').click();
  await panel(p).getByText('Bitene kadar eşitleme ve gönderme bekler.').waitFor();
  assert.deepEqual([Object.keys((await kayitlar(p)).workEntries).length, yazilan()], [1, []]);
  // Sunucu yanıt veremez: günlük değişmez, Yenile kaldığı sayfadan sürdürür.
  git.araya = null;
  tutulan.forEach((x) => x.writeHead(502).end());
  await p.locator('.gitlabcard').getByText('Süreler alınamadı').waitFor();
  await kapat(p);
  git.istekler = [];
  await dugme(p, 'Yenile').click();
  await p.locator('.gitlabcard').getByText('Son kontrol 13.42').waitFor();
  assert.deepEqual([Object.keys((await kayitlar(p)).workEntries).length, git.istekler.filter((x) => x.yol.startsWith('/api/graphql')).length], [251, 2]);
  await kutu(p, 'Bugünün işi').click();
  await olana(() => yazilan().length === 1, 'gönderildi');
});

await dene('izni eksik anahtar uyarır ve yenilenir, kapatılan gönderim kutuyu elle işarete çevirir', async (p) => {
  git.izinler = ['read_api', 'read_user'];
  await yaz(p, '2026-12-26', 'Gönderilecek iş', 60, 138);
}, async ({ p }) => {
  await p.locator('.gitlabcard').getByText('Anahtarı güncelle').waitFor();
  await kutu(p, 'Gönderilecek iş').click();
  await p.getByRole('status').getByRole('button', { name: 'Anahtarı güncelle' }).or(p.locator('.notice').getByRole('button', { name: 'Anahtarı güncelle' })).first().click();
  await p.getByRole('heading', { name: 'Anahtarı güncelle' }).waitFor();
  assert.equal(await p.getByLabel('İş listesinin adresi').count(), 0, 'yalnız anahtar sorulur');
  git.izinler = ['api'];
  await p.getByLabel('Erişim anahtarı', { exact: true }).fill('glpat-deneme');
  await p.keyboard.press('Enter');
  await p.getByText('Anahtar güncellendi.').waitFor();
  await p.getByText('Günlükte işaretlediğin çalışmanın süresi GitLab’a yazılır').waitFor();
  assert.deepEqual(yazilan(), []);
  // Kapalıyken tik yalnız kullanıcının beyanıdır.
  await p.getByRole('switch', { name: 'Tikle süre gönder' }).click();
  await gunluk(p);
  assert.equal(await satir(p, 'Gönderilecek iş').locator('.sync').count(), 0);
  await kutu(p, 'Gönderilecek iş').click();
  await olana(async () => (await isaret(p, 'Gönderilecek iş')) === 'true', 'işaretlendi');
  await kutu(p, 'Gönderilecek iş').click();
  assert.deepEqual(yazilan(), []);
  await cagir(p, 'settings', { gitlab: { send: true } });
  await kutu(p, 'Gönderilecek iş').click();
  await olana(() => sunucuda().length === 1, 'gönderildi');
});

await dene('formda kutu kaydettikten sonra gönderir, eşitleme açık formu bozmaz', (p) => yaz(p, '2026-12-26', 'Taslak iş', 30, 138).then(() => {}), async ({ p }) => {
  await satir(p, 'Taslak iş').getByRole('button', { name: 'Taslak iş', exact: true }).click();
  const form = p.locator('.workform'), ad = form.getByLabel('Yapılan iş');
  await ad.fill('Düzeltilmiş iş');
  git.sureler!.push(sure(142, '2026-12-26', 60, 'Araya giren'));
  await dugme(p, 'Yenile').click();
  await satir(p, 'Araya giren').waitFor();
  assert.equal(await ad.inputValue(), 'Düzeltilmiş iş');
  await form.getByRole('checkbox', { name: /Kaydedince GitLab’a gönder/ }).click();
  assert.deepEqual(yazilan(), [], 'kaydetmeden gönderilmez');
  await ad.press('Enter');
  await olana(() => sunucuda().length === 2, 'kaydedince gönderildi');
  assert.deepEqual(sunucuda()[1], [138, '2026-12-26', 30, 'Düzeltilmiş iş']);
});

await dene('başka günün aynısı yalnız haber verir; son gelenler kartta durur, istenmeyen oradan kaldırılır', async (p) => {
  await yaz(p, '2026-12-25', 'Kart ölçümü', 300);
  await yaz(p, '2026-12-25', 'Rastgele ad', 60, 142);
}, async ({ p }) => {
  const kart = p.getByRole('group', { name: 'Son gelenler' }), gelenler = async () => (await kart.locator('.newsrow').allInnerTexts()).map((x) => x.trim().replace(/\s+/g, ' '));
  assert.equal(await kart.count(), 0, 'gelen yokken bölüm yoktur');
  git.sureler!.push(sure(142, '2026-12-21', 300, 'Kart ölçümü'), sure(142, '2026-12-21', 60, 'Bu bir testtir.'));
  await dugme(p, 'GitLab').click();
  await dugme(p, 'Çalışma Günlüğü').click();
  await kart.waitFor();
  await okundu(p);
  // İkisi de kendi günündedir. Adı farklı olan için soru çıkmaz.
  for (const ad of ['Kart ölçümü', 'Bu bir testtir.']) assert.equal(await p.locator('[data-day="2026-12-21"] .workrow', { hasText: ad }).count(), 1, ad);
  assert.deepEqual([(await gelenler()).sort(), await p.locator('.warner').innerText()], [['Bu bir testtir. 21 Ara · #142 · 1 sa', 'Kart ölçümü 21 Ara · #142 · 5 sa'], '1']);
  const [obur] = [p.locator('[data-day="2026-12-25"] .workrow', { hasText: 'Kart ölçümü' })];
  // Hata olmayabilir: satırda da üçgende de turuncu yoktur.
  assert.deepEqual([await obur.locator('.late').count(), await p.locator('.warner.mild').count(), await p.locator('.waitrow.mild').innerText()], [0, 1, '1 çalışma başka günde de var']);
  await cek(p, 'sure-aynisi-satir');
  await obur.getByText('21 Ara gününde de var').click();
  await panel(p).getByText('25 Ara gününde de aynı ad ve süreyle çalışma var. İki gün de çalıştıysan sorun yok, ikisi de kalır.').waitFor();
  await cek(p, 'sure-aynisi');
  await dugme(panel(p), 'Sorun yok, kalsın').click();
  await olana(async () => (await p.locator('.warner').innerText()) === '', 'uyarı kalktı');
  await kapat(p);
  assert.deepEqual([await obur.locator('.sync').count(), await p.locator('.workrow', { hasText: 'Kart ölçümü' }).count(), yazilan()], [0, 2, []], 'iki çalışma da durur');

  // GitLab’da değişen ve silinen de kartta yazar.
  Object.assign(git.sureler!.find((t) => t.ozet === 'Kart ölçümü')!, { sn: 4 * 3600 });
  git.sureler = git.sureler!.filter((t) => t.ozet !== 'Bu bir testtir.');
  await dugme(p, 'Yenile').click();
  await kart.getByText('GitLab’da silindi').waitFor();
  assert.deepEqual((await gelenler()).sort(), ['Bu bir testtir. 21 Ara · #142 · GitLab’da silindi', 'Kart ölçümü 21 Ara · #142 · 5 sa → 4 sa']);
  await cek(p, 'sure-son-gelenler');
  await dugme(kart, 'Günlükten kaldır, Bu bir testtir.').click();
  await satir(p, 'Bu bir testtir.').waitFor({ state: 'detached' });
  // Süresi GitLab’da duran satırda önce gizlemek önerilir.
  await dugme(kart, 'Günlükten kaldır, Kart ölçümü').click();
  await p.getByRole('dialog', { name: 'Silmek yerine gizlensin mi?' }).getByRole('button', { name: 'Gizle' }).click();
  await kart.waitFor({ state: 'detached' });
  assert.deepEqual([await p.locator('.workrow', { hasText: 'Kart ölçümü' }).count(), yazilan(), sunucuda().length], [1, [], 1]);

  git.sureler!.push(sure(138, '2026-12-22', 30, 'Kablo'));
  await dugme(p, 'Yenile').click();
  await kart.waitFor();
  await dugme(kart, 'Temizle').click();
  await kart.waitFor({ state: 'detached' });
  assert.equal(await satir(p, 'Kablo').count(), 1, 'temizlemek çalışmayı silmez');
});

await dene('aynısı başka günde de olan çalışma satırdan tek tıkla geçilir, bağlı olmayanın kutusu beklemez', async (p) => {
  await yaz(p, '2026-12-25', 'Kart ölçümü', 300);
  await yaz(p, '2026-12-25', 'Lehim', 60, 142);
  for (const gun of ['2026-12-24', '2026-12-25']) await yaz(p, gun, 'Rapor', 30);
}, async ({ p }) => {
  const obur = (ad: string) => p.locator('[data-day="2026-12-25"] .workrow', { hasText: ad }), tik = (ad: string) => obur(ad).getByRole('checkbox'), soru = (ad: string) => panel(p).locator('[data-trouble=twin]', { hasText: ad });
  git.sureler!.push(sure(142, '2026-12-21', 300, 'Kart ölçümü'), sure(142, '2026-12-21', 60, 'Lehim'), sure(142, '2026-12-21', 30, 'Rapor'));
  await dugme(p, 'Yenile').click();
  await obur('Lehim').getByText('21 Ara gününde de var').waitFor();
  await okundu(p);
  // Süresi GitLab’a gidecek satırda önce seçim istenir, istek gitmez.
  await tik('Lehim').click();
  await soru('Lehim').waitFor();
  await kapat(p);
  assert.deepEqual([await tik('Lehim').getAttribute('aria-checked'), yazilan()], ['false', []]);
  // Bağlı olmayan satırın gönderilecek süresi yoktur: tik beklemez.
  await tik('Kart ölçümü').click();
  await olana(async () => (await tik('Kart ölçümü').getAttribute('aria-checked')) === 'true', 'tiklendi');
  assert.equal(await panel(p).isVisible(), false, 'panel açılmaz');

  await dugme(obur('Lehim'), 'Sorun yok, kalsın').click();
  await obur('Lehim').getByText('GitLab’a gönder').waitFor();
  assert.deepEqual([await p.locator('.workrow', { hasText: 'Lehim' }).count(), yazilan(), await p.locator('.warner').innerText()], [2, [], '2']);
  await tik('Lehim').click();
  await olana(() => sunucuda().length === 4, 'artık gönderilir');
  assert.deepEqual(sunucuda().at(-1), [142, '2026-12-25', 60, 'Lehim']);
  // Aynısı birden çok günde yazıyorsa hangisi olduğu panelde görülür, satırda tek tık yoktur.
  assert.equal(await dugme(obur('Rapor'), 'Sorun yok, kalsın').count(), 0);
  await obur('Rapor').getByText('21 Ara gününde de var').click();
  await dugme(soru('Rapor'), 'Sorun yok, kalsın').click();
  await kapat(p);
  assert.deepEqual([await p.locator('.workrow', { hasText: 'Rapor' }).count(), await obur('Rapor').locator('.sync').count()], [3, 0]);
  // Sağ tık aynı seçimi sunar, geri alınınca yeniden sorulur.
  await obur('Kart ölçümü').click({ button: 'right' });
  await p.getByRole('menuitem', { name: 'Sorun yok, kalsın' }).click();
  await olana(async () => (await p.locator('.warner').innerText()) === '', 'uyarı kalktı');
  await p.keyboard.press('Control+z');
  await obur('Kart ölçümü').getByText('21 Ara gününde de var').waitFor();
});

await dene('zil: açıkken pencere tıklanabilir kalır, yeniden basınca kapanır; geçmiş bildirimler ve kısa uyarı', async (p) => {
  await yaz(p, '2026-12-26', 'Depo sayımı', 25);
}, async ({ p }) => {
  git.sureler!.push(sure(138, '2026-12-26', 30, 'Kablo'));
  await dugme(p, 'Yenile').click();
  await dugme(p, 'Bildirimler, 1 yeni').click();
  const zil = p.locator('#bildirimler');
  await zil.getByText('1 çalışma günlüğe eklendi').waitFor();
  // Üst çubuğun pencereyi taşıması panelin arkalığına geçerse Windows bütün tıklamaları yutar.
  assert.deepEqual(await zil.evaluate((x) => [getComputedStyle(x), getComputedStyle(x, '::backdrop')].map((s) => s.getPropertyValue('-webkit-app-region') || s.getPropertyValue('app-region'))), ['no-drag', 'no-drag']);
  await p.locator('.bell').click();
  await zil.waitFor({ state: 'hidden' });

  const basla = Date.now(), uyari = p.locator('.notice', { hasText: 'bağlanmadan tiklendi' });
  await kutu(p, 'Depo sayımı').click();
  await uyari.waitFor();
  await p.mouse.move(5, 500);
  await uyari.waitFor({ state: 'detached', timeout: 7000 });
  const sure_ = Date.now() - basla;
  assert.ok(sure_ > 3500 && sure_ < 6000, `uyarı ${sure_} ms durdu`);

  // Uyarı zili çaldırmaz, geçmişte işin adıyla durur. Temizlenen bildirim de oradadır.
  await dugme(p, 'Bildirimler').click();
  await dugme(zil, 'Hepsini temizle').click();
  await zil.getByText('Yeni bildirim yok').waitFor();
  await dugme(zil, 'Geçmiş bildirimler').click();
  assert.deepEqual([(await zil.locator('.bellday').allInnerTexts()), (await zil.locator('.underinfo').allInnerTexts()).map((x) => x.split('\n').at(-1))], [['Bugün'], ['Depo sayımı', '1 çalışma günlüğe eklendi']]);
  await dugme(zil, 'Bildirimlere dön').click();
  await dugme(zil, 'Geçmiş bildirimler').click();
  await dugme(zil, 'Geçmişi sil').click();
  await zil.getByText('Son 30 günde bildirim yok').waitFor();
});

await dene('çalışmayı düzenlerken az önce açılan iş adıyla bulunur, seçilmeden kaydedilse de bağlanır', async (p) => {
  await yaz(p, '2026-12-26', 'Depo sayımı', 25);
  await yaz(p, '2026-12-26', 'Kablo düzeni', 25);
}, async ({ p }) => {
  const alan = p.getByRole('combobox', { name: 'GitLab işi', exact: true }), bagi = async (ad: string) => (await kayit(p, ad))!.link?.iid;
  git.isler.push(sahteIs(git, 301, 'TEL | Bambaşka soğutucu', { assignees: [] }), sahteIs(git, 302, 'TEL | Yepyeni kılavuz', { assignees: [] }));
  await satir(p, 'Depo sayımı').locator('.namebtn').click();
  await alan.fill('Bambaşka soğutucu');
  await p.locator('.find', { hasText: '#301' }).click();
  assert.equal(await alan.inputValue(), '#301 TEL | Bambaşka soğutucu');
  await dugme(p, 'Kaydet').click();
  await olana(async () => (await bagi('Depo sayımı')) === 301, 'iş bağlandı');
  await satir(p, 'Kablo düzeni').locator('.namebtn').click();
  await alan.fill('TEL | Yepyeni kılavuz');
  await p.locator('.find', { hasText: '#302' }).waitFor();
  await p.keyboard.press('Enter');
  await olana(async () => (await bagi('Kablo düzeni')) === 302, 'birebir yazılan ad da bağlanır');
  assert.deepEqual(yazilan(), []);
});

await git.kapat();
