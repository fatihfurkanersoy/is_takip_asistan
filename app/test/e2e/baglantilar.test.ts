// GitLab, yerel yapay zekâ ve Markdown kopyası. Hepsi bu bilgisayarda açılan sahte sunucularla denenir.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Page } from 'playwright-core';
import { ANAHTAR, sahteGitLab, sahteIs } from '../sahte-gitlab.ts';
import { sahteModel } from '../sahte-model.ts';
import { ac, cagir, cikti, dugme, grup, kayitlar, satir, type Uygulama } from './yardim.ts';

const git = await sahteGitLab(), model = await sahteModel(), kasa = fs.mkdtempSync(path.join(os.tmpdir(), 'asistan-kasa-'));

async function dene(ad: string, is: (u: Uygulama) => Promise<void>) {
  await test(ad, async () => {
    Object.assign(git, { istekler: [], isler: [], birlesenler: [], olaylar: [], wikiler: {}, araya: null });
    model.sifirla();
    const u = await ac({ ornek: false });
    try {
      await is(u);
      assert.deepEqual(u.hatalar, []);
      // Burada ne yapılırsa yapılsın GitLab’a yazan bir istek çıkmaz.
      assert.deepEqual(git.istekler.filter((x) => x.yontem !== 'GET'), []);
    } catch (hata) {
      // Neyin takıldığı görüntüden anlaşılsın.
      await cek(u.p, 'takilan').catch(() => {});
      throw hata;
    } finally {
      await u.kapat();
    }
  });
}
const cek = (p: Page, ad: string) => p.screenshot({ path: path.join(cikti, `${ad}.png`) });
async function projeEkle(p: Page, ad: string) {
  await dugme(p, 'Projeler').click();
  await dugme(p, 'Proje ekle').click();
  await p.getByLabel('Proje adı').fill(ad);
  await p.keyboard.press('Enter');
  await p.getByRole('heading', { name: ad }).waitFor();
}
async function baglan(p: Page) {
  await dugme(p, 'Ayarlar').click();
  await p.getByLabel('İş listesinin adresi').fill(`${git.url}/ekip/isler/-/issues`);
  await p.getByLabel('Erişim anahtarı', { exact: true }).fill(ANAHTAR);
  await p.getByLabel('Erişim anahtarı', { exact: true }).press('Enter');
  await p.getByText('Son okuma').waitFor();
}
const isAlani = (p: Page) => p.getByRole('combobox', { name: 'GitLab işi', exact: true });
const oneri = (p: Page) => p.locator('.offer');
/** Anahtar kasadadır, hiçbir dosyada açık durmaz. */
function gizli(klasor: string, dosya: string, anahtar: string) {
  const dosyalar = (fs.readdirSync(klasor, { recursive: true }) as string[]).map((ad) => path.join(klasor, ad)).filter((yol) => fs.statSync(yol).isFile());
  assert.ok(dosyalar.some((yol) => yol.endsWith(dosya)));
  for (const yol of dosyalar) {
    let icerik = Buffer.alloc(0);
    try { icerik = fs.readFileSync(yol); } catch { /* Chromium’un kilitli dosyası */ }
    assert.ok(!icerik.includes(anahtar), yol);
  }
}

await dene('tarihsiz işe ilk son gün gelince zilde bir kez yazar', async ({ p }) => {
  git.isler = [sahteIs(git, 428, 'Batarya testi', { due_date: null })];
  await baglan(p);
  git.isler = [sahteIs(git, 428, 'Batarya testi', { due_date: null, milestone: { id: 5, title: 'Sürüm 2.4', due_date: '2027-06-30' } })];
  await dugme(p, 'Şimdi oku').click();
  await dugme(p, 'Bildirimler, 1 yeni').click();
  await p.locator('.bellpanel').getByText('#428 Batarya testi için son gün 30 Haziran olarak belirlendi', { exact: true }).waitFor();
});

