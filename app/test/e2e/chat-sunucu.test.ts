// Chat’in gerçek yolu: ayarlardan bağlanmak, takibi başlatmak, yeni mesajlar, geçmiş taraması ve arşiv. Sunucu ile model sahtedir.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { Page } from 'playwright-core';
import { demoChat } from '../../src/core/chat/demo.ts';
import { dayAt } from '../../src/core/dates.ts';
import { clean } from '../../src/core/text.ts';
import { olana } from '../bekle.ts';
import { ornekYukle } from '../main/sohbet-masa.ts';
import { DK, GUN, yaz } from '../main/sohbet.ts';
import { sahteModel } from '../sahte-model.ts';
import { JETON, KULLANICI, sahteRocket } from '../sahte-rocket.ts';
import { ac, boyut, cagir, cikti, disariyiTut, dugme, kayitlar, kok, otur, type Uygulama } from './yardim.ts';

const SAAT = '2027-01-05T12:00:00', AN = Date.parse(SAAT);
const rc = await sahteRocket(), ai = await sahteModel(), ornek = demoChat(dayAt(AN));

/** Model, örneğin hazır yanıtlarını verir. Hangi konu olduğu ilk mesajından anlaşılır. */
function cevapla(metin: string) {
  const soru = JSON.parse(metin) as { mesajlar?: { metin: string }[]; iddialar?: unknown };
  const bas = soru.mesajlar?.[0]?.metin, konu = ornek.posts.find((p) => !p.root && clean(p.text, 1500) === bas), y = konu && ornek.answers[`${konu.room}/${konu.id}`];
  return y ? JSON.stringify(soru.iddialar ? y.second : y.first) : '{}';
}
/** Önceki günlerde istenmiş, yanıtlanmamış işler: oda, kaç gün önce, metin. İlk üçü dünden. */
const ESKILER: [string, number, string][] = [
  ['R01', 1, 'araç 22’nin soğuk çalıştırma kaydına bakabilir misin?'], ['R12', 1, 'Rev B kartının kalibrasyon sonucunu kontrol eder misin?'], ['R18', 1, '17 numaralı senaryonun betiğini günceller misin?'],
  ['R04', 4, 'hücre denge raporunu 3 Ocak’a kadar gönderir misin?'], ['R15', 3, 'ikinci istasyonun kaydını 4 Ocak’a kadar yükler misin?'], ['R01', 6, 'sayaç testinin sonucunu 31 Aralık’a kadar yazar mısın?'],
  ['R01', 2, 'P0420 kaydını inceler misin?'], ['R02', 3, '#431’deki sınır değerlerine bakabilir misin?'], ['R01', 4, 'araç 9’un gösterge kaydını karşılaştırır mısın?'], ['R01', 5, 'turbo basıncı grafiğini kontrol eder misin?'],
  ['R08', 2, 'T-41 cihazının kayıt aralığını kontrol eder misin?'], ['R21', 5, 'kış modu simgesine bakabilir misin?'], ['R24', 7, '0x118 mesajının süresini ölçer misin?'], ['R01', 8, 'rölanti ayarını doğrular mısın?'],
];
async function dene(ad: string, is: (u: Uygulama) => Promise<void>, { yukle = true, basla = true, akilli = false, eski = 0, klasor = undefined as string | undefined } = {}) {
  await test(ad, async () => {
    rc.sifirla();
    ai.sifirla();
    ai.cevap = cevapla;
    const ilk = Date.now();
    rc.saat = () => AN + Date.now() - ilk;
    if (yukle) ornekYukle(rc, AN);
    for (const [i, [oda, once, metin]] of ESKILER.slice(0, eski).entries()) yaz(rc, oda, `ESKI${i}`, `@furkan ${metin}`, AN - once * GUN - i * DK, { mentions: [{ _id: KULLANICI, username: 'furkan' }] });
    const u = await ac({ ornek: false, saat: SAAT, en: 1280, boy: 900, ...(klasor && { klasor }) });
    try {
      if (akilli) await cagir(u.p, 'settings', { ai: { on: true, url: ai.url, model: 'kucuk:4b' } });
      if (basla) {
        for (const [name, icon] of [['Motor ECU', 'chip'], ['Batarya', 'battery'], ['Telemetri', 'radio'], ['Test Standı', 'gauge']]) await cagir(u.p, 'run', { type: 'project.add', name, icon, color: '#2f6fd0' });
        await cagir(u.p, 'connectRocket', rc.url, KULLANICI, JETON);
        await dugme(u.p, 'Chat').click();
        await dugme(u.p, 'Chat takibini başlat').click();
        await okundu(u.p);
        if (akilli) await u.p.locator('.ch-focus', { hasText: 'Batarya testi' }).waitFor({ timeout: 15_000 });
      }
      await is(u);
      assert.deepEqual(u.hatalar, []);
      assert.deepEqual(rc.yasak, [], 'izin verilmeyen istek gitmez');
      assert.ok(rc.esanli <= 1, `aynı anda ${rc.esanli} istek`);
    } catch (hata) {
      await cek(u.p, 'chat-sunucu-takilan').catch(() => {});
      throw hata;
    } finally {
      await u.kapat();
    }
  });
}
const cek = (p: Page, ad: string) => p.screenshot({ path: path.join(cikti, `${ad}.png`) });
const okundu = async (p: Page) => {
  await p.locator('.ch-lead').waitFor();
  await p.locator('.ch-health', { hasText: 'Son kontrol' }).waitFor({ timeout: 15_000 });
};
const ara = (p: Page) => p.getByRole('textbox', { name: 'Mesajlarda ara' });
const sonuclar = (p: Page) => p.locator('.ch-hit');

