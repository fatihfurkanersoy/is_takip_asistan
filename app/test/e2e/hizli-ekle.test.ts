// Hızlı ekle: yazarken kendiliğinden dolan alanlar, tek tarih ve tarihin tek tuşla kaldırılması. Ardından görev bitirilirken gelen iş önerisi.
// Aynı form ana pencerede de her yerden açılan küçük pencerede de denenir.
import assert from 'node:assert/strict';
import type { Page } from 'playwright-core';
import type { Task } from '../../src/core/model.ts';
import { ahmet, deniz, ornekIs, type OrnekIs } from '../ekip-ornek.ts';
import { EKIP, KENDI, oneriIsleri, YAKIN } from '../oneri-ornek.ts';
import { bekle, BUGUN, cagir, cek, dene, git, model, okumalar, olana, sorular, sustur, yanit } from './oneri-yardim.ts';
import { dugme, grup, kayitlar, komut, kucukPencere, satir, type Uygulama } from './yardim.ts';

const GOREV = 'Akım ölçüm devresini doğrula', EKIPTE = 'Pompa sürücüsünün basınç sensörü kalibrasyonunu yap';
const form = (p: Page) => p.getByRole('form', { name: 'Hızlı ekle' });
const baslik = (p: Page) => form(p).getByRole('textbox', { name: 'Başlık' }), sonGun = (p: Page) => form(p).getByLabel('Son gün'), proje = (p: Page) => form(p).getByRole('combobox', { name: /^Proje(?! başlığı)/ }), is = (p: Page) => form(p).getByLabel('GitLab işi');
const serit = (p: Page) => form(p).locator('.fillband'), kaldir = (p: Page) => dugme(form(p), 'Tarihi kaldır');
const secili = (p: Page) => proje(p).locator('option:checked').innerText();
/** Formda görünenler: iş, proje, son gün. */
const alanlar = async (p: Page) => [await is(p).inputValue(), await secili(p), await sonGun(p).inputValue()];
/** Kendiliğinden dolan alanların adları. */
const dolan = (p: Page) => form(p).locator('span:has(> .self)').evaluateAll((x) => x.map((e) => e.firstChild!.textContent!.trim()));
const ac = async (p: Page) => { await dugme(p, 'Hızlı ekle').click(); await baslik(p).waitFor(); };
const dolunca = (p: Page, iid: number) => olana(async () => (await is(p).inputValue()).startsWith(`#${iid} `), `#${iid} seçildi`);
const gorevler = async (p: Page) => Object.values((await kayitlar(p)).tasks);
/** Kayıttaki işi, tarihi, günü ve haftası. Asistan’ın koyduğu tarih son gün değildir, “~” ile yazar. */
const yeri = (t: Task | undefined) => t && [t.link?.iid ?? null, t.due ?? (t.autoDue && `~${t.autoDue}`), t.day, t.week];
const gorev = async (p: Page, title: string) => (await gorevler(p)).find((t) => t.title === title);
async function kaydet(p: Page) {
  await p.keyboard.press('Enter');
  await form(p).waitFor({ state: 'detached' });
}
/** Verilen teslimlerle, adları birbirine benzemeyen işler. Güncellenme sırası da numara sırasıdır. */
const teslimli = (...son: (string | null)[]): OrnekIs[] => ['Gerilim bölücü ölçümü', 'Motor yatağı titreşimi', 'Besleme kablosu seçimi', 'Arayüz renk düzeni', 'Depolama hızı denemesi'].slice(0, son.length)
  .map((ad, i) => ornekIs(201 + i, `KTR | ${ad}`, '2025-12-01', son[i]!, [deniz]));