await dene('GitLab işi satır arasında önerilir, onaylanınca görev olur', async ({ p, klasor }) => {
  await projeEkle(p, 'Motor ECU');
  git.isler = [
    sahteIs(git, 31, 'Motor ECU — Termokapül okuma', { due_date: '2026-12-24', description: '- [ ] Sürücüyü yaz\n- [ ] Değerleri karşılaştır', milestone: { title: 'Sürüm 2.4', due_date: null } }),
    sahteIs(git, 32, 'PRJ-B — Hücre dengeleme'), sahteIs(git, 33, 'Motor ECU — Sayaç sıfırlama', { updated_at: new Date('2026-12-21T08:30:00').toISOString() }),
    sahteIs(git, 34, 'PRJ-B — Isıl test', { updated_at: '2026-12-02T09:00:00.000Z' }),
    sahteIs(git, 4, 'Motor ECU — Unutulmuş iş', { due_date: '2025-03-01', created_at: '2025-02-01T09:00:00.000Z', updated_at: '2025-02-20T09:00:00.000Z' }),
  ];
  await baglan(p);
  await cek(p, 'ayarlar-gitlab');
  await dugme(p, 'Planım').click();
  const adlar = () => oneri(p).locator('.taskcopy > :first-child').allTextContents();
  assert.deepEqual(await adlar(), ['Sayaç sıfırlama', 'Termokapül okuma', 'PRJ-B — Hücre dengeleme'], 'en son değişen önce');
  await oneri(p).first().getByText('Bugün, 08.30').waitFor();
  await dugme(p, '1 öneri daha').click();
  assert.equal(await oneri(p).count(), 4);
  await dugme(p, '1 eski öneri').click();
  assert.equal((await adlar()).at(-1), 'Unutulmuş iş', 'yıllanmış iş ancak istenince görünür');
  await cek(p, 'oneriler-eski');
  await dugme(p, '1 eski öneri').click();
  assert.equal(await oneri(p).count(), 4);
  assert.equal(await grup(p, 'pool').locator('.line:not(.offer)').count(), 0, 'onaysız hiçbir iş eklenmez');
  await cek(p, 'oneriler');
  await dugme(p, 'Haftaya ekle, Termokapül okuma').click();
  await grup(p, 'pool').locator('.line:not(.offer)', { hasText: 'Termokapül okuma' }).getByText('0/2').waitFor();
  await dugme(p, 'Öneriyi geç, Sayaç sıfırlama').click();
  await oneri(p).filter({ hasText: 'Sayaç' }).waitFor({ state: 'detached' });
  // Projesi bilinmeyen iş: seçilen proje öğrenilir.
  await oneri(p).filter({ hasText: 'Hücre dengeleme' }).getByText('Proje seç').click();
  await p.getByRole('menuitem', { name: 'Motor ECU' }).click();
  await p.getByText('bundan sonra Motor ECU projesi sayılacak').waitFor();
  await satir(p, 'Hücre dengeleme').waitFor();
  await cek(p, 'oneriler-sonra');
  assert.ok(git.istekler.length);
  gizli(klasor, 'gitlab.anahtar', ANAHTAR);
});