await dene('bağlanınca ve başlatınca: önce hiçbir oda okunmaz, sonra özet kendiliğinden dolar', async ({ p, klasor }) => {
  await dugme(p, 'Chat').click();
  await p.getByRole('heading', { name: 'Rocket.Chat bağlı değil' }).waitFor();
  await dugme(p, 'Rocket.Chat’i bağla').click();
  await p.getByLabel('Rocket.Chat adresi').fill(rc.url);
  await p.getByLabel('Kullanıcı kimliği').fill(KULLANICI);
  await p.getByLabel('Anahtar (token)').fill(JETON);
  await p.getByLabel('Anahtar (token)').press('Enter');
  await p.getByText('Yalnız sakladığın mesajlar okunur').waitFor();
  await dugme(p, 'Chat').click();
  await p.getByRole('heading', { name: 'Chat takibini başlat' }).waitFor();
  await cek(p, 'chat-baslat');
  await p.getByText(`Konuşma metni ${new URL(ai.url).host} sunucusuna gider`, { exact: false }).waitFor();
  await p.waitForTimeout(300);
  assert.deepEqual(rc.istekler.filter((x) => !x.yol.includes('/v1/me')), [], 'başlatmadan oda istenmez');
  assert.equal(ai.istekler.filter((x) => x.govde).length, 0);
  await dugme(p, 'Chat takibini başlat').click();
  await okundu(p);
  await p.locator('.ch-focus', { hasText: 'Batarya testi' }).waitFor({ timeout: 15_000 });
  assert.match((await p.locator('.ch-line').textContent())!, /55 mesaj/);
  await olana(async () => (await p.locator('.ch-focus h3').allTextContents()).join('|') === 'Bugün 15:30 · Batarya testi|CAN kesintisini incele', 'modelin adları geldi', 15_000);
  await cek(p, 'chat-canli');
  // Hiçbir dosyada mesaj, ad ya da anahtar açıkta durmaz.
  for (const ad of fs.readdirSync(klasor, { recursive: true }) as string[]) {
    const yol = path.join(klasor, ad);
    let icerik = Buffer.alloc(0);
    try { if (fs.statSync(yol).isFile()) icerik = fs.readFileSync(yol); } catch { /* Chromium’un kilitli dosyası */ }
    for (const gizli of [JETON, 'devir bir an sıfıra', 'arac17_0501']) assert.ok(!icerik.includes(gizli), `${ad}: ${gizli}`);
  }
  await dugme(p, 'Ayarlar').click();
  await p.getByText('Chat takibi açık').waitFor();
}, { basla: false, akilli: true });

