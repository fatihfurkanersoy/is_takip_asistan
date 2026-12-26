// Çalışma Günlüğü’nde yapay zekâ: yazarken tek öneri, yeni iş taslağı ve kayıtlı işi inceleme.
// Her adımda hem görünen hem de modele ve GitLab’a giden istek sayılır.
import assert from 'node:assert/strict';
import type { Locator, Page } from 'playwright-core';
import { deniz, ornekIs, osman } from '../ekip-ornek.ts';
import { EKIP, KENDI, oneriIsleri, YAKIN, YENI } from '../oneri-ornek.ts';
import { ekipIsi } from '../sahte-gitlab.ts';
import {
  acilanlar, ad, bekle, bozul, BUGUN, cagir, cek, cikipDon, defter, dene, DUN, ekle, form, formOkumalari, git, karsitlik, kart, model, okumalar, olana, oneri, serit, sorular, sure, sustur, TASLAK, yanit,
} from './oneri-yardim.ts';
import { boyut, dugme, kayitlar, komut, otur } from './yardim.ts';

const PARMAK = 'Pompa sürücüsü | Basınç sensörü kalibrasyonu';
const gunluk = (p: Page) => dugme(p, 'Çalışma Günlüğü').click();
const panel = (p: Page) => p.getByRole('region', { name: 'AI ile incele' });
const yaz = (p: Page, day: string, title: string, minutes: number | null, ek: object = {}) => komut(p, { type: 'work.add', day, title, minutes, ...ek });
const satir = (p: Page, title: string, gun = BUGUN) => kart(p, gun).locator('.workrow', { hasText: title });
/** Formdaki elle aramanın bulduğu işler. */
const bulunan = (p: Page) => form(p).getByRole('listbox').getByRole('option');
/** Taslağın başlığı, tarayıcıya giden başlık ve başlığın ekranda sığmayan yeri var mı? */
const baslikta = (taslak: Locator) => taslak.getByLabel('Başlık');
const gidenler = async (u: Parameters<typeof acilanlar>[0]) => Object.fromEntries(new URL((await acilanlar(u)).at(-1)!).searchParams);
const giden = async (u: Parameters<typeof acilanlar>[0]) => (await gidenler(u))['issue[title]'];
/** Taslakta seçili etiketler: S3, S2, S1. */
const etiketleri = async (taslak: Locator) => [
  await taslak.getByLabel('S3 etiketi').inputValue(), (await taslak.locator('.pill[aria-pressed="true"]').evaluateAll((x) => x.map((e) => (e as HTMLElement).title))).join(), await taslak.getByLabel('S1 etiketi').inputValue(),
];
const kesik = (l: Locator) => l.evaluate((e) => e.scrollWidth > e.clientWidth || e.scrollHeight > e.clientHeight);
/** Klavye odağı kutunun içinde mi? */
const odakta = (l: Locator) => l.evaluate((e) => e === document.activeElement || e.contains(document.activeElement));

await dene('günlüğü açmak sormaz; öneri ayrılmış yerine gelir, form büyümez, imleç yazıda kalır, Enter öneriyi kabul etmez', async ({ p }) => {
  await yaz(p, DUN, KENDI, 60);
  await gunluk(p);
  await bekle(700);
  assert.deepEqual([sorular().length, okumalar().length, await p.locator('.advice, .review').count()], [0, 0, 0], 'kayıtlı satırın altında öneri, rozet ya da boş yer yok');

  await ekle(p);
  const once = await form(p).boundingBox();
  await p.keyboard.type('4h 15m');
  await form(p).getByText('4 sa 15 dk', { exact: true }).waitFor();
  await p.keyboard.press('Tab');
  await p.keyboard.type(EKIP);
  await dugme(serit(p), `Bağla, #31 ${PARMAK}`).waitFor();
  assert.equal(await serit(p).getByRole('status').textContent(), `Öneri: #31 ${PARMAK}, @ahmet`, 'ekran okuyucu yazmayı kesmeden söyler');
  assert.deepEqual(await form(p).boundingBox(), once, 'hiçbir şey kaymaz');
  await form(p).getByText('4 sa 15 dk', { exact: true }).waitFor();
  assert.deepEqual(await ad(p).evaluate((e: HTMLInputElement) => [e === document.activeElement, e.selectionStart]), [true, EKIP.length], 'imleç yerinde');
  await cek(p, 'ai-yazarken');

  await p.keyboard.press('Enter');
  await satir(p, EKIP).waitFor();
  await bekle(700);
  assert.deepEqual(await defter(p), [[EKIP, 255, null, false]], 'Enter yalnız ekler');
  assert.equal(await serit(p).getByRole('button').count(), 0, 'öneri yeni satıra taşınmaz');
  assert.deepEqual([sorular().length, okumalar().length], [0, 0], 'açık yerel eşleşme modele de sorulmaz');
});