await dene('öneri sürüklenip güne ya da bir başlığın içine bırakılır', async ({ p }) => {
  const komut = (c: object) => p.evaluate(async (x) => (await (window as any).asistan.call('run', x)).value, c) as Promise<{ created: string }>;
  const { created: motor } = await komut({ type: 'project.add', name: 'Motor ECU', color: '#ff7b61', icon: 'chip' });
  const { created: bolum } = await komut({ type: 'section.add', projectId: motor, title: 'Soğutma' });
  for (const title of ['Pompa debisi', 'Fan eğrisi']) await komut({ type: 'task.add', title, projectId: motor, sectionId: bolum, day: '2026-12-21' });
  git.isler = [31, 32, 33, 34].map((n) => sahteIs(git, n, `Motor ECU — İş ${n}`));
  await baglan(p);
  await dugme(p, 'Planım').click();
  const is = (n: number) => oneri(p).filter({ hasText: `İş ${n}` });
  await is(31).dragTo(grup(p, 'day').locator('.inblock .line', { hasText: 'Pompa debisi' }));
  await grup(p, 'day').locator('.inblock .line', { hasText: 'İş 31' }).waitFor();
  await is(32).dragTo(p.locator('.agenda .day').nth(4));
  await grup(p, 'pool').locator('.line', { hasText: 'İş 32' }).getByText('Cum').waitFor();
  // Proje ekranında projenin kendi önerileri de durur, başlığa sürüklenir ya da düğmeyle eklenir.
  await dugme(p, 'Projeler').click();
  await p.locator('.tile .phead').click();
  const kutu = p.locator('.sectionbox', { hasText: 'Soğutma' });
  await p.locator('.offerrow', { hasText: 'İş 33' }).dragTo(kutu.locator('.subhead'));
  await kutu.locator('.task', { hasText: 'İş 33' }).waitFor();
  await dugme(p, 'Projeye ekle, İş 34').click();
  await p.locator('.sectionbox', { hasText: 'Diğer işler' }).locator('.task', { hasText: 'İş 34' }).waitFor();
  assert.equal(await p.locator('.offerrow').count(), 0);
});