await dene('yenilemek açık konuşmayı, kaydırmayı ve yazılanı bozmaz; yeni yorum ve toplantı değişikliği görünür', async ({ p }) => {
  const kart = p.locator('.ch-focus', { hasText: 'Batarya testi' });
  await kart.getByRole('button', { name: 'Takvime ekle' }).click();
  const form = p.getByRole('form', { name: 'Takvime ekle' });
  await form.getByLabel('Başlık').fill('Batarya testi, düzeltilmiş ad');
  yaz(rc, 'R05', 'Y1', 'Bugün sunumu da konuşalım.', rc.saat!());
  await dugme(p, 'Yenile').click();
  await olana(async () => /56 mesaj/.test((await p.locator('.ch-line').textContent())!), 'yeni mesaj geldi', 8000);
  assert.equal(await form.getByLabel('Başlık').inputValue(), 'Batarya testi, düzeltilmiş ad', 'form ve yazılan durur');
  await form.getByRole('button', { name: 'Takvime ekle' }).click();
  await p.locator('.ch-resolved').waitFor();
  const satir = p.locator('.ch-project .ch-entry', { hasText: 'Batarya testi' });
  await satir.click();
  await p.locator('.ch-proof').getByText('Tamam, 5 Ocak 15.30–16.00 kesinleşti').waitFor();
  const yer = () => p.evaluate(() => document.querySelector('.chat')!.closest('.scroll')!.scrollTop), once = await yer(), m13 = rc.mesajlar.M13!;
  yaz(rc, String(m13.rid), 'Y2', 'Oda dolu, 5 Ocak 17.00–17.30 kesinleşti.', rc.saat!(), { tmid: 'M13', u: m13.u });
  await dugme(p, 'Yenile').click();
  await p.locator('.ch-proof .ch-msg', { hasText: 'Oda dolu' }).waitFor({ timeout: 8000 });
  await otur(p);
  assert.ok(Math.abs(await yer() - once) < 160, `${once} → ${await yer()}`);
  await p.locator('.ch-change').first().getByText('17:00').waitFor();
  const saat = async () => Object.values((await kayitlar(p)).meetings).map((x) => x.start);
  assert.deepEqual(await saat(), [930], 'takvim kendiliğinden değişmez');
  await cek(p, 'chat-degisti');
  await dugme(p, 'Güncelle').first().click();
  await olana(async () => (await saat())[0] === 1020, 'onaylayınca değişir');
  await p.keyboard.press('Control+z');
  await olana(async () => (await saat())[0] === 930, 'geri alınır');
}, { akilli: true });

await dene('istek sınırına gelince beklenir, Yenile de istek göndermez; okunanlar aranır', async ({ p }) => {
  rc.araya = (yol, yanit) => { if (yol.includes('/me')) return false; yanit.writeHead(429, { 'content-type': 'application/json', 'retry-after': '120' }); yanit.end('{"success":false}'); return true; };
  await dugme(p, 'Yenile').click();
  await p.locator('.ch-health', { hasText: /Rocket\.Chat’in istek sınırı doldu · sonraki deneme 12:0\d/ }).waitFor({ timeout: 8000 });
  const n = rc.istekler.length;
  await dugme(p, 'Yenile').click();
  await p.getByText(/Rocket\.Chat’in istek sınırı doldu\. 12:0\d olunca kendiliğinden yeniden bakılacak/).waitFor();
  await p.waitForTimeout(500);
  assert.equal(rc.istekler.length, n, 'süre dolmadan istek gitmez');
  await ara(p).fill('arac17_0501');
  await sonuclar(p).first().waitFor();
  assert.equal(rc.istekler.length, n, 'arama da istek göndermez');
  await p.locator('.ch-health').click();
  await p.locator('#ch-durum').getByText('Kısa sürede çok istek gittiği için').waitFor();
  await cek(p, 'chat-bekleme');
});

await dene('sunucuya ulaşılamayınca bekletiyor denmez; Yenile beklemeden dener', async ({ p }) => {
  rc.araya = (_, yanit) => { yanit.destroy(); return true; };
  await dugme(p, 'Yenile').click();
  await p.locator('.ch-health', { hasText: /Rocket\.Chat’e ulaşılamadı · sonraki deneme 12:0\d/ }).waitFor({ timeout: 8000 });
  await p.locator('.ch-health').click();
  await p.locator('#ch-durum').getByText(/konuşma okundu\. Son kontrol 12:0\d/).waitFor();
  await p.locator('#ch-durum').getByText('beklemek istemezsen Yenile de').waitFor();
  await cek(p, 'chat-ulasilamadi');
  await p.keyboard.press('Escape');
  rc.araya = null;
  await dugme(p, 'Yenile').click();
  await p.locator('.ch-health', { hasText: 'Son kontrol' }).waitFor({ timeout: 8000 });
});