await dene('tek tarih: işin teslimi bu haftaysa bugün, değilse bu cumartesi; GitLab’daki tarih değişmez', async ({ p }) => {
  await dugme(p, 'Planım').click();
  const ornekler = [
    ['Gerilim bölücüsünü ölç', 201, '2025-12-15'], ['Motor yatağının titreşimini incele', 202, '2025-12-15'], ['Besleme kablosunu seç', 203, '2025-12-20'], ['Arayüzün renk düzenini değiştir', 204, '2025-12-20'],
    ['Depolama hızını dene', 205, '2025-12-20'], ['Diş macunu al', null, '2025-12-20'],
  ] as const;
  for (const [ad, iid, gun] of ornekler) {
    await ac(p);
    assert.equal(await form(p).getByText(/Plan(?!ım)|hafta/).count(), 0, 'plan ya da hafta seçtirilmez');
    await p.keyboard.type(ad);
    if (iid) await dolunca(p, iid);
    else await bekle(450);
    assert.deepEqual([await secili(p), await sonGun(p).inputValue()], [iid ? 'KTR' : 'Projesiz', gun], ad);
    await kaydet(p);
    assert.deepEqual(yeri(await gorev(p, ad)), [iid, `~${gun}`, gun === '2025-12-15' ? gun : null, '2025-12-15'], ad);
  }
  // Tarihi bugün olan Bugün’de, öbürleri haftanın işlerinde; hiçbiri gecikmiş değil.
  assert.deepEqual([await grup(p, 'day').locator('.line').count(), await grup(p, 'pool').locator('.line').count(), await grup(p, 'late').count()], [2, 4, 0]);
  await cek(p, 'hizli-tek-tarih');
  assert.deepEqual(git.isler.map((i) => i.due_date), ['2025-12-16', '2025-12-18', '2025-12-22', '2025-12-30', null]);
}, { saat: '2025-12-15T09:00:05', ekipli: false, isler: teslimli('2025-12-16', '2025-12-18', '2025-12-22', '2025-12-30', null) });

await dene('pazar günü geçmiş cumartesi yerine bugün gelir, teslimi geçmiş iş de bugündür', async ({ p }) => {
  for (const [ad, iid] of [['Diş macunu al', null], ['Gerilim bölücüsünü ölç', 201], ['Motor yatağının titreşimini incele', 202]] as const) {
    await ac(p);
    await p.keyboard.type(ad);
    if (iid) await dolunca(p, iid);
    assert.equal(await sonGun(p).inputValue(), '2025-12-21', ad);
    await kaydet(p);
    assert.deepEqual(yeri(await gorev(p, ad)), [iid, '~2025-12-21', '2025-12-21', '2025-12-15'], ad);
  }
}, { saat: '2025-12-21T10:00:05', ekipli: false, isler: teslimli('2025-12-10', '2025-12-24') });

await dene('yıl dönerken hafta bölünmez: 31 Aralık’ta cumartesi 3 Ocak’tır', async ({ p }) => {
  for (const [ad, iid, gun] of [['Gerilim bölücüsünü ölç', 201, '2025-12-31'], ['Motor yatağının titreşimini incele', 202, '2026-01-03']] as const) {
    await ac(p);
    await p.keyboard.type(ad);
    await dolunca(p, iid);
    assert.equal(await sonGun(p).inputValue(), gun, ad);
    await kaydet(p);
    assert.deepEqual(yeri(await gorev(p, ad)), [iid, `~${gun}`, gun === '2025-12-31' ? gun : null, '2025-12-29'], ad);
  }
}, { saat: '2025-12-31T09:00:05', ekipli: false, isler: teslimli('2026-01-02', '2026-01-05') });