await dene('görev eklerken GitLab işi yazılır, boş alanlar o işten dolar', async ({ p }) => {
  await projeEkle(p, 'Motor ECU');
  git.isler = [
    sahteIs(git, 31, 'Motor ECU — Termokapül okuma', { due_date: '2026-12-24', description: '- [ ] Sürücüyü yaz\n- [ ] Değerleri karşılaştır' }), sahteIs(git, 32, 'Motor ECU — Sürücü'),
  ];
  await baglan(p);
  await dugme(p, 'Planım').click();
  await oneri(p).nth(1).waitFor();
  await dugme(p, 'Hızlı ekle').click();
  // Alana basınca son işler, yazınca bulunanlar açılır.
  await isAlani(p).click();
  const bulunan = p.locator('.issuecell .find');
  await bulunan.nth(1).waitFor();
  assert.deepEqual((await bulunan.locator('.findname').allInnerTexts()).sort(), ['Motor ECU — Sürücü', 'Motor ECU — Termokapül okuma']);
  await isAlani(p).fill('#31');
  await isAlani(p).press('Tab');
  assert.equal(await p.getByLabel('Başlık', { exact: true }).inputValue(), 'Termokapül okuma');
  // İş bu hafta teslim edilecek, görev bugüne gelir. GitLab’daki tarih değişmez.
  assert.equal(await p.getByRole('form', { name: 'Hızlı ekle' }).getByLabel('Son gün').inputValue(), '2026-12-21');
  assert.equal(await p.getByRole('combobox', { name: 'Proje', exact: true }).evaluate((x) => (x as HTMLSelectElement).selectedOptions[0]!.text), 'Motor ECU');
  await p.getByLabel('Başlık', { exact: true }).press('Enter');
  const is = grup(p, 'day').locator('.line', { hasText: 'Termokapül okuma' });
  await is.locator('.issue', { hasText: '#31' }).waitFor();
  await is.getByText('0/2').waitFor();
  assert.equal(await oneri(p).count(), 1, 'bağlanan işin önerisi kalkar');

  // Adres cümlenin içine de yapıştırılabilir. Anlaşılmayan yazıyla kaydedilmez.
  await dugme(p, 'Hızlı ekle').click();
  await p.getByLabel('Başlık', { exact: true }).fill(`Sürücüyü gözden geçir ${git.url}/ekip/isler/-/issues/32`);
  assert.match(await isAlani(p).inputValue(), /^#32/);
  await p.keyboard.press('Enter');
  await satir(p, 'Sürücüyü gözden geçir').locator('.issue', { hasText: '#32' }).waitFor();
  assert.equal(await satir(p, 'issues/32').count(), 0, 'adres görevin adında kalmaz');
  await satir(p, 'Sürücüyü gözden geçir').click({ button: 'right' });
  await p.getByRole('menuitem', { name: 'GitLab işini değiştir…' }).click();
  await isAlani(p).fill('bilmem ne');
  await isAlani(p).press('Enter');
  await p.getByText('İşin adresini ya da numarasını yaz, örneğin #31.').waitFor();
  await isAlani(p).fill('');
  await isAlani(p).press('Enter');
  await satir(p, 'Sürücüyü gözden geçir').locator('.issue').waitFor({ state: 'detached' });
  await oneri(p).waitFor();
});

await dene('başlık da bir GitLab işine bağlanır, bağ kalkınca öneri geri gelir', async ({ p }) => {
  await projeEkle(p, 'Motor ECU');
  git.isler = [sahteIs(git, 33, 'Motor ECU — Soğutma')];
  await baglan(p);
  await dugme(p, 'Projeler').click();
  await p.locator('.tile .phead').click();
  await p.locator('.offerrow').waitFor();
  await dugme(p, 'Başlık ekle').click();
  await p.getByLabel('Başlık adı').fill('Soğutma sistemi');
  await p.keyboard.press('Enter');
  await p.getByLabel('Yeni görev').fill('Fan eğrisi');
  await p.keyboard.press('Enter');
  await p.keyboard.press('Escape');
  const kutu = p.locator('.sectionbox', { hasText: 'Soğutma sistemi' });
  await dugme(p, 'Başlık seçenekleri, Soğutma sistemi').click();
  await p.getByRole('menuitem', { name: 'GitLab işi bağla…' }).click();
  await p.getByLabel('Adıyla ara, #31 ya da adresi').fill('#33');
  await p.keyboard.press('Enter');
  await kutu.locator('.subhead .issue', { hasText: '#33' }).waitFor();
  assert.equal(await p.locator('.offerrow').count(), 0);
  await p.locator('.linkline', { hasText: '#33 · Soğutma sistemi' }).waitFor();
  await dugme(p, 'Başlık seçenekleri, Soğutma sistemi').click();
  await p.getByRole('menuitem', { name: 'GitLab bağını kaldır' }).click();
  await p.locator('.offerrow').waitFor();
  assert.equal(await kutu.locator('.issue').count(), 0);
});

await dene('öneriler tek düğmeyle gizlenir, geçilen öneri sonradan geri alınır', async ({ p }) => {
  await projeEkle(p, 'Motor ECU');
  git.isler = [31, 32, 33, 34, 35].map((n) => sahteIs(git, n, `Motor ECU — İş ${n}`));
  await baglan(p);
  await dugme(p, 'Planım').click();
  const bolum = p.locator('[data-group=offers]');
  assert.match((await bolum.locator('h3').innerText()).replace(/\s+/g, ' '), /^Öneriler 5$/);
  const ilk = (await oneri(p).locator('.taskcopy > :first-child').first().innerText()).trim();
  await dugme(p, `Öneriyi geç, ${ilk}`).click();
  await dugme(p, '1 geçilen öneri').click();
  await dugme(p, `Öneriyi geri al, ${ilk}`).click();
  await p.getByText('Öneri geri geldi').waitFor();
  assert.equal(await dugme(p, '1 geçilen öneri').count(), 0);
  assert.match((await bolum.locator('h3').innerText()).replace(/\s+/g, ' '), /^Öneriler 5$/);
  // Hepsi birden kapanır, sayısı durur, istenince geri açılır.
  await dugme(p, 'Önerileri gizle').click();
  await oneri(p).first().waitFor({ state: 'detached' });
  assert.match((await bolum.innerText()).replace(/\s+/g, ' '), /^Öneriler 5 Göster$/);
  await dugme(p, 'Ayarlar').click();
  assert.equal(await p.getByRole('switch', { name: 'Öneriler' }).getAttribute('aria-checked'), 'false');
  await dugme(p, 'Planım').click();
  await dugme(p, 'Önerileri göster').click();
  await oneri(p).nth(2).waitFor();
});

await dene('proje ekranından wiki bağlanır, sayfaları listelenir ve tarayıcıda açılır', async ({ app, p }) => {
  await app.evaluate(({ shell }) => {
    shell.openExternal = async (url) => void ((globalThis as { acilan?: string }).acilan = url);
  });
  const acilan = () => app.evaluate(() => (globalThis as { acilan?: string }).acilan);
  git.wikiler = {
    'projects/gomulu/ecu': ['home', 'Kalibrasyon', 'Donanım/Güç-katı', 'Donanım/Konnektörler', 'Test-adımları', 'Sürüm-notları', 'Yazılım/CAN-mesajları', 'Yazılım/Derleme']
      .map((slug) => ({ slug, title: slug.split('/').at(-1)!.replaceAll('-', ' '), format: 'markdown' })),
  };
  await projeEkle(p, 'Motor ECU');
  // GitLab bağlı değilken de adres saklanır ve açılır.
  await dugme(p, 'Wiki bağla').click();
  await p.getByLabel('Wiki’nin adresini yapıştır').fill('düz yazı');
  await p.keyboard.press('Enter');
  await p.getByText('Wiki’nin adresini tarayıcıdan ya da Obsidian’dan kopyala.').waitFor();
  await p.getByLabel('Wiki’nin adresini yapıştır').fill(`${git.url}/gomulu/ecu/-/wikis/home`);
  await p.keyboard.press('Enter');
  await dugme(p, 'Wiki’yi aç').click();
  assert.equal(await acilan(), `${git.url}/gomulu/ecu/-/wikis/home`);
  await baglan(p);
  await dugme(p, 'Projeler').click();
  await p.getByRole('button', { name: 'Projeyi aç' }).click();
  await dugme(p, 'Donanım / Güç katı').click();
  assert.equal(await acilan(), encodeURI(`${git.url}/gomulu/ecu/-/wikis/Donanım/Güç-katı`));
  await dugme(p, '2 sayfa daha').click();
  await dugme(p, 'Yazılım / Derleme').waitFor();
  await cek(p, 'proje-wiki');
});

await dene('GitLab’da kapanan iş kendi satırında sorulur', async ({ p }) => {
  await projeEkle(p, 'Motor ECU');
  git.isler = [sahteIs(git, 31, 'Motor ECU — Termokapül okuma')];
  await baglan(p);
  await dugme(p, 'Planım').click();
  await dugme(p, 'Haftaya ekle, Termokapül okuma').click();
  await satir(p, 'Termokapül okuma').waitFor();
  git.isler = [sahteIs(git, 31, 'Motor ECU — Termokapül okuma', { state: 'closed', closed_at: '2026-12-21T06:55:00Z', time_stats: { time_estimate: 28800, total_time_spent: 7200 } })];
  await dugme(p, 'Ayarlar').click();
  await dugme(p, 'Şimdi oku').click();
  await dugme(p, 'Planım').click();
  await satir(p, 'Termokapül okuma').getByText('GitLab’da kapatıldı, bitti mi?').waitFor();
  await cek(p, 'bitti-mi');
  await p.locator('.recent').click();
  await p.locator('.solo + .ask').waitFor();
  assert.equal(await p.locator('.linkline .time').textContent(), '2 saat / 8 saat');
  await cek(p, 'bitti-mi-proje');
  await dugme(p, 'Planım').click();
  await dugme(p, 'Bitir, Termokapül okuma').click();
  await dugme(p, 'Sadece bitir').click();
  await p.getByRole('button', { name: 'Tamamlananlar (1)' }).waitFor();
  await p.keyboard.press('Control+z');
  await satir(p, 'Termokapül okuma').getByText('bitti mi?').waitFor();
});

await dene('tikle gönderme kapalıyken kutu yalnız işarettir, GitLab’a yazılmaz ve süreden başka bir şey okunmaz', async ({ p }) => {
  await cagir(p, 'settings', { gitlab: { send: false } });
  await projeEkle(p, 'Motor ECU');
  git.isler = [sahteIs(git, 31, 'Motor ECU — Termokapül okuma'), sahteIs(git, 32, 'Motor ECU — Sürücü'), sahteIs(git, 33, 'Motor ECU — Isıl test')];
  await baglan(p);
  await dugme(p, 'Planım').click();
  for (const ad of ['Sürücü', 'Termokapül okuma']) await dugme(p, `Haftaya ekle, ${ad}`).click();
  await dugme(p, 'Tamamla, Termokapül okuma').click();
  const once = git.istekler.length;
  await p.keyboard.type('2');
  await p.keyboard.press('Enter');
  await p.locator('.toast').getByText('21 Aralık günlüğüne 2 sa eklendi.').waitFor();

  // İşin numarası görevden gelir. Serbest satırın işi numarasıyla seçilir: önerilen de göreve bağlanmış olan da listededir.
  await p.keyboard.press('4');
  const bugun = p.locator('.workday[data-day="2026-12-21"]'), is = bugun.locator('.workrow', { hasText: 'Termokapül okuma' }), kutu = is.getByRole('checkbox');
  await is.locator('.issue', { hasText: '#31' }).waitFor();
  assert.equal(await kutu.getAttribute('aria-checked'), 'false', 'görev bitince kutu kendiliğinden işaretlenmez');
  await kutu.click();
  await is.locator('[aria-checked=true]').waitFor();
  await is.locator('.spancell').click();
  await is.locator('input.spancell').fill('5');
  await p.keyboard.press('Enter');
  await is.getByText('+3 sa').waitFor();
  await kutu.click();
  await is.locator('[aria-checked=true]').waitFor();
  await bugun.locator('.addwork').click();
  await p.keyboard.type('Sürücü denemesi');
  await dugme(p, 'GitLab işi').click();
  const bulunan = bugun.getByRole('option');
  await bulunan.nth(2).waitFor();
  assert.deepEqual((await bulunan.locator('.findname').allInnerTexts()).sort(), ['Motor ECU — Isıl test', 'Motor ECU — Sürücü', 'Motor ECU — Termokapül okuma']);
  await bugun.getByRole('combobox', { name: /^GitLab işi/ }).fill('#32');
  await p.keyboard.press('Enter');
  await bugun.locator('.workrow', { hasText: 'Sürücü denemesi' }).locator('.issue', { hasText: '#32' }).waitFor();
  await p.keyboard.press('Escape');
  assert.deepEqual(git.istekler.slice(once).filter((x) => x.yontem !== 'GET' || !/timelogs|\/projects\/ekip%2Fisler$/.test(x.yol)), [], 'günlük açılınca yalnız süreler okunur');

  // İş orada kapansa ve süresi değişse de günlük aynı kalır.
  const gunluk = (await kayitlar(p)).workEntries;
  git.isler = [31, 32, 33].map((n) => sahteIs(git, n, 'Motor ECU — Kapanan iş', { state: 'closed', closed_at: '2026-12-21T06:55:00Z', time_stats: { time_estimate: 0, total_time_spent: 3600 } }));
  await dugme(p, 'Ayarlar').click();
  await dugme(p, 'Şimdi oku').click();
  const okundu = async () => Object.values((await kayitlar(p)).tasks).some((t) => t.link!.state === 'closed');
  for (let i = 0; i < 100 && !(await okundu()); i++) await new Promise((r) => setTimeout(r, 30));
  assert.ok(await okundu(), 'işin yeni durumu açık göreve yazılır');
  assert.deepEqual((await kayitlar(p)).workEntries, gunluk);
});

await dene('yönlendiren ve yanlış anahtar isteyen sunucuda kısa bir açıklama çıkar', async ({ p }) => {
  const oteki = await sahteGitLab();
  try {
    git.araya = (yol, yanit) => !!yanit.writeHead(302, { location: oteki.url + yol }).end();
    await dugme(p, 'Ayarlar').click();
    await p.getByLabel('İş listesinin adresi').fill(`${git.url}/ekip/isler`);
    await p.getByLabel('Erişim anahtarı', { exact: true }).fill(ANAHTAR);
    await dugme(p, 'Bağlan').first().click();
    await p.getByText('başka yere yönlendiriyor').waitFor();
    assert.deepEqual(oteki.istekler, [], 'anahtar öteki sunucuya gitmez');
    git.araya = null;
    await p.getByLabel('Erişim anahtarı', { exact: true }).fill('yanlis');
    await dugme(p, 'Yeniden dene').click();
    await p.getByText('Erişim anahtarı geçersiz').waitFor();
    assert.equal(await p.getByText('Son okuma').count(), 0);
  } finally {
    await oteki.kapat();
  }
});

await dene('yerel model son durumu tek cümleyle tamamlar', async ({ p }) => {
  await projeEkle(p, 'Batarya');
  await dugme(p, 'Görev ekle').first().click();
  await p.keyboard.type('40 A testini yap');
  await p.keyboard.press('Enter');
  await dugme(p, 'Planım').click();
  await dugme(p, 'Odaklan, 40 A testini yap').first().click();
  await dugme(p, 'Adım ekle').click();
  for (const adim of ['Probu bağla', 'Sınırı ölç', 'Eğriyi kaydet']) {
    await p.keyboard.type(adim);
    await p.keyboard.press('Enter');
    await p.locator('.step', { hasText: adim }).waitFor();
  }
  await p.keyboard.press('Escape');
  await p.locator('.step', { hasText: 'Probu bağla' }).click();
  await p.locator('.step', { hasText: 'Sınırı ölç' }).click();
  await p.getByText('2/3').first().waitFor();
  model.cevap = () => '{"cumle":"Prob bağlandı, sınır ölçüldü; eğri kaldı."}';
  await dugme(p, 'Ayarlar').click();
  await p.getByLabel('Sunucu adresi').fill(model.url);
  await p.getByLabel('Sunucu adresi').press('Enter');
  await p.getByLabel('Model', { exact: true }).waitFor();
  assert.equal(await p.getByLabel('Model', { exact: true }).inputValue(), 'kucuk:4b');
  // Bağlanınca kendiliğinden bir kez çalışır.
  await p.getByText('Son çalışma').waitFor();
  await dugme(p, 'Şimdi çalıştır').click();
  await p.getByText('özetlenecek yeni bir şey yok').waitFor();
  await cek(p, 'ayarlar-yz');
  await dugme(p, 'Planım').click();
  await p.locator('.recent').getByText('Prob bağlandı, sınır ölçüldü; eğri kaldı.').waitFor();
  await p.locator('.recent').getByText('Sonraki adım → Eğriyi kaydet').waitFor();
  await cek(p, 'yz-ozet');
});

await dene('şirketin sunucusundaki modele eksik adresle ve anahtarla bağlanılır', async ({ p, klasor }) => {
  Object.assign(model, { kok: '/llll/v1', anahtar: 'sk-deneme-123' });
  await dugme(p, 'Ayarlar').click();
  await p.getByLabel('Sunucu adresi').fill(`${model.sunucu}/llll`);
  await p.getByLabel('Sunucu adresi').press('Enter');
  await p.getByText('Bu sunucu erişim anahtarı istiyor.').waitFor();
  await cek(p, 'ayarlar-yz-form');
  await p.getByLabel('Erişim anahtarı (varsa)').fill('sk-deneme-123');
  await p.getByLabel('Erişim anahtarı (varsa)').press('Enter');
  await p.getByText('Model yanıt veriyor, özetlenecek yeni bir şey yok').waitFor();
  assert.equal(await p.getByLabel('Model', { exact: true }).inputValue(), 'kucuk:4b');
  assert.ok(model.istekler.some((x) => x.yol === '/llll/v1/chat/completions'), 'adresin eksik parçası bulundu');
  await cek(p, 'ayarlar-yz-sirket');
  gizli(klasor, 'yapay-zeka.anahtar', 'sk-deneme-123');
  await dugme(p, 'Bağlantıyı kes').click();
  await p.getByLabel('Sunucu adresi').waitFor();
  assert.ok(!fs.existsSync(path.join(klasor, 'sistem', 'yapay-zeka.anahtar')));
});

await dene('Markdown kopyası seçilen klasöre yazılır', async ({ p, app }) => {
  await projeEkle(p, 'Ev taşıma');
  await app.evaluate(({ dialog }, d) => { dialog.showOpenDialog = (async () => ({ canceled: false, filePaths: [d] })) as never; }, kasa);
  await dugme(p, 'Ayarlar').click();
  await dugme(p, 'Klasör seç').click();
  await p.getByText(kasa).waitFor();
  assert.match(fs.readFileSync(path.join(kasa, 'Asistan/Projeler/Ev taşıma.md'), 'utf8'), /# Ev taşıma/);
});

await dene('GitLab ayarı adım adım anlatır, projesi bulunamayan işler oradan yerine konur', async ({ p }) => {
  await projeEkle(p, 'Batarya');
  git.isler = [sahteIs(git, 32, 'PRJ-B — Hücre dengeleme'), sahteIs(git, 34, 'PRJ-B — Isıl test'), sahteIs(git, 35, 'Adsız iş'), sahteIs(git, 36, 'Kutu X — Vida')];
  await dugme(p, 'Ayarlar').click();
  const adres = p.getByLabel('İş listesinin adresi');
  await adres.fill('https://gitlab.sirket.com');
  await p.getByText('Bu adreste proje görünmüyor').waitFor();
  await adres.fill(`${git.url}/ekip/isler/-/issues`);
  await p.getByText('ekip/isler projesindeki işlerin okunacak').waitFor();
  await cek(p, 'ayarlar-gitlab-adim');
  await baglan(p);
  await p.getByText('Önünde ad olmayan 1 iş').waitFor();
  await cek(p, 'ayarlar-gitlab-yer');
  const sec = (ad: string) => p.getByRole('combobox', { name: `“${ad}” hangi proje?`, exact: true });
  await sec('PRJ-B').selectOption({ label: 'Batarya' });
  await p.getByText('“PRJ-B” bundan sonra Batarya projesi sayılacak').waitFor();
  await sec('PRJ-B').waitFor({ state: 'detached' });
  // Projesi daha açılmamışsa adı yazılı gelen formla açılır, işleri hemen altına düşer.
  await sec('Kutu X').selectOption({ label: 'Yeni proje…' });
  assert.equal(await p.getByLabel('Proje adı').inputValue(), 'Kutu X');
  await dugme(p, 'Ekle').click();
  await p.getByRole('heading', { name: 'Kutu X' }).waitFor();
  await p.locator('.offer, .offerrow', { hasText: 'Vida' }).first().waitFor();
  await dugme(p, 'Ayarlar').click();
  await p.getByText('Son okuma').waitFor();
  assert.equal(await p.getByRole('combobox', { name: /hangi proje/ }).count(), 0);
  await p.getByText('Var olan göreve').waitFor();
});

await git.kapat();
await model.kapat();
fs.rmSync(kasa, { recursive: true, force: true });