await dene('geçmiş ancak açıkça istenince taranır; şerit ilerler, bulunan rapor arşivde kalır, ikinci soru istek göndermez', async ({ p }) => {
  const kisi = ornek.people.find((x) => x.name === 'Ece')!, ben = { u: { _id: kisi.id, username: kisi.username, name: 'Ece' } };
  yaz(rc, 'R05', 'E1', 'T-38 uzun koşum raporu ekte.', AN - 91 * GUN, { ...ben, files: [{ _id: 'f1', name: 'T38_uzun_kosum_v2.pdf', type: 'application/pdf', size: 10 }], attachments: [{ title: 'T38_uzun_kosum_v2.pdf', title_link: '/file-upload/f1/T38_uzun_kosum_v2.pdf' }] });
  yaz(rc, 'R05', 'E2', 'T-38 raporunda bir düzeltme var, bunu kullanın.', AN - 90 * GUN, { ...ben, tmid: 'E1', files: [{ _id: 'f2', name: 'T38_uzun_kosum_v3.pdf', type: 'application/pdf', size: 10 }], attachments: [{ title: 'T38_uzun_kosum_v3.pdf', title_link: '/file-upload/f2/T38_uzun_kosum_v3.pdf' }] });
  let n = rc.istekler.length;
  await ara(p).fill('T-38 uzun koşum');
  await p.getByText('Bu bilgisayardaki arşivde bulunamadı').waitFor();
  await p.waitForTimeout(300);
  assert.equal(rc.istekler.length, n, 'boş sonuç tarama başlatmaz');
  await dugme(p, 'Eski mesajları AI’a tarat…').click();
  const soru = p.getByRole('textbox', { name: 'AI ile bul' });
  assert.equal(await soru.inputValue(), 'Eski mesajları da tara');
  await p.waitForTimeout(200);
  assert.equal(rc.istekler.length, n, 'cümle hazırlanır, göndermek kullanıcıya kalır');
  await soru.press('Enter');
  await p.locator('.ch-past.running, .ch-past.done').first().waitFor();
  await cek(p, 'chat-gecmis');
  await p.locator('.ch-past.done', { hasText: 'Geçmiş tarandı' }).waitFor({ timeout: 20_000 });
  await sonuclar(p).getByText('T38_uzun_kosum_v3.pdf').first().waitFor();
  assert.ok(rc.istekler.length > n);
  await soru.fill('Ece’nin T-38 uzun koşum raporunun son hâli hangisi?');
  n = rc.istekler.length;
  await soru.press('Enter');
  await p.locator('.ch-best').getByRole('heading', { name: 'T38_uzun_kosum_v3.pdf' }).waitFor();
  await cek(p, 'chat-gecmis-bulundu');
  assert.equal(rc.istekler.length, n);
});

await dene('arşiv ekranı: başlangıç, sınır ve sayılar; dönem temizlenir, yeniden inmez, onaylı kayıt durur', async ({ p }) => {
  await p.locator('.ch-focus', { hasText: 'Batarya testi' }).getByRole('button', { name: 'Takvime ekle' }).click();
  await p.getByRole('form').getByRole('button', { name: 'Takvime ekle' }).click();
  await p.locator('.ch-resolved').waitFor();
  await dugme(p, 'Özelleştir').click();
  await dugme(p, 'Eşitleme ve gizlilik').click();
  const bilgi = p.locator('.ch-facts');
  await bilgi.getByText('22 Aralık 2026').waitFor();
  assert.match((await bilgi.textContent())!, /5 Ocak 2027.*55, 8 özel.*[KM]B/s);
  await p.getByLabel('Yalnız özel mesajlar').check();
  await dugme(p, 'Seçileni temizle (8 mesaj)').click();
  await dugme(p, 'Sil').click();
  await p.locator('.ch-facts', { hasText: /Mesaj\s*47/ }).waitFor();
  await cek(p, 'chat-arsiv');
  await dugme(p, 'Kaydet ve dön').click();
  await dugme(p, 'Yenile').click();
  await okundu(p);
  await p.waitForTimeout(300);
  await dugme(p, 'Özel').click();
  await p.getByText('Bu seçime uyan konu yok.').waitFor();
  await dugme(p, 'Tümü').click();
  await dugme(p, 'Özelleştir').click();
  await dugme(p, 'Eşitleme ve gizlilik').click();
  await dugme(p, 'Bu hesabın arşivini sil').click();
  await dugme(p, 'Hepsini sil').click();
  await p.getByRole('heading', { name: 'Chat takibini başlat' }).waitFor();
  assert.equal(Object.values((await kayitlar(p)).meetings).length, 1, 'takvimdeki toplantı durur');
}, { akilli: true });