await dene('× tarihi kaldırır: başlık, bulunan iş, yeniden arama ve GitLab okuması geri koymaz; açınca da boştur', async (u) => {
  const { p } = u;
  await dugme(p, 'Planım').click();
  await ac(p);
  assert.deepEqual([await sonGun(p).inputValue(), await dolan(p)], ['2026-12-26', ['Son gün']]);
  // Fareyle ya da klavyeyle, takvim açılmadan. Odak alanda kalır.
  await kaldir(p).focus();
  await p.keyboard.press('Enter');
  assert.deepEqual([await sonGun(p).inputValue(), await kaldir(p).count(), await dolan(p)], ['', 0, []]);
  assert.ok(await sonGun(p).evaluate((e) => e === document.activeElement));
  await baslik(p).pressSequentially(GOREV);
  await dolunca(p, 12);
  assert.deepEqual(await alanlar(p), ['#12 Akım ölçüm devresi doğrulaması', 'KTR', '']);
  await baslik(p).fill(EKIPTE);
  await dolunca(p, 31);
  await cagir(p, 'readGitLab');
  await dugme(form(p), /^Seçilen işi kaldır/).click();
  await dugme(form(p), 'AI ile doldur').click();
  await dolunca(p, 31);
  assert.equal(await sonGun(p).inputValue(), '');
  await kaydet(p);
  assert.deepEqual(yeri(await gorev(p, EKIPTE)), [31, null, null, '2026-12-21']);
  // Haftanın işlerinde durur, gecikmiş sayılmaz. Düzenlerken de son gün kendiliğinden gelmez.
  await grup(p, 'pool').locator('.line', { hasText: EKIPTE }).waitFor();
  await satir(p, EKIPTE).click({ button: 'right' });
  await p.getByRole('menuitem', { name: 'Düzenle', exact: true }).click();
  const duzen = p.getByRole('form', { name: 'Görevi düzenle' });
  await duzen.waitFor();
  assert.equal(await duzen.getByLabel('Son gün').count(), 0);
  await duzen.getByLabel('Başlık').fill(`${EKIPTE} bugün`);
  await dugme(duzen, 'Kaydet').click();
  await duzen.waitFor({ state: 'detached' });
  await cagir(p, 'readGitLab');
  assert.deepEqual(yeri((await gorevler(p))[0]), [31, null, null, '2026-12-21']);
});

await dene('elle seçilen ve cümlede yazan tarih önce gelir, bulunan iş ikisini de değiştirmez', async ({ p }) => {
  await dugme(p, 'Planım').click();
  await ac(p);
  await sonGun(p).fill('2027-01-13');
  await baslik(p).pressSequentially(GOREV);
  await dolunca(p, 12);
  assert.equal(await sonGun(p).inputValue(), '2027-01-13');
  await kaydet(p);
  assert.deepEqual(yeri(await gorev(p, GOREV)), [12, '2027-01-13', null, '2026-12-21'], 'uzak son gün cumartesiye çekilmez, iş bu haftanın listesindedir');
  await ac(p);
  await p.keyboard.type(`${EKIPTE} cumaya kadar`);
  await dolunca(p, 31);
  assert.deepEqual([await sonGun(p).inputValue(), await dolan(p)], ['2026-12-25', ['GitLab işi']], 'cümleden gelen tarih “otomatik” değildir');
  await kaydet(p);
  assert.deepEqual(yeri(await gorev(p, EKIPTE)), [31, '2026-12-25', null, '2026-12-21']);
  await ac(p);
  await p.keyboard.type('Yarın kablo al');
  assert.equal(await sonGun(p).inputValue(), '2026-12-24');
  await kaydet(p);
  assert.deepEqual(yeri((await gorevler(p)).find((t) => /kablo al/i.test(t.title))), [null, '2026-12-24', '2026-12-24', '2026-12-21']);
});

await dene('yazdıkça dolar, metin değişince eskisi taşınmaz; kaldırılan iş kendiliğinden dönmez, istenince gelir', async ({ p }) => {
  await ac(p);
  await p.keyboard.type(GOREV);
  await dolunca(p, 12);
  assert.deepEqual([await alanlar(p), await dolan(p)], [['#12 Akım ölçüm devresi doğrulaması', 'KTR', '2026-12-26'], ['Proje', 'Son gün', 'GitLab işi']]);
  await serit(p).getByText('İş ve proje kendiliğinden seçildi.').waitFor();
  assert.ok(await baslik(p).evaluate((e) => e === document.activeElement), 'imleç yazıda kalır');
  const boy = (await form(p).boundingBox())!.height;
  // Tek harf bile değişince önceki sonuç geçersizdir.
  await baslik(p).fill('Diş macunu al');
  assert.deepEqual([await alanlar(p), await dolan(p)], [['', 'Projesiz', '2026-12-26'], ['Son gün']]);
  assert.equal((await form(p).boundingBox())!.height, boy, 'alanlar dolup boşalınca form oynamaz');
  await baslik(p).fill(GOREV);
  await dolunca(p, 12);
  await dugme(form(p), 'Seçilen işi kaldır, #12').click();
  assert.deepEqual(await alanlar(p), ['', 'Projesiz', '2026-12-26']);
  await baslik(p).pressSequentially(' iki kez');
  await bekle(700);
  assert.deepEqual(await alanlar(p), ['', 'Projesiz', '2026-12-26'], 'bilerek boşaltılan alan dolmaz');
  await dugme(form(p), 'AI ile doldur').click();
  await dolunca(p, 12);
  await kaydet(p);
  assert.deepEqual((await gorevler(p)).map((t) => [t.title, t.link?.iid]), [[`${GOREV} iki kez`, 12]]);
  assert.deepEqual(okumalar(), [], 'yazarken GitLab’a istek gitmez');
});