await dene('tuşlar arasında istek yok, durunca bir kez sorulur; süre, odak ve aynı metin yeniden sormaz', async ({ p }) => {
  model.cevap = () => yanit(TASLAK);
  await ekle(p);
  await ad(p).pressSequentially(YENI, { delay: 40 });
  assert.equal(sorular().length, 0, `${YENI.length} tuş boyunca istek yok`);
  await dugme(serit(p), 'İncele, Yeni issue önerisi').waitFor();
  assert.equal(sorular().length, 1);
  assert.match(sorular()[0]!.govde!.messages.at(-1)!.content, /yedek pil ölçer/);
  await sure(p).fill('2');
  await sure(p).fill('2,5');
  await form(p).getByLabel('Proje').selectOption({ label: 'KTR' });
  await ad(p).focus();
  await p.keyboard.press('End');
  await p.keyboard.type(' ');
  await p.keyboard.press('Backspace');
  await bekle(900);
  assert.equal(await oneri(p), 'Yeni issue önerisi', 'öneri yerinde durur');
  // Tek harf, yalnız süre, hiçbir işi anlatmayan sözcükler ve silinen metin de sormaz.
  for (const metin of ['a', '2 saat', 'dün sabah', '']) {
    await ad(p).fill(metin);
    await bekle(600);
    assert.equal(await oneri(p), '', metin);
  }
  // Harfleri birleştirerek yazan klavyede metin tamamlanana kadar beklenir.
  const cdp = await p.context().newCDPSession(p);
  await cdp.send('Input.imeSetComposition', { text: KENDI, selectionStart: KENDI.length, selectionEnd: KENDI.length });
  assert.equal(await ad(p).inputValue(), KENDI);
  await bekle(800);
  assert.equal(await oneri(p), '');
  await cdp.send('Input.insertText', { text: KENDI });
  await dugme(serit(p), /^Bağla, #12 /).waitFor();
  assert.equal(await ad(p).inputValue(), KENDI);
  assert.deepEqual([sorular().length, okumalar().length], [1, 0]);
});

await dene('yalnız Bağla seçer, Ekle kaydeder; elle seçim önce gelir, kapatılan öneri aynı metinde dönmez', async ({ p }) => {
  await ekle(p);
  await ad(p).fill(KENDI);
  await dugme(serit(p), /^Bağla, #12 /).waitFor();
  // Klavyeyle: öneriye gidip basmak bağlar, kaydetmez.
  for (let i = 0; i < 8 && !(await odakta(dugme(serit(p), /^Bağla, #12 /))); i++) await p.keyboard.press('Tab');
  await p.keyboard.press('Enter');
  await serit(p).getByText('#12 bağlandı').first().waitFor();
  assert.deepEqual([await defter(p), await odakta(ad(p))], [[], true]);
  await p.keyboard.press('Enter');
  await satir(p, KENDI).getByText('#12').waitFor();
  assert.deepEqual(await defter(p), [[KENDI, null, 12, false]], 'süre boş kalabilir, kutu elle işaretlenir');

  await ad(p).fill(EKIP);
  await dugme(serit(p), 'Öneriyi kapat').click();
  assert.deepEqual([await oneri(p), await odakta(ad(p))], ['', true]);
  await p.keyboard.type('x');
  await p.keyboard.press('Backspace');
  await bekle(800);
  assert.equal(await oneri(p), '', 'aynı metinde yeniden gösterilmez');
  await p.keyboard.press('Enter');
  await satir(p, EKIP).waitFor();

  // Elle seçilen iş varken öneri gelmez, kaldırılınca da aynı metin için dönmez.
  await ad(p).fill(`${KENDI}, ikinci kez`);
  await dugme(form(p), 'GitLab işi').click();
  await p.keyboard.type('#18');
  await bulunan(p).first().waitFor();
  await dugme(form(p), 'Bağla').click();
  await serit(p).getByText('#18 bağlandı').first().waitFor();
  await bekle(700);
  assert.equal(await dugme(serit(p), /^Bağla/).count(), 0);
  await dugme(serit(p), 'GitLab bağını kaldır, #18').click();
  await bekle(700);
  assert.equal(await oneri(p), '');
  await p.keyboard.press('Enter');
  await satir(p, 'ikinci kez').waitFor();
  assert.deepEqual((await defter(p)).map((x) => x[2]), [12, null, null]);
  assert.deepEqual([sorular().length, okumalar().length], [0, 0]);
});

await dene('yeni iş taslağı: ürün, platform, tür ve şablon; form hazır açılır, dönüş en çok bir okumadır ve hiçbir şeyi değiştirmez', async (u) => {
  const { p } = u;
  git.sablonlar = { 'Yazılım': '## Kod\n\n/label ~"S1::Yazılım"', 'Donanım': '## Devre\n\n/label ~"S1::Donanım"' };
  model.cevap = () => yanit(TASLAK);
  await ekle(p);
  await sure(p).fill('1,5');
  await ad(p).fill(YENI);
  await dugme(serit(p), 'İncele, Yeni issue önerisi').click();
  const taslak = p.getByRole('group', { name: 'Yeni issue önerisi' }), sablon = taslak.getByLabel('Şablon'), etiketler = () => etiketleri(taslak);
  assert.equal(await taslak.getByLabel('Başlık').inputValue(), TASLAK.baslik);
  assert.deepEqual(await etiketler(), ['S3::Analog', '', 'S1::Donanım'], 'platform tahminle doldurulmaz');
  await taslak.getByText('Hangisi?').waitFor();
  assert.deepEqual([await taslak.locator('.pill').allTextContents(), (await taslak.getByLabel('S2 etiketi').locator('option').allTextContents()).sort()], [['Doğrulama'], ['Belge', 'Diğer', 'Doğrulama', 'Geliştirme']], 'ürünün platformu önde, bilinenlerin hepsi listededir');
  await olana(async () => (await sablon.inputValue()) === 'Donanım', 'şablon türe göre seçilir');
  await taslak.getByText('Açıklamanın en altına: /label ~"S3::Analog"').waitFor();
  await taslak.getByLabel('S2 etiketi').selectOption('S2::Belge');
  assert.deepEqual([await etiketler(), await taslak.locator('.pill').allTextContents()], [['S3::Analog', 'S2::Belge', 'S1::Donanım'], ['Belge', 'Doğrulama']]);
  await taslak.locator('.pill', { hasText: 'Doğrulama' }).click();
  await taslak.getByLabel('S1 etiketi').selectOption('S1::Yazılım');
  assert.deepEqual(await etiketler(), ['S3::Analog', 'S2::Doğrulama', 'S1::Yazılım'], 'birini değiştirmek öbürlerini sıfırlamaz');
  await olana(async () => (await sablon.inputValue()) === 'Yazılım', 'tür değişince şablon da değişir');
  await taslak.getByText('Açıklamanın en altına: /label ~"S2::Doğrulama" ~"S3::Analog"').waitFor();
  await cek(p, 'ai-taslak');
  const okunan = formOkumalari().length;
  assert.equal(okunan, 5, 'şablon adları, dosyaları, iki şablon ve sürüm bir kez okunur');
  for (let i = 0; i < 3; i++) await cikipDon(u);
  await bekle(200);
  assert.equal(okumalar().length, 0, 'form açılmadan başka programa geçip dönmek okutmaz');

  // Taslak açıkken uyan bir iş gelirse form açılmadan önce o gösterilir.
  const gelen = ekipIsi(git, ornekIs(60, 'KTR | Yedek pil ölçer kartı tasarımı', BUGUN, null, [deniz], null, { updated_at: `${BUGUN}T15:00:00Z` }));
  git.isler.push(gelen);
  await cagir(p, 'readTeam', true);
  await olana(async () => (await cagir<{ issues: { iid: number }[] }>(p, 'findIssues', '#60', false)).issues.some((i) => i.iid === 60 && 'title' in i && !!i.title), 'ekip okuması yeni işi getirdi');
  await dugme(taslak, 'GitLab’da aç').click();
  await taslak.getByText('Bu arada uyan bir iş bulundu.').waitFor();
  assert.deepEqual(await acilanlar(u), []);
  await dugme(taslak, `Bağla, #60 ${TASLAK.baslik}`).waitFor();

  // Kullanıcı yine de açabilir. Adrese yalnız gördüğü başlık girer.
  await taslak.getByLabel('Başlık').fill('KTR | Pil ölçer & yedeği #2');
  git.istekler.length = 0;
  await dugme(taslak, 'Yine de GitLab’da aç').click();
  await taslak.getByText('Form tarayıcıda açıldı.').waitFor();
  assert.deepEqual(await gidenler(u), { 'issue[title]': 'KTR | Pil ölçer & yedeği #2', issuable_template: 'Yazılım', 'issue[description]': '\n\n/label ~"S2::Doğrulama" ~"S3::Analog"\n' });
  assert.equal(okumalar().length, 0, 'açmak öneri için GitLab’a istek göndermez');

  const once = [await defter(p), await sure(p).inputValue(), await ad(p).inputValue(), await etiketler(), await serit(p).textContent(), await p.locator('.toast').count()];
  await cikipDon(u);
  await olana(() => okumalar().length > 0, 'dönüşte bilgi bir kez tazelenir');
  for (let i = 0; i < 10; i++) await cikipDon(u);
  await bekle(300);
  const adres = new URL(okumalar()[0]!.yol, git.url);
  assert.deepEqual([okumalar().length, adres.pathname, Object.fromEntries(adres.searchParams)], [1, '/api/v4/projects/ekip%2Fisler/issues', { scope: 'all', order_by: 'updated_at', sort: 'desc', per_page: '50', page: '1' }]);
  assert.deepEqual([await defter(p), await sure(p).inputValue(), await ad(p).inputValue(), await etiketler(), await serit(p).textContent(), await p.locator('.toast').count()], once, 'dönüş ekranda hiçbir şeyi değiştirmez');
  assert.equal(sorular().length, 1, 'model yeniden çağrılmaz');

  // Taslak kapanınca yazılan çalışma durur, eklenince bağ kurulmaz.
  await dugme(taslak, 'Taslağı kapat').click();
  assert.ok(await odakta(ad(p)));
  await p.keyboard.press('Enter');
  await satir(p, YENI).waitFor();
  assert.deepEqual(await defter(p), [[YENI, 90, null, false]]);
});

await dene('taslağın başlığı: uzunu kesilmeden okunur ve forma eksiksiz gider; elle yazılanın yerine yeni öneri geçmez', async (u) => {
  const { app, p } = u, YENISI = 'KTR | Pil ölçer kartı tasarımı', ELLE = 'KTR | Kendi yazdığım başlık';
  const UZUN = 'KTR | Yedek pil ölçer kartı & şarj devresi | İğne uçlu ölçüm noktalarının yerleşimi, ısıl davranışı ve güç çevrimi boyunca doğrulanması';
  model.cevap = () => yanit({ ...TASLAK, baslik: UZUN });
  await ekle(p);
  await ad(p).fill(YENI);
  await dugme(serit(p), 'İncele, Yeni issue önerisi').click();
  const taslak = p.getByRole('group', { name: 'Yeni issue önerisi' }), baslik = baslikta(taslak);
  await baslik.waitFor();
  // Görünen ile giden ayrı ölçülür: dar pencerede alt satıra geçer, veri hiçbir yerde eksilmez.
  for (const en of [1551, 700, 400]) {
    await boyut(app, en, 850);
    await otur(p);
    assert.equal(await kesik(baslik), false, `${en}: başlığın tamamı okunur`);
  }
  await cek(p, 'ai-baslik-uzun');
  await boyut(app, 1551, 850);
  assert.equal(await baslik.inputValue(), UZUN);
  await dugme(taslak, 'GitLab’da aç').click();
  await taslak.getByText('Form tarayıcıda açıldı.').waitFor();
  assert.equal(await giden(u), UZUN);

  // Başlık tek satırdır: Enter kaydetmez, yapıştırılan satır sonu boşluk olur.
  await baslik.press('Enter');
  assert.deepEqual([await baslik.inputValue(), await defter(p)], [UZUN, []]);
  await baslik.fill('KTR | Kendi\n  yazdığım başlık');
  assert.equal(await baslik.inputValue(), ELLE);

  // Yeni öneri yazılanın yanında durur. Modele beğenilmeyen diye kullanıcının cümlesi değil, kendi başlığı gider.
  model.cevap = () => yanit({ baslik: YENISI });
  await dugme(taslak, 'Yeniden öner').click();
  await taslak.getByText(`Yeni öneri: ${YENISI}`).waitFor();
  assert.equal(await baslik.inputValue(), ELLE);
  assert.equal(JSON.parse(sorular().at(-1)!.govde!.messages[1]!.content).begenilmeyen_baslik, UZUN);
  await cek(p, 'ai-baslik-elle');
  await dugme(taslak, 'Taslağı kapat').click();
  await dugme(serit(p), 'İncele, Yeni issue önerisi').click();
  assert.equal(await baslik.inputValue(), ELLE, 'taslak kapanıp açılınca da durur');
  await dugme(taslak, 'GitLab’da aç').click();
  await taslak.getByText('Form tarayıcıda açıldı.').waitFor();
  assert.equal(await giden(u), ELLE);
  await dugme(taslak, 'Bunu kullan').click();
  assert.deepEqual([await baslik.inputValue(), await odakta(baslik), await taslak.getByText('Yeni öneri:').count()], [YENISI, true, 0]);

  // Model yarım başlık yazarsa eldeki tam başlık durur. Dokunulmamış başlığın yerine tam olan geçer.
  model.cevap = () => yanit({ baslik: 'KTR |' });
  await dugme(taslak, 'Yeniden öner').click();
  await taslak.getByText('Başka bir başlık önerilemedi.').waitFor();
  assert.equal(await baslik.inputValue(), YENISI);
  await ad(p).fill(`${YENI} ve denedim`);
  await dugme(serit(p), /^İncele/).waitFor({ state: 'detached' });
  await bekle(700);
  assert.equal(await oneri(p), '', 'yazarken yarım taslak çıkmaz');
});

await dene('başlık önerilemezse “KTR |” öneri gibi sunulmaz: eksik olduğu yazar, kullanıcı tamamlar', async (u) => {
  const { p, ktr } = u, TAM = 'KTR | Yedek pil ölçer & şarj | güç kartının üç sıcaklıkta doğrulanması';
  model.cevap = () => yanit({ ...TASLAK, baslik: 'KTR |' });
  await yaz(p, BUGUN, YENI, 60, { projectId: ktr });
  await gunluk(p);
  await dugme(p, 'AI ile incele').click();
  const taslak = panel(p).getByRole('group', { name: 'Yeni issue', exact: true }), baslik = baslikta(taslak), eksik = taslak.getByText('Başlık önerilemedi. Yapılan işi sen yaz.');
  await eksik.waitFor();
  assert.deepEqual([await baslik.inputValue(), await panel(p).getByText('Yeni issue önerisi').count(), await baslik.getAttribute('aria-describedby')], ['KTR |', 0, await eksik.getAttribute('id')]);
  assert.equal(await taslak.getByLabel('S1 etiketi').inputValue(), 'S1::Donanım', 'gelen etiketler durur');
  assert.equal(await taslak.getByText(/hazır gelir/).count(), 0);
  assert.ok((await karsitlik(eksik)) >= 4.5);
  await cek(p, 'ai-baslik-eksik');
  await dugme(taslak, 'Yeniden öner').click();
  await taslak.getByText('Yine başlık önerilemedi.').waitFor();
  assert.deepEqual([await baslik.inputValue(), await eksik.count(), sorular().length], ['KTR |', 1, 2], 'her basış tek istektir');

  await baslik.fill('KTR | ');
  assert.equal(await eksik.count(), 1, 'ayraçtan sonrası boşken eksiktir');
  await baslik.fill('KTR | Güç |');
  assert.equal(await eksik.count(), 0, 'yazarken uyarı yanıp sönmez');
  await baslik.fill(TAM);
  assert.deepEqual([await eksik.count(), await kesik(baslik), await taslak.getByText('Yine başlık önerilemedi.').count(), await taslak.getByText(/Başlık ve etiketler hazır gelir\./).count()], [0, false, 0, 1]);
  await cek(p, 'ai-baslik-tamam');
  await dugme(taslak, 'GitLab’da aç').click();
  await taslak.getByText('Form tarayıcıda açıldı.').waitFor();
  assert.deepEqual([await giden(u), await baslik.inputValue(), await defter(p)], [TAM, TAM, [[YENI, 60, null, false]]]);
});

await dene('model susarken eklemek, elle bağlamak ve vazgeçmek beklemez; geç yanıt hiçbir yere yazılmaz', async ({ p }) => {
  const susan = sustur(), gec = yanit({ ...TASLAK, metin: 'KTR için yedek pil ölçer kartını tasarladım' });
  await ekle(p);
  await ad(p).fill(YENI);
  await olana(() => susan.sayi() === 1, 'istek gitti');
  assert.equal((await serit(p).textContent())!.trim(), '', 'bekleme satırda görünmez');
  assert.equal(await form(p).getByRole('alert').count(), 0);
  await dugme(form(p), 'GitLab işi').click();
  await p.keyboard.type('#18');
  await bulunan(p).first().click();
  await serit(p).getByText('#18 bağlandı').first().waitFor();
  susan.birak(gec);
  await bekle(250);
  await serit(p).getByText('#18 bağlandı').first().waitFor();
  await p.keyboard.press('Enter');
  await satir(p, YENI).getByText('#18').waitFor();

  // Ekle, yanıtı beklemeden kaydeder. Geç gelen yeni satırda görünmez.
  await ad(p).fill(YAKIN);
  await olana(() => susan.sayi() === 1, 'ikinci istek beş saniye sonra gider', 7000);
  await p.keyboard.press('Enter');
  await satir(p, YAKIN).waitFor();
  susan.birak(yanit({ eslesme: 'guclu', is: 18 }));
  await bekle(250);
  assert.equal(await oneri(p), '');
  assert.deepEqual((await defter(p)).map((x) => [x[0], x[2]]), [[YENI, 18], [YAKIN, null]]);

  // Bağlı kayıttan sonrakine geçince sorulur, yanıt gelince görünür.
  await p.keyboard.press('Escape');
  await yaz(p, BUGUN, 'Kablo demetini yeniden çizdim', 30);
  await dugme(p, 'AI ile incele').click();
  await dugme(panel(p), 'Sonraki kayıt').click();
  await olana(() => susan.sayi() === 1, 'inceleme öbür kayıtlarla birlikte sorulur');
  susan.birak(yanit({ eslesme: 'guclu', is: 18 }));
  await panel(p).getByRole('heading', { name: 'KTR | Kablo demeti çizimi' }).waitFor();
  assert.equal(sorular().length, 3);

  // Beklerken elle arama çalışır. Kapanan panel geç yanıtla açılmaz.
  await dugme(panel(p), 'Sonraki kayıt').click();
  await panel(p).getByText('Öneri aranıyor…').waitFor();
  await olana(() => susan.sayi() === 1, 'istenen inceleme beş saniyeyi beklemez', 2500);
  await panel(p).getByRole('combobox', { name: 'GitLab işi ara' }).fill('hız sınırı');
  await panel(p).getByRole('option', { name: /#33/ }).waitFor();
  await p.keyboard.press('Escape');
  await dugme(panel(p), 'İncelemeyi kapat').click();
  susan.birak(yanit({ eslesme: 'guclu', is: 18 }));
  await bekle(250);
  assert.equal(await panel(p).count(), 0);
  assert.deepEqual((await defter(p)).map((x) => x[2]), [18, null, null]);
});

await dene('hata “uyan iş yok” sayılmaz ve yinelenmez; model ya da GitLab yokken kayıt, elle bağ ve form çalışır', async (u) => {
  const { p } = u;
  bozul(503);
  await ekle(p);
  await ad(p).fill(YENI);
  await olana(() => sorular().length === 1, 'istek gitti');
  await bekle(400);
  assert.equal((await serit(p).textContent())!.trim(), '', 'yazarken hata söylenmez, taslak önerilmez');
  await ad(p).fill(YAKIN);
  await bekle(700);
  assert.equal(sorular().length, 1, 'bekleme süresinde yeniden denenmez');
  await p.keyboard.press('Enter');
  await satir(p, YAKIN).waitFor();
  await p.keyboard.press('Escape');

  await dugme(p, 'AI ile incele').click();
  // Model yanıt vermese de eldeki işler görünür: nedeni yazar, yakın iş listededir, yeni iş önerilmez.
  await panel(p).getByText('Yapay zekâ API’si hata verdi (503). Yakın bir iş var ama aynı iş olduğu kesin değil.').waitFor();
  assert.equal(sorular().length, 2, 'yazarken alınan hata incelemeyi bekletmez');
  assert.deepEqual(await panel(p).getByRole('listbox', { name: 'Yakın işler' }).getByRole('option').allInnerTexts().then((x) => x.map((y) => y.replace(/\s+/g, ' ').trim())), ['#18 KTR | Kablo demeti çizimi']);
  assert.equal(await panel(p).getByRole('group', { name: 'Yeni issue önerisi' }).count(), 0);
  await cek(p, 'ai-yanitsiz');
  await dugme(panel(p), 'Yeniden dene').click();
  await olana(() => sorular().length === 3, 'Yeniden dene hemen gönderdi');
  await panel(p).getByText(/^Yapay zekâ API’si hata verdi \(503\)\./).waitFor();
  // Taslak modelsiz de hazırlanır: başlığı kullanıcı yazar.
  await dugme(panel(p), 'Yeni issue aç').click();
  const taslak = panel(p).getByRole('group', { name: 'Yeni issue', exact: true });
  await taslak.getByText('Başlık önerilemedi. Yapılan işi sen yaz.').waitFor();
  await dugme(taslak, 'GitLab’da aç').click();
  await olana(async () => (await acilanlar(u)).length === 1, 'form açıldı');
  assert.ok(!decodeURIComponent((await acilanlar(u))[0]!).includes(YAKIN), 'yazılan çalışma adrese girmez');

  // Yapay zekâ kapatılınca düğmeleri de gider. Yazarken öneri, okunmuş işlerden sürer; belirsiz olan seçtirilmez, yeni iş ve yazım önerilmez.
  await cagir(p, 'leaveAi');
  await dugme(p, 'AI ile incele').waitFor({ state: 'detached' });
  assert.equal(await panel(p).count(), 0);
  await p.locator('.gitlabcard').waitFor();
  await ekle(p);
  await ad(p).fill(YENI);
  await bekle(700);
  assert.equal(await oneri(p), '');
  await ad(p).fill(`${YAKIN} sonra`);
  await dugme(serit(p), 'İncele, 1 yakın iş').waitFor();
  await ad(p).fill(KENDI);
  await dugme(serit(p), /^Bağla, #12 /).waitFor();
  await cek(p, 'ai-kapali');
  await dugme(serit(p), 'Öneriyi kapat').click();
  await dugme(form(p), 'GitLab işi').click();
  await p.keyboard.type('akım');
  await bulunan(p).filter({ hasText: '#12' }).click();
  await p.keyboard.press('Enter');
  await satir(p, KENDI).getByText('#12').waitFor();
  // Öneri istenmiyorsa GitLab ayarlarının altından kapanır. Yapay zekâ bağlıyken aynı ayar onun sayfasındadır.
  await dugme(p, 'Ayarlar').click();
  await p.getByRole('switch', { name: 'Günlükte yazarken iş öner' }).click();
  await gunluk(p);
  await ekle(p);
  await ad(p).fill(`${KENDI} yine`);
  await bekle(400);
  assert.equal(await oneri(p), '');

  // GitLab’a ulaşılamasa da numara bağlı projenin işidir. Görev süresiyle biter, günlük dışa aktarılır.
  git.araya = (_, yanitla) => !!yanitla.writeHead(502).end();
  await ad(p).fill('Bilinmeyen işe çalıştım');
  await dugme(form(p), 'GitLab işi').click();
  await p.keyboard.type('#777');
  await dugme(form(p), 'Bağla').click();
  await p.keyboard.press('Enter');
  await satir(p, 'Bilinmeyen işe').getByText('#777').waitFor();
  await p.keyboard.press('Escape');
  await komut(p, { type: 'task.add', title: 'Kutuyu hazırla', projectId: null, day: BUGUN });
  await dugme(p, 'Planım').click();
  await dugme(p, 'Tamamla, Kutuyu hazırla').click();
  await p.locator('.logform').getByLabel('Harcanan süre').fill('1,5');
  await p.keyboard.press('Enter');
  await p.locator('.logform').waitFor({ state: 'detached' });
  await gunluk(p);
  await dugme(p, 'Dışa aktar').click();
  const metin = (await p.locator('.mdview').textContent())!;
  for (const ad of [YAKIN, KENDI, 'Bilinmeyen işe çalıştım', 'Kutuyu hazırla']) assert.ok(metin.includes(ad), ad);
  assert.deepEqual((await defter(p)).map((x) => [x[1], x[2]]), [[90, null], [null, null], [null, 12], [null, 777]]);
  assert.equal(sorular().length, 4);
});

await dene('yazım önerisi önceki ve sonraki hâliyle görünür, yalnız günlükteki metni değiştirir', async ({ p, ktr }) => {
  const BOZUK = 'Test masasında ki vidaları değiştirdim', DUZGUN = 'Test masasındaki vidaları değiştirdim';
  model.cevap = () => yanit({ metin: DUZGUN });
  // Süresiyle bitirilen görev: metin günlükte düzeltilir, görevin adı durur.
  const id = await komut(p, { type: 'task.add', title: BOZUK, projectId: ktr });
  await komut(p, { type: 'work.finish', id, day: BUGUN, minutes: 45 });
  assert.equal(sorular().length, 0, 'görevi bitirmek sormaz');
  await gunluk(p);
  await dugme(p, 'AI ile incele').click();
  await panel(p).getByRole('tab', { name: 'Metin' }).click();
  await panel(p).getByText('Önerilen').waitFor();
  assert.deepEqual([await panel(p).locator('.fixpair dd').allTextContents(), await panel(p).locator('mark').allTextContents()], [[BOZUK, DUZGUN], ['masasındaki']]);
  assert.equal(sorular().length, 1, 'iki sekme aynı yanıtı kullanır');
  await cek(p, 'ai-metin');
  await dugme(panel(p), 'Uygula').click();
  await panel(p).getByText('Metin düzeltildi.').waitFor();
  await bekle(700);
  const { tasks } = await kayitlar(p);
  assert.deepEqual([await defter(p), tasks[id]!.title, !!tasks[id]!.doneAt], [[[DUZGUN, 45, null, false]], BOZUK, true]);
  assert.equal(sorular().length, 1, 'düzeltmek yeniden sormaz');
  await dugme(panel(p), 'İncelemeyi kapat').click();

  // Yazarken: başka öneri yoksa tek satırda teklif edilir, istenince uygulanır.
  await ekle(p);
  await ad(p).fill(`${BOZUK}, sonra`);
  model.cevap = () => yanit({ metin: `${DUZGUN}, sonra` });
  await dugme(serit(p), `Uygula, ${DUZGUN}, sonra`).click();
  assert.deepEqual([await ad(p).inputValue(), await odakta(ad(p))], [`${DUZGUN}, sonra`, true]);
  await bekle(700);
  assert.equal(sorular().length, 2);
  await p.keyboard.press('Enter');
  await satir(p, 'sonra').waitFor();
  assert.deepEqual((await defter(p)).map((x) => x[0]), [DUZGUN, `${DUZGUN}, sonra`]);
});

await dene('inceleme özetin yerinde açılır; aynı çalışmanın öbür günü işaretli gelir, süreler ayrı kalır', async ({ p, ktr }) => {
  model.cevap = () => yanit(TASLAK);
  const bagli = { project: 'ekip/isler', iid: 31, url: `${git.url}/ekip/isler/-/issues/31` };
  await yaz(p, DUN, KENDI, 120, { projectId: ktr });
  await yaz(p, BUGUN, KENDI, 150, { projectId: ktr });
  await yaz(p, BUGUN, EKIP, 45, { link: bagli });
  await yaz(p, BUGUN, YENI, null);
  await gunluk(p);
  const yan = p.locator('.logside'), liste = p.locator('.logflow'), once = [await yan.boundingBox(), await liste.boundingBox()].map((k) => [k!.x, k!.y, k!.width]);
  await p.locator('.gapcard').waitFor();
  await dugme(p, 'AI ile incele').click();
  await panel(p).getByRole('heading', { name: 'KTR | Akım ölçüm devresi doğrulaması' }).waitFor();
  assert.deepEqual([await yan.boundingBox(), await liste.boundingBox()].map((k) => [k!.x, k!.y, k!.width]), once, 'panel özetin yerinde ve genişliğindedir');
  assert.equal(await p.locator('.gapcard, .gitlabcard').count(), 0);
  assert.match((await panel(p).locator('.reviewfoot p').textContent())!, /^23 Aralık · 2 sa 30 dk\s*1 \/ 3 kayıt$/);
  assert.equal(await satir(p, KENDI).getAttribute('aria-current'), 'true');
  await cek(p, 'ai-incele');

  // Aynı çalışmanın öbür günü işaretli gelir, çıkarılabilir. Bağlanınca da günü, süresi ve kutusu kendisinde kalır.
  const dunku = panel(p).getByRole('group', { name: 'Aynı işe benzeyenler' }).getByRole('checkbox', { name: new RegExp(`${KENDI}.*22 Ara`) });
  assert.equal(await dunku.isChecked(), true);
  await dugme(panel(p), '2 kaydı bağla').waitFor();
  await dunku.uncheck();
  await dugme(panel(p), 'Bağla').waitFor();
  await dunku.check();
  await dugme(panel(p), '2 kaydı bağla').click();
  await panel(p).getByText('Kayıt bağlı').waitFor();
  assert.deepEqual([(await defter(p))[0], await defter(p, DUN)], [[KENDI, 150, 12, false], [[KENDI, 120, 12, false]]]);
  await p.keyboard.press('Control+z');
  await olana(async () => (await defter(p, DUN))[0]![2] === null, 'tek geri alma ikisini de çözer');
  assert.equal((await defter(p))[0]![2], null);
  await p.keyboard.press('Control+y');
  await olana(async () => (await defter(p, DUN))[0]![2] === 12, 'yinelendi');

  // Bağlı kayıt sorulmaz; değiştirmek ve kaldırmak kullanıcının işidir.
  await dugme(panel(p), 'Sonraki kayıt').click();
  await panel(p).getByRole('heading', { name: PARMAK }).waitFor();
  await bekle(800);
  assert.equal(sorular().length, 1, 'yalnız ilk kaydın öbür kayıtlarla ortaklığı sorulmuştu');
  await dugme(panel(p), 'Bağı kaldır').click();
  await dugme(panel(p), 'Öneri iste').waitFor();
  await bekle(700);
  assert.equal((await defter(p))[1]![2], null);

  // Uyan işi olmayan kayıtta taslak çıkar. İşi belli olan öbür satırlar istekte gitmez.
  await dugme(panel(p), 'Sonraki kayıt').click();
  await panel(p).getByRole('group', { name: 'Yeni issue önerisi' }).waitFor();
  assert.equal(sorular().length, 2);
  assert.doesNotMatch(sorular()[1]!.govde!.messages.at(-1)!.content, /doğruladım/);
  await panel(p).getByRole('combobox', { name: 'GitLab işi ara' }).waitFor();
  await dugme(panel(p), 'Önceki kayıt').click();
  await dugme(panel(p), 'Sonraki kayıt').click();
  await panel(p).getByRole('group', { name: 'Yeni issue önerisi' }).waitFor();
  assert.equal(sorular().length, 2, 'dönülen kayıt yeniden sorulmaz');

  // Satıra basmak seçer. Kapanınca özet ve odak geri gelir.
  await satir(p, KENDI, DUN).locator('.namebtn').click();
  await panel(p).getByText(/^22 Aralık · 2 sa/).waitFor();
  assert.equal(await p.locator('.workform').count(), 0);
  await dugme(panel(p), 'İncelemeyi kapat').click();
  await p.locator('.gapcard').waitFor();
  assert.ok(await odakta(dugme(p, 'AI ile incele')));
  await p.keyboard.press('Enter');
  await panel(p).waitFor();
  await p.keyboard.press('Escape');
  await p.locator('.gapcard').waitFor();
  assert.deepEqual([sorular().length, okumalar().length], [2, 0]);
});

await dene('ortak kayıtlar: inceleme benzeyenleri işaretli getirir, taslak hepsi için açılır, dönünce açılan issue tek tuşla hepsine bağlanır', async (u) => {
  const { p, ktr } = u, SEMA = 'KTR yedek pil kartının şemasını çizdim', SIPARIS = 'KTR yedek pil kartını sipariş ettim', TOPLANTI = 'Haftalık koordinasyon';
  git.sablonlar = { 'Donanım': '## Devre' };
  model.cevap = (soru) => {
    const { kayitlar = [] } = JSON.parse(soru) as { kayitlar?: { kayit: number; is: string }[] };
    return yanit({ ...TASLAK, ayni: kayitlar.filter((k) => /pil/.test(k.is)).map((k) => k.kayit) });
  };
  await yaz(p, DUN, SEMA, 120, { projectId: ktr });
  await yaz(p, DUN, TOPLANTI, 30);
  await yaz(p, BUGUN, YENI, 150, { projectId: ktr });
  const girilen = await yaz(p, BUGUN, SIPARIS, 15, { projectId: ktr });
  await komut(p, { type: 'work.mark', id: girilen, done: true });
  await gunluk(p);
  await dugme(p, 'AI ile incele').click();
  const taslak = panel(p).getByRole('group', { name: 'Yeni issue önerisi' }), ortak = panel(p).getByRole('group', { name: 'Aynı işe benzeyenler' });
  await taslak.waitFor();
  assert.deepEqual([await ortak.getByRole('checkbox').count(), await ortak.getByRole('checkbox', { name: new RegExp(SEMA) }).isChecked()], [1, true], 'girilmiş kayıt ve toplantı listeye girmez');
  assert.equal(sorular().length, 1);
  await cek(p, 'ai-ortak');
  await dugme(taslak, 'GitLab’da aç').click();
  await taslak.getByText('Form tarayıcıda açıldı.').waitFor();
  assert.deepEqual((await defter(p)).concat(await defter(p, DUN)).map((x) => x[2]), [null, null, null, null], 'form açmak bağlamaz');

  // Kullanıcı formu gönderip döner. Yalnız son açılan işler sorulur.
  git.istekler.length = 0;
  git.isler.push(ekipIsi(git, ornekIs(61, TASLAK.baslik, BUGUN, null, [deniz], null, { created_at: `${BUGUN}T15:01:00Z`, updated_at: `${BUGUN}T15:01:00Z` })));
  await cikipDon(u);
  await panel(p).getByText('· Yeni açıldı').waitFor();
  await panel(p).getByRole('heading', { name: TASLAK.baslik }).waitFor();
  assert.deepEqual([okumalar().length, (await defter(p))[0]![2]], [1, null], 'bağı kullanıcı kurar');
  await cek(p, 'ai-ortak-donus');
  await dugme(panel(p), '2 kaydı bağla').click();
  await panel(p).getByText('Kayıt bağlı').waitFor();
  assert.deepEqual([(await defter(p)).map((x) => [x[0], x[2]]), (await defter(p, DUN)).map((x) => [x[0], x[2]])], [[[YENI, 61], [SIPARIS, null]], [[SEMA, 61], [TOPLANTI, null]]]);
  await p.keyboard.press('Control+z');
  await olana(async () => (await defter(p))[0]![2] === null && (await defter(p, DUN))[0]![2] === null, 'tek geri alma hepsini çözer');
});

await dene('GitLab sekmesi hiç açılmadan: ekibin işi yazarken de bulunur, okumak için istek gitmez, Planım’a öneri gelmez', async ({ p }) => {
  await yaz(p, BUGUN, EKIP, 60);
  await yaz(p, BUGUN, 'Pompa sürücüsünün hız sınırı ayarını yaptım', 30);
  const { suggestions } = await kayitlar(p);
  await ekle(p);
  await ad(p).fill(KENDI);
  await dugme(serit(p), /^Bağla, #12 /).waitFor();
  await ad(p).pressSequentially(', sonra', { delay: 30 });
  await ad(p).fill(EKIP);
  await dugme(serit(p), `Bağla, #31 ${PARMAK}`).waitFor();
  await p.keyboard.press('Escape');
  await dugme(p, 'AI ile incele').click();
  await panel(p).getByRole('heading', { name: PARMAK }).waitFor();
  await dugme(panel(p), 'Sonraki kayıt').click();
  await panel(p).getByRole('heading', { name: 'Pompa sürücüsü | Hız sınırı ayarı' }).waitFor();
  assert.deepEqual(okumalar().map((x) => x.yol), [], 'bağlanınca okunan açık liste yeter: üye, yorum, fotoğraf ve etiket taranmaz');
  // Ekip okuması yapılmış sayılmaz, kişisel öneriler de değişmez.
  assert.deepEqual((await kayitlar(p)).suggestions, suggestions);
}, { ekipli: false });

// Uzun başlığı yazılana ancak kısmen uyan, kapanmış bir iş.
const KAPANMIS = 'KTR | Konnektör Seçiminin Yapılması ve Numune Siparişlerinin Verilmesi';
await dene('yakında kapanmış iş yazarken de önerilir: modele durumuyla gider, seçerse yeni iş taslağı yerine o görünür, bağlamak kullanıcıya kalır', async ({ p }) => {
  model.cevap = (metin) => { const is = (JSON.parse(metin) as { isler: { no: number; baslik: string; durum?: string }[] }).isler.find((x) => x.no === 61); return is?.durum === 'Kapalı' ? yanit({ eslesme: 'guclu', is: 61 }) : yanit(TASLAK); };
  await ekle(p);
  await ad(p).fill('Konnektör seçimi için katalog taradım');
  await dugme(serit(p), `Bağla, #61 ${KAPANMIS}`).waitFor();
  assert.equal(await serit(p).getByRole('status').textContent(), `Öneri: #61 ${KAPANMIS}, Kapalı`);
  assert.deepEqual([sorular().length, okumalar().length], [1, 0], 'okumak için ayrıca istek gitmez');
  await p.keyboard.press('Enter');
  await satir(p, 'Konnektör seçimi').waitFor();
  assert.deepEqual((await defter(p)).map((x) => x[2]), [null], 'onaylanmadan bağlanmaz');
}, { ekipli: false, isler: [...oneriIsleri(), ornekIs(61, KAPANMIS, '2026-11-20', null, [deniz], null, { state: 'closed', updated_at: `${DUN}T09:00:00Z` })] });

await dene('eski ve kapalı işler ancak istenince GitLab’da aranır, durumlarıyla görünür ve kendiliğinden bağlanmaz', async ({ p }) => {
  // Son değişen 50 işin dışında kalan, kapanmış eski bir iş.
  const ESKI = 'KTR | Titreşim ölçüm düzeneği', IS = 'KTR titreşim ölçüm düzeneğini kurdum';
  git.isler.push(ekipIsi(git, ornekIs(7, ESKI, '2025-02-03', null, [deniz], null, { state: 'closed', updated_at: '2025-03-01T08:00:00Z' })));
  model.cevap = () => yanit(TASLAK);
  await yaz(p, BUGUN, IS, 60);
  await gunluk(p);
  await dugme(p, 'AI ile incele').click();
  // Yeni iş taslağı açıkken: önce eskiler aranır, bulunan taslağın üstünde durur, elle yazılan başlık gitmez.
  const taslak = panel(p).getByRole('group', { name: /^Yeni issue/ });
  await baslikta(taslak).fill('KTR | Kendi başlığım');
  assert.equal(okumalar().length, 0, 'kendiliğinden aranmaz');
  await dugme(panel(p), 'Eski işlerde de ara').click();
  await dugme(taslak, `Bağla, #7 ${ESKI}`).waitFor();
  await taslak.locator('.foundrow').getByText('Kapalı').waitFor();
  assert.equal(await baslikta(taslak).inputValue(), 'KTR | Kendi başlığım');
  const arama = okumalar().map((x) => new URL(x.yol, git.url).searchParams);
  assert.ok(arama.every((x) => x.has('search')) && arama.length <= 2, 'en çok iki istek, yalnız arama');
  assert.equal((await defter(p))[0]![2], null, 'bağı kullanıcı kurar');
  await cek(p, 'ai-eski-is');
  await dugme(taslak, `Bağla, #7 ${ESKI}`).click();
  await panel(p).getByText('Kayıt bağlı').waitFor();
  assert.equal((await defter(p))[0]![2], 7);
  await dugme(panel(p), 'İncelemeyi kapat').click();

  // Taslak kapalıyken aranan yer panelin kendisidir. Bulunamadıysa öyle yazar.
  await cagir(p, 'settings', { ai: { drafts: false } });
  await yaz(p, BUGUN, 'Soğutucu gövdesini boyadım', 30);
  await satir(p, 'Soğutucu gövdesini').locator('.namebtn').click();
  await p.keyboard.press('Escape');
  await dugme(p, 'AI ile incele').click();
  await satir(p, 'Soğutucu gövdesini').locator('.namebtn').click();
  await panel(p).getByText('Projenin işlerinde güçlü bir eşleşme yok.').waitFor();
  await dugme(panel(p), 'Eski işlerde de ara').click();
  await panel(p).getByText('GitLab’da eski ve kapalı işlerde de bulunamadı.').waitFor();
  assert.equal(await dugme(panel(p), 'Eski işlerde de ara').count(), 0);
  await dugme(panel(p), 'İncelemeyi kapat').click();

  // Elle aramada da bilinmeyen iş düğmeyle aranır, bulunamayan ve ulaşılamayan ayrı söylenir.
  git.isler.push(ekipIsi(git, ornekIs(8, 'Soğutucu | Fan eğrisi çıkarma', '2025-01-10', null, [osman], null, { state: 'closed', updated_at: '2025-01-20T08:00:00Z' })));
  git.istekler.length = 0;
  await ekle(p);
  await dugme(form(p), 'GitLab işi').click();
  await p.keyboard.type('fan eğrisi');
  await form(p).getByText('Bilinen işler arasında bulunamadı.', { exact: false }).waitFor();
  assert.equal(okumalar().length, 0);
  // Klavyeyle: listenin altındaki düğmeye gidince liste kapanmaz.
  await p.keyboard.press('Tab');
  await p.keyboard.press('Tab');
  assert.ok(await odakta(dugme(form(p), 'GitLab’da ara')));
  await p.keyboard.press('Enter');
  await bulunan(p).filter({ hasText: '#8' }).getByText('Kapalı').waitFor();
  assert.equal(await dugme(form(p), 'GitLab’da ara').count(), 0, 'aynı metin yeniden aranmaz');
  await cek(p, 'ai-elle-arama');
  await p.keyboard.press('Control+a');
  await p.keyboard.type('hiç olmayan çalışma');
  await dugme(form(p), 'GitLab’da ara').click();
  await form(p).getByText('GitLab’da da bulunamadı.', { exact: false }).waitFor();
  git.araya = (_, yanitla) => !!yanitla.writeHead(502).end();
  await p.keyboard.press('Control+a');
  await p.keyboard.type('başka bir çalışma');
  await dugme(form(p), 'GitLab’da ara').click();
  await form(p).locator('.findnote').getByText(/GitLab/).waitFor();
  assert.doesNotMatch(await form(p).locator('.findnote').innerText(), /bulunamadı/, 'ulaşılamamak “bulunamadı” değildir');
});

await dene('üç saniyede yanıt vermeyen model incelemede beklenmez; geç yanıt metin aynıysa yerine geçer, değiştiyse atılır', async ({ p }) => {
  const susan = sustur();
  await yaz(p, BUGUN, YAKIN, 30);
  await gunluk(p);
  const basla = Date.now();
  await dugme(p, 'AI ile incele').click();
  await panel(p).getByText('Öneri aranıyor…').waitFor();
  await panel(p).getByText('Yakın bir iş var ama aynı iş olduğu kesin değil. Model henüz yanıt vermedi.').waitFor();
  const sure = Date.now() - basla;
  assert.ok(sure > 2500 && sure < 4000, `yerel sonuç üç saniyede görünür: ${sure} ms`);
  await panel(p).getByRole('option', { name: /#18/ }).waitFor();
  // Beklerken aramaya yazılan, yanıt gelince kaybolmaz.
  const ara = panel(p).getByRole('combobox', { name: 'GitLab işi ara' });
  await ara.fill('hız');
  susan.birak(yanit({ eslesme: 'guclu', is: 18 }));
  await panel(p).getByRole('heading', { name: 'KTR | Kablo demeti çizimi' }).waitFor();
  assert.deepEqual([await ara.inputValue(), await odakta(ara), (await defter(p))[0]![2]], ['hız', true, null], 'imleç ve yazılan yerinde, bağ kurulmadı');
  await dugme(panel(p), 'İncelemeyi kapat').click();

  // Yazarken: süre dolunca eldeki yakın iş görünür. Metin değişirse eskisinin geç yanıtı hiçbir yere yazılmaz.
  await ekle(p);
  await ad(p).fill(`${YAKIN} tekrar`);
  await dugme(serit(p), 'İncele, 1 yakın iş').waitFor();
  await ad(p).fill('Bambaşka bir çalışma yaptım');
  susan.birak(yanit({ eslesme: 'guclu', is: 18 }));
  await bekle(300);
  assert.equal(await oneri(p), '');
  assert.deepEqual((await defter(p)).map((x) => x[2]), [null]);
});

await dene('dar pencerede ve açık temada öneri taşmaz, okunur, klavyeyle kapanır', async ({ app, p }) => {
  await ekle(p);
  for (const tema of ['dark', 'light', 'ayar']) {
    // Sonuncusu gerçek geçiştir: açık tema, yazı tipiyle birlikte ayardan gelir.
    await p.evaluate((t) => { document.documentElement.style.colorScheme = t; }, tema === 'ayar' ? '' : tema);
    if (tema === 'ayar') await cagir(p, 'settings', { theme: 'light', fontId: 'dm-sans' });
    for (const en of [1240, 900, 700, 400]) {
      await boyut(app, en, 860);
      await ad(p).fill('');
      await otur(p);
      const boy = (await form(p).boundingBox())!.height;
      await ad(p).fill(EKIP);
      const bagla = dugme(serit(p), /^Bağla/);
      await bagla.waitFor();
      const kutu = (await form(p).boundingBox())!, yer = (await bagla.boundingBox())!;
      assert.equal(kutu.height, boy, `${tema} ${en}: form büyümez`);
      assert.ok(yer.x >= kutu.x && yer.x + yer.width <= kutu.x + kutu.width + 0.5 && yer.y + yer.height <= kutu.y + kutu.height + 0.5, `${tema} ${en}: düğme formun içinde`);
      assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${tema} ${en}: yana kaymaz`);
      if (en === 1240) for (const parca of [serit(p).locator('.advicename'), bagla, form(p).locator('.bandlinks .link').first()]) assert.ok((await karsitlik(parca)) >= 4.5, `${tema}: ${await parca.innerText()} ${await karsitlik(parca)}`);
    }
  }
  await boyut(app, 700, 860);
  await cek(p, 'ai-dar');
  await dugme(serit(p), 'Öneriyi kapat').focus();
  await p.keyboard.press('Enter');
  assert.deepEqual([await oneri(p), await odakta(ad(p))], ['', true]);

  // Dar pencerede inceleme listenin altındadır, açılınca oraya gidilir, kapanınca düğmesine dönülür.
  await p.keyboard.press('Enter');
  await satir(p, EKIP).waitFor();
  await p.keyboard.press('Escape');
  await dugme(p, 'AI ile incele').click();
  await panel(p).getByRole('heading', { name: PARMAK }).waitFor();
  const gorunur = (l: Locator) => l.evaluate((e) => { const k = e.getBoundingClientRect(); return k.top >= 0 && k.bottom <= innerHeight; });
  assert.ok(await gorunur(panel(p).getByRole('tab', { name: 'GitLab işi' })));
  await p.keyboard.press('ArrowRight');
  assert.equal(await panel(p).getByRole('tab', { name: 'Metin' }).getAttribute('aria-selected'), 'true');
  await p.keyboard.press('Escape');
  await panel(p).waitFor({ state: 'detached' });
  assert.ok(await odakta(dugme(p, 'AI ile incele')) && await gorunur(dugme(p, 'AI ile incele')));
  assert.equal(okumalar().length, 0);
});

await git.kapat();
await model.kapat();