await dene('özel mesajlar kapatılınca hiçbir yerde görünmez, fotoğraf konuşma açılınca bir kez okunur, kaynak tarayıcıda açılır', async (u) => {
  const { p } = u;
  await disariyiTut(u);
  const jpg = fs.readFileSync(path.join(kok, 'assets/ornek-gosterge.jpg')), yol = '/file-upload/M01-d0/arac17_gosterge.jpg';
  rc.dosyalar[yol] = { tur: 'image/jpeg', veri: jpg };
  await p.locator('.ch-project .ch-entry', { hasText: /CAN|kay/i }).first().waitFor();
  const inen = () => rc.istekler.filter((x) => x.yol.startsWith(yol)).length;
  assert.equal(inen(), 0, 'özet açılırken fotoğraf inmez');
  await ara(p).fill('devir bir an sıfıra');
  await sonuclar(p).getByRole('button', { name: 'Konuyu aç', exact: true }).click();
  await p.locator('.ch-frame img').waitFor({ timeout: 8000 });
  assert.equal(inen(), 1);
  await sonuclar(p).getByRole('button', { name: 'Kapat', exact: true }).click();
  await sonuclar(p).getByRole('button', { name: 'Konuyu aç', exact: true }).click();
  await p.locator('.ch-frame img').waitFor();
  assert.equal(inen(), 1);
  await p.getByRole('button', { name: /^Rocket\.Chat’te aç/ }).click();
  await olana(async () => (await u.app.evaluate(() => (globalThis as { acilan?: string[] }).acilan!.length)) === 1, 'tarayıcı açıldı');
  assert.match((await u.app.evaluate(() => (globalThis as { acilan?: string[] }).acilan![0]))!, /\/channel\/.*msg=M01$/);
  await dugme(p, 'Özete dön').click();
  await dugme(p, 'Özelleştir').click();
  await dugme(p, 'Eşitleme ve gizlilik').click();
  await p.getByRole('switch', { name: 'Özel mesajlar', exact: true }).click();
  await dugme(p, 'Kaydet ve dön').click();
  await dugme(p, 'Özel').click();
  await p.getByText('Bu seçime uyan konu yok.').waitFor();
  await dugme(p, 'Tüm mesajlar').click();
  await p.getByRole('status').getByText('Bu bilgisayardaki arşivde bulunamadı').waitFor();
  await dugme(p, 'Temizle').click();
  await p.getByText('Tüm mesajlar · 47').waitFor();
});

await dene('kapanıp açılınca arşiv, tercihler ve okuma yeri durur; ilk 14 gün yeniden okunmaz', async (u) => {
  await dugme(u.p, 'Özelleştir').click();
  await u.p.getByRole('combobox', { name: 'araç-testleri: Chat’te göster' }).selectOption({ label: 'Test Standı' });
  await dugme(u.p, 'Kaydet ve dön').click();
  await u.p.locator('.ch-project').first().waitFor();
  await u.app.evaluate(({ app }) => app.exit()).catch(() => {});
  await u.app.close().catch(() => {});
  const n = rc.istekler.length, ilk = Date.now(), sonra = AN + 3 * GUN;
  rc.saat = () => sonra + Date.now() - ilk;
  yaz(rc, 'R05', 'S1', 'İki gün önce yazılan mesaj.', AN + GUN + 5 * DK);
  const y = await ac({ ornek: false, saat: new Date(sonra).toISOString(), klasor: u.klasor, en: 1280, boy: 900 });
  try {
    await dugme(y.p, 'Chat').click();
    await okundu(y.p);
    await ara(y.p).fill('İki gün önce yazılan');
    await sonuclar(y.p).getByText('yazılan mesaj').waitFor({ timeout: 10_000 });
    await ara(y.p).fill('devir bir an sıfıra');
    await sonuclar(y.p).first().waitFor();
    await dugme(y.p, 'Özelleştir').click();
    assert.equal(await y.p.getByRole('combobox', { name: 'araç-testleri: Chat’te göster' }).locator('option:checked').textContent(), 'Test Standı');
    const gecmis = rc.istekler.slice(n).filter((x) => x.yol.includes('.history'));
    for (const x of gecmis) assert.ok(Date.parse(new URL(x.yol, 'http://x').searchParams.get('oldest')!) >= AN - 60 * DK, x.yol);
    assert.deepEqual(y.hatalar, []);
  } finally {
    await y.kapat();
  }
});