await dene('elle seçilen proje değişmez, başka projenin işi seçilmez; “Projesiz” de bir seçimdir', async ({ p }) => {
  const ev = await komut(p, { type: 'project.add', name: 'Ev', color: '#5fa8ff', icon: 'home' });
  await ac(p);
  await proje(p).selectOption(ev);
  await baslik(p).pressSequentially(GOREV);
  await bekle(800);
  assert.deepEqual(await alanlar(p), ['', 'Ev', '2026-12-26']);
  await is(p).fill('#12');
  assert.deepEqual(await alanlar(p), ['#12', 'Ev', '2026-12-26'], 'işi kullanıcı yazsa da projesi kendi seçtiğidir');
  await kaydet(p);
  const [t] = await gorevler(p);
  assert.deepEqual([t!.projectId, t!.link?.iid], [ev, 12]);
  await ac(p);
  await proje(p).selectOption(ev);
  await proje(p).selectOption('');
  await baslik(p).pressSequentially(GOREV);
  await dolunca(p, 12);
  assert.equal(await secili(p), 'Projesiz');
});

await dene('yakın iki iş ve kapalı iş kendiliğinden seçilmez; seçilen yakın işin teslimiyle tarih gelir', async ({ p }) => {
  model.cevap = () => yanit({ eslesme: 'belirsiz' });
  await ac(p);
  await p.keyboard.type('Pompa sürücüsü sensör kalibrasyonunu yap');
  await dugme(serit(p), 'İncele, 2 yakın iş').click();
  const bulunan = form(p).getByRole('group', { name: 'Bulunan işler' });
  assert.deepEqual([await is(p).inputValue(), await dugme(bulunan, /^Bağla/).count()], ['', 2]);
  await cek(p, 'hizli-yakin');
  await dugme(bulunan, /^Bağla, #61 /).click();
  assert.deepEqual([await sonGun(p).inputValue(), await bulunan.count()], [BUGUN, 0]);
  await kaydet(p);
  assert.deepEqual((await gorevler(p)).map(yeri), [[61, `~${BUGUN}`, BUGUN, '2026-12-21']]);
  await ac(p);
  await p.keyboard.type('KTR besleme filtresinin seçimini yap');
  await bekle(900);
  assert.equal(await is(p).inputValue(), '', 'yeni görev bitmiş işe bağlanmaz');
}, { isler: [...oneriIsleri(), ornekIs(61, 'Pompa sürücüsü | Akış sensörü kalibrasyonu', '2026-12-05', '2026-12-24', [ahmet])] });

await dene('yanıt beklenmeden kaydedilir: tarih yine kurala uyar, sonradan gelen yanıt göreve dokunmaz', async ({ p }) => {
  const susan = sustur();
  await ac(p);
  await p.keyboard.type(YAKIN);
  await olana(() => susan.sayi() === 1, 'modele soruldu');
  await kaydet(p);
  const once = await gorevler(p);
  assert.deepEqual(once.map(yeri), [[null, '~2026-12-26', null, '2026-12-21']]);
  susan.birak(yanit({ eslesme: 'guclu', is: 18 }));
  await bekle(300);
  assert.deepEqual(await gorevler(p), once);
  // Numarası yazılan işin teslimi de istek göndermeden, kaydederken okunur.
  await ac(p);
  await baslik(p).fill('#53 ölçümü tekrarla');
  await kaydet(p);
  assert.deepEqual(yeri(await gorev(p, 'Ölçümü tekrarla')), [53, `~${BUGUN}`, BUGUN, '2026-12-21'], 'teslimi geçmiş iş bugüne');
  await ac(p);
  await baslik(p).fill('#31 ölçümünü yaz');
  await kaydet(p);
  assert.deepEqual(yeri(await gorev(p, 'Ölçümünü yaz')), [31, '~2026-12-26', null, '2026-12-21']);
  assert.deepEqual(okumalar(), []);
});

await dene('geç gelen yanıt alanı doldurmaz, öneri olarak kalır', async ({ p }) => {
  const susan = sustur(), guclu = yanit({ eslesme: 'guclu', is: 18 });
  for (const ms of [1300, 2400]) {
    await ac(p);
    await p.keyboard.type(`${YAKIN}${ms > 2000 ? ' sonra' : ''}`);
    await olana(() => susan.sayi() === 1, 'modele soruldu');
    await bekle(ms);
    susan.birak(guclu);
    await dugme(serit(p), /^Bağla, #18 /).waitFor();
    assert.deepEqual(await alanlar(p), ['', 'Projesiz', '2026-12-26'], `${ms} ms`);
    await p.keyboard.press('Escape');
    await form(p).waitFor({ state: 'detached' });
  }
});

await dene('model kapalıyken okunmuş işlerden dolar, bağlantı kesilince dolan alan da boşalır', async ({ p }) => {
  await ac(p);
  assert.equal(await dugme(form(p), 'AI ile doldur').count(), 0);
  await p.keyboard.type(EKIPTE);
  await dolunca(p, 31);
  assert.equal(sorular().length, 0);
  // Form açıkken hesap ayrılır: önceki hesabın işi göreve yazılmaz.
  await cagir(p, 'leaveGitLab');
  await is(p).waitFor({ state: 'detached' });
  assert.deepEqual([await secili(p), await sonGun(p).inputValue()], ['Projesiz', '2026-12-26']);
  await kaydet(p);
  assert.deepEqual((await gorevler(p)).map((t) => [t.link, t.projectId, t.due, t.autoDue]), [[null, null, null, '2026-12-26']]);
}, { ai: false });

await dene('ayar kapalıyken yazarken sorulmaz, düğme doldurur; tarih kuralı sürer ve günlüğün önerisi etkilenmez', async ({ p }) => {
  await dugme(p, 'Ayarlar').click();
  await dugme(p, 'Ayarları aç').click();
  const anahtar = p.getByRole('switch', { name: 'Hızlı eklerken otomatik doldur' });
  assert.equal(await anahtar.getAttribute('aria-checked'), 'true');
  await p.getByText('Tarihi tek tuşla kaldırabilirsin.', { exact: false }).waitFor();
  await cek(p, 'hizli-ayar');
  await anahtar.click();
  await ac(p);
  await p.keyboard.type(YAKIN);
  await bekle(700);
  assert.deepEqual([await alanlar(p), sorular().length, await serit(p).count()], [['', 'Projesiz', '2026-12-26'], 0, 0]);
  await baslik(p).fill(GOREV);
  await dugme(form(p), 'AI ile doldur').click();
  await dolunca(p, 12);
  await kaydet(p);
  await dugme(p, 'Çalışma Günlüğü').click();
  await p.locator(`[data-day="${BUGUN}"] .addwork`).click();
  await p.locator('.workadd').getByRole('textbox', { name: 'Yapılan iş' }).fill(EKIP);
  await dugme(p.locator('.workadd'), /^Bağla, #31 /).waitFor();
});

await dene('AI ile doldur: uyan yoksa nedenini söyler, taslak ve düzeltme sunmaz; model yanıt vermezse elle yazılır', async ({ p }) => {
  model.cevap = () => yanit({ baslik: 'KTR | Yedek pil ölçer kartı tasarımı', metin: 'KTR için yedek pil ölçer kartını tasarla.' });
  await ac(p);
  assert.ok(await dugme(form(p), 'AI ile doldur').isDisabled(), 'başlık yazılmadan aranmaz');
  await p.keyboard.type('KTR için yedek pil ölçer kartını tasarla');
  await bekle(700);
  assert.deepEqual([await serit(p).innerText(), (await alanlar(p))[0]], ['', '']);
  await dugme(form(p), 'AI ile doldur').click();
  const bulunan = form(p).getByRole('group', { name: 'Bulunan işler' });
  await bulunan.getByText('Projenin işlerinde güçlü bir eşleşme yok.').waitFor();
  assert.doesNotMatch(await form(p).innerText(), /issue|S1::|tasarla\./);
  for (const { govde } of sorular()) assert.doesNotMatch(JSON.stringify(govde), /"baslik"|"metin"/, 'taslak ve düzeltme istenmez bile');
  assert.equal(sorular().length, 1, 'düğme, yazarken alınan yanıtı yeniden istemez');
  await is(p).fill('#18');
  await kaydet(p);
  assert.deepEqual((await gorevler(p)).map(yeri), [[18, '~2026-12-26', null, '2026-12-21']]);
});

await dene('küçük pencere aynı davranır: kendiliğinden dolar, tarih kalkar, kaydeder ve kapanır', async (u) => {
  const p = await kucukPencere(u);
  await baslik(p).waitFor();
  await p.keyboard.type(GOREV);
  await dolunca(p, 12);
  assert.deepEqual(await alanlar(p), ['#12 Akım ölçüm devresi doğrulaması', 'KTR', '2026-12-26']);
  const sigar = () => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.documentElement.scrollHeight <= innerHeight + 1);
  await olana(sigar, 'pencere forma sığar');
  const aralik = await p.evaluate(() => [...document.querySelectorAll('.duecell, .issuecell')].map((x) => x.querySelector('.link')!.getBoundingClientRect().left - x.querySelector('.self')!.getBoundingClientRect().right));
  assert.ok(aralik.length === 2 && aralik.every((x) => x >= 4), `alanın adı düğmesine değmez: ${aralik}`);
  await p.screenshot({ path: 'test/e2e/cikti/hizli-kucuk.png' });
  await kaldir(p).click();
  await baslik(p).fill(EKIPTE);
  await dolunca(p, 31);
  assert.equal(await sonGun(p).inputValue(), '');
  await p.keyboard.press('Enter');
  await olana(async () => (await gorevler(u.p)).length === 1, 'görev kaydedildi');
  assert.deepEqual((await gorevler(u.p)).map(yeri), [[31, null, null, '2026-12-21']]);
});

/** Görevin süre formu. */
const bitirme = (p: Page) => p.locator('.logform');
const gunlukte = async (p: Page) => Object.values((await kayitlar(p)).workEntries).map((e) => [e.title, e.minutes, e.link?.iid ?? null]);
const bitirAc = async ({ p }: Uygulama, ad: string) => { await dugme(p, `Tamamla, ${ad}`).click(); await bitirme(p).waitFor(); };

await dene('görevi bitirirken bağsız göreve iş önerilir: kabul edilen günlüğe yazılır, görev bağsız kalır, tek adımda geri alınır', async (u) => {
  const { p } = u;
  for (const title of [GOREV, EKIPTE, YAKIN]) await komut(p, { type: 'task.add', title, projectId: null, day: BUGUN });
  await dugme(p, 'Planım').click();
  await bitirAc(u, GOREV);
  await dugme(bitirme(p), 'Bağla, #12 KTR | Akım ölçüm devresi doğrulaması').waitFor();
  assert.ok(await bitirme(p).getByLabel('Harcanan süre').evaluate((e) => e === document.activeElement), 'imleç sürededir');
  await cek(p, 'bitirirken-oneri');
  await dugme(bitirme(p), /^Bağla, #12 /).click();
  await bitirme(p).getByText('bağlandı').first().waitFor();
  await p.keyboard.type('2');
  await p.keyboard.press('Enter');
  await bitirme(p).waitFor({ state: 'detached' });
  assert.deepEqual([await gunlukte(p), (await gorev(p, GOREV))!.link, !!(await gorev(p, GOREV))!.doneAt], [[[GOREV, 120, 12]], null, true]);
  await p.keyboard.press('Control+z');
  await olana(async () => !(await gunlukte(p)).length, 'geri alındı');
  assert.equal((await gorev(p, GOREV))!.doneAt, null, 'görev ve kaydı birlikte döner');

  // Öneri beklenmez ve zorunlu değildir: bakmadan kaydedilen iş bağsız yazılır.
  await bitirAc(u, EKIPTE);
  await p.keyboard.type('1');
  await dugme(bitirme(p), /^Bağla, #31 /).waitFor();
  await p.keyboard.press('Enter');
  await bitirme(p).waitFor({ state: 'detached' });
  assert.deepEqual(await gunlukte(p), [[EKIPTE, 60, null]]);

  // “Sadece bitir” günlüğe dokunmaz.
  const susan = sustur();
  await bitirAc(u, YAKIN);
  await olana(() => susan.sayi() === 1, 'modele soruldu');
  await dugme(bitirme(p), 'Sadece bitir').click();
  await bitirme(p).waitFor({ state: 'detached' });
  assert.deepEqual([(await gunlukte(p)).length, !!(await gorev(p, YAKIN))!.doneAt], [1, true]);
});

await dene('görevin ya da başlığının işi varsa sorulmaz; süre yazarken seçilen iş var olan satıra da yazılır', async (u) => {
  const { p, ktr } = u, link = { url: `${git.url}/ekip/isler/-/issues/18`, project: 'ekip/isler', iid: 18, kind: 'issue', state: 'opened', due: null, spent: 0, estimate: 0 } as const;
  const sectionId = await komut(p, { type: 'section.add', projectId: ktr, title: 'Kablolama' });
  await komut(p, { type: 'section.link', id: sectionId, link });
  await komut(p, { type: 'task.add', title: GOREV, projectId: ktr, sectionId, day: BUGUN });
  const id = await komut(p, { type: 'task.add', title: EKIPTE, projectId: null, day: BUGUN });
  await komut(p, { type: 'work.log', id, day: BUGUN, minutes: 30 });
  await dugme(p, 'Planım').click();
  await bitirAc(u, GOREV);
  await bekle(500);
  assert.equal((await bitirme(p).locator('.advice').innerText()).trim(), '', 'başlığın işi bellidir');
  await p.keyboard.type('1');
  await p.keyboard.press('Enter');
  await bitirme(p).waitFor({ state: 'detached' });
  assert.deepEqual((await gunlukte(p)).find((x) => x[0] === GOREV), [GOREV, 60, 18]);
  // Süresi süresiz de olsa seçilen iş yazılır, görev açık kalır.
  await dugme(p, new RegExp(`^Süre yaz, ${EKIPTE}`)).click();
  await dugme(bitirme(p), /^Bağla, #31 /).click();
  await dugme(bitirme(p), 'Süreyi kaydet').click();
  await bitirme(p).waitFor({ state: 'detached' });
  assert.deepEqual([(await gunlukte(p)).find((x) => x[0] === EKIPTE), (await gorev(p, EKIPTE))!.doneAt], [[EKIPTE, 30, 31], null]);
});

await dene('biten iş kapalı bir işle de eşleşir, kapatılan öneri o görevde yeniden çıkmaz', async (u) => {
  const { p } = u, ad = 'KTR besleme filtresinin seçimini yaptım';
  await komut(p, { type: 'task.add', title: ad, projectId: null, day: BUGUN });
  await komut(p, { type: 'task.add', title: KENDI, projectId: null, day: BUGUN });
  await dugme(p, 'Planım').click();
  await bitirAc(u, ad);
  await dugme(bitirme(p), /^Bağla, #53 /).waitFor();
  await dugme(bitirme(p), 'Öneriyi kapat').click();
  assert.equal(await dugme(bitirme(p), /^Bağla/).count(), 0);
  await p.keyboard.press('Escape');
  await bitirAc(u, ad);
  await bekle(500);
  assert.equal(await dugme(bitirme(p), /^Bağla/).count(), 0);
  // Günlükte yazarken önerme kapalıysa burada da sorulmaz.
  await p.keyboard.press('Escape');
  await cagir(p, 'settings', { ai: { typing: false } });
  await bitirAc(u, KENDI);
  await bekle(500);
  assert.equal(await dugme(bitirme(p), /^Bağla/).count(), 0);
});

await git.kapat();
await model.kapat();