const yigin = (p: Page) => p.locator('.ch-latehead + .ch-pile');
await dene('dünden birkaç iş açıksa hepsi kartların altında görünür, satırdan çözülür ve geri alınır', async ({ p }) => {
  await p.getByRole('heading', { name: /^Dikkat isteyen 3 konu daha$/ }).waitFor();
  await p.getByText('3 dünden açık', { exact: true }).waitFor();
  assert.equal(await yigin(p).locator('.ch-entry').count(), 3);
  assert.equal(await yigin(p).locator('.ch-entry em', { hasText: 'Dünden' }).count(), 3);
  await cek(p, 'chat-dunden');
  const satir = yigin(p).locator('li', { hasText: 'Rev B' });
  await satir.hover();
  await satir.getByRole('button', { name: /^Çözüldü/ }).click();
  await p.getByRole('heading', { name: 'Dikkat isteyen 2 konu daha' }).waitFor();
  await dugme(p, 'Geri al').click();
  await p.getByRole('heading', { name: 'Dikkat isteyen 3 konu daha' }).waitFor();
}, { eski: 3 });

await dene('on dört iş geciktiyse sayısı ve dökümü yazar, altısı görünür, kalanı ve kalabalık sütun yerinde açılır', async (u) => {
  const { p } = u, baslik = p.getByRole('heading', { name: 'Dikkat isteyen 14 konu daha' });
  await baslik.waitFor();
  await p.getByText('2 geciken · 4 dünden açık · 8 günlerdir açık', { exact: true }).waitFor();
  const is = yigin(p).locator('.ch-entry');
  assert.equal(await is.count(), 6);
  assert.equal(await p.locator('.ch-focus .ch-kind.gone').textContent(), '31 Ara geçti', 'günü en önce geçen karttadır');
  assert.deepEqual((await is.locator('em').allTextContents()).slice(0, 2), ['3 Oca geçti', '4 Oca geçti']);
  await cek(p, 'chat-geciken');
  await dugme(p, '8 konu daha').click();
  assert.equal(await is.count(), 14);
  // Konuşma basılan satırın altında açılır, liste ne kadar uzun olursa olsun.
  await is.nth(8).click();
  const satir = (await is.nth(8).boundingBox())!, konusma = (await yigin(p).locator('.ch-proof').boundingBox())!;
  assert.ok(konusma.y > satir.y && konusma.y < satir.y + satir.height + 40, `${satir.y} → ${konusma.y}`);
  await cek(p, 'chat-geciken-acik');
  await p.keyboard.press('Escape');
  await dugme(p, 'Daha az göster').click();
  assert.equal(await is.count(), 6);
  // Kalabalık proje tabloda ilk dört işini gösterir.
  const diger = p.locator('.ch-project[aria-label="Diğer"]'), sutun = diger.locator('.ch-bucket').first(), daha = diger.getByRole('button', { name: /^Diğer, Benden beklenen: \d+ konu daha$/ });
  assert.equal(await sutun.locator('.ch-entry').count(), 4);
  await daha.click();
  assert.ok(await sutun.locator('.ch-entry').count() > 6);
  for (const [tema, en, boy] of [['dark', 1551, 850], ['light', 860, 800], ['light', 420, 800]] as const) {
    await cagir(p, 'settings', { theme: tema });
    await boyut(u.app, en, boy);
    await otur(p);
    const tasan = await p.evaluate(() => { const s = document.querySelector('.chat')!.closest('.scroll')!; return [...document.querySelectorAll('.ch-pile *, .ch-project *')].filter((x) => !x.closest('svg') && x.getBoundingClientRect().right > s.getBoundingClientRect().right + 1).length; });
    assert.equal(tasan, 0, `${en}`);
    await cek(p, `chat-geciken-${en}`);
  }
}, { eski: 14 });

await rc.kapat();
await ai.kapat();
