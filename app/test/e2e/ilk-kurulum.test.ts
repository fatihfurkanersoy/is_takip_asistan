// İlk açılış: GitLab, lokal AI, projeler ve geçmiş süreler adım adım. Her adım atlanır, bağlantı düşerse yeniden denenir, biten kurulum geri gelmez.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Page } from 'playwright-core';
import { ahmet, deniz } from '../ekip-ornek.ts';
import { ANAHTAR, ekibiKur, sahteGitLab, sahteIs, type SahteSure } from '../sahte-gitlab.ts';
import { olana } from '../bekle.ts';
import { sahteModel } from '../sahte-model.ts';
import { ac, cikti, dugme, kayitlar, komut, pencere, type Acilis, type Uygulama } from './yardim.ts';

const git = await sahteGitLab(), model = await sahteModel();
const ETIKETLER = [['S3::Motor_ECU', 12], ['S3::Batarya', 7], ['S3::Test', 31], ['S3::RS-485 köprüsü', 1], ['S1::Yazılım', 40]].map(([name, n]) => ({ name: name as string, open_issues_count: n as number }));
/** Sunucular her denemede baştan başlar. */
function sunucular() {
  ekibiKur(git, []);
  Object.assign(git, { hesaplar: { [ANAHTAR]: deniz, 'glpat-ahmet': ahmet }, etiketler: ETIKETLER, sureler: [], surum: '16.0', araya: null, istekler: [], isler: [sahteIs(git, 31, 'Isıl test', { labels: ['S3::Motor_ECU'] }), sahteIs(git, 32, 'Hücre ölçümü', { labels: ['S3::Batarya'] })] });
  model.sifirla();
}
async function dene(ad: string, is: (u: Uygulama) => Promise<void>, secim: Acilis = {}) {
  await test(ad, async () => {
    sunucular();
    const u = await ac({ ornek: false, ilk: true, ...secim });
    try {
      await is(u);
      assert.deepEqual(u.hatalar, []);
      assert.deepEqual(git.istekler.filter((x) => x.yontem !== 'GET'), [], 'GitLab’a yazan istek yok');
    } catch (hata) {
      await u.p.screenshot({ path: path.join(cikti, `kurulum-takilan-${ad.slice(0, 12)}.png`) }).catch(() => {});
      throw hata;
    } finally {
      await u.kapat();
    }
  });
}
const adim = (p: Page) => p.locator('.setupnav [aria-current=step]').innerText().then((x) => x.replace(/^\d+\s*/, '').replace(/,? *tamam$/, '').trim());
const baslik = (p: Page, name: string) => p.getByRole('heading', { name, exact: true }).waitFor();
const adimaGec = (p: Page, name: string) => p.locator('.setupnav').getByRole('button', { name: new RegExp(name) }).click();
const planim = (p: Page) => p.locator('[data-group=day]').waitFor();
const tablo = (p: Page) => p.locator('.labelrow').evaluateAll((all) => all.map((li) => {
  const ad = li.querySelector<HTMLInputElement>('.labelname input');
  return [li.querySelector('.labelfrom b')?.textContent ?? null, ad ? ad.value : `→ ${li.querySelector('.fixed')!.textContent}`, li.querySelector<HTMLInputElement>('input[type=checkbox]')!.checked];
}));
const satir = (p: Page, etiket: string) => p.locator('.labelrow', { hasText: etiket });
const projeler = async (p: Page) => Object.values((await kayitlar(p)).projects).sort((x, y) => x.pos - y.pos).map((x) => [x.name, x.labels]);
const bagla = (p: Page, alan: string) => p.locator('form', { has: p.getByLabel(alan) }).getByRole('button', { name: 'Bağlan', exact: true }).click();
async function gitlabaBaglan(p: Page, anahtar = ANAHTAR) {
  await p.getByLabel('İş listesinin adresi').fill(`${git.url}/ekip/isler`);
  await p.getByLabel('Erişim anahtarı', { exact: true }).fill(anahtar);
  await bagla(p, 'İş listesinin adresi');
}
async function modeleBaglan(p: Page) {
  await p.getByLabel('Sunucu adresi').fill(model.url);
  await bagla(p, 'Sunucu adresi');
}
const sure = (id: number, iid: number, gun: string, dk: number, ek: Partial<SahteSure> = {}): SahteSure => ({ id, iid, at: `${gun}T09:00:00Z`, sn: dk * 60, ...ek });
/** Geçmiş süreler tablosu, gruplarıyla. */
const sureler = (p: Page) => p.locator('.timerows>div').evaluateAll((all) => all.map((g) => [g.querySelector('h3')!.firstChild!.textContent, ...[...g.querySelectorAll('.timerow')].map((li) =>
  [...['.timeday', '.timespan', '.timename .ell'].map((x) => li.querySelector(x)!.textContent!.trim().replace(/\s+/g, ' ')), li.querySelector<HTMLInputElement>('input')!.checked])]));
const gunluk = async (p: Page) => Object.values((await kayitlar(p)).workEntries).map((e) => [e.day, e.title, e.minutes, e.link?.iid ?? null, e.markedAt !== null, e.source?.ids ?? null]).sort((x, y) => String(x).localeCompare(String(y)));
const oneriler = (p: Page) => p.locator('.line.offer').evaluateAll((all) => all.map((x) => [x.querySelector('.namebtn')!.textContent, x.querySelector('.tag')!.textContent]).sort());

await dene('GitLab, lokal AI ve projeler sırayla gelir, etiketler tek düğmeyle projeye döner', async (u) => {
  const { p } = u;
  assert.deepEqual(await p.locator('.setupnav button').allInnerTexts().then((x) => x.map((y) => y.replace(/^\d+\s*/, ''))), ['GitLab bağlantısı', 'Lokal AI bağlantısı', 'Projeler']);
  assert.equal(await adim(p), 'GitLab bağlantısı');
  await gitlabaBaglan(p);
  await baslik(p, 'Lokal AI bağlantısı');
  assert.equal(await p.evaluate(() => document.activeElement?.textContent), 'Lokal AI bağlantısı', 'odak yeni adımın başlığına geçer');
  await modeleBaglan(p);
  await baslik(p, 'Projeler');
  await p.locator('.labelrow').first().waitFor();
  assert.deepEqual(await tablo(p), [['S3::Motor_ECU', 'Motor ECU', true], ['S3::Batarya', 'Batarya', true], ['S3::RS-485 köprüsü', 'RS-485 köprüsü', true], ['S3::Test', 'Test', false]]);
  assert.deepEqual(await projeler(p), [], 'onaydan önce proje yok');

  // Elle değiştirilen satıra model dokunmaz; iş türü olanın seçimi kalkar.
  await p.getByLabel('Proje adı, S3::Batarya').fill('Hücre kartı');
  model.cevap = (x) => (x.startsWith('Etiketler:') ? '{"projeler":[{"no":1,"ad":"Motor ECU"},{"no":2,"ad":null},{"no":3,"ad":null}]}' : '{}');
  await dugme(p, 'AI ile doldur').click();
  await p.getByText('1 proje, 2 iş türü ayrıldı.').waitFor();
  const soru = model.istekler.at(-1)!.govde!.messages.at(-1)!.content;
  assert.deepEqual(soru.split('\n').slice(1, 4), ['1. S3::Motor_ECU', '2. S3::RS-485 köprüsü', '3. S3::Test'], 'değiştirilen satır sorulmaz');
  assert.deepEqual(await tablo(p), [['S3::Motor_ECU', 'Motor ECU', true], ['S3::Batarya', 'Hücre kartı', true], ['S3::RS-485 köprüsü', 'RS-485 köprüsü', false], ['S3::Test', 'Test', false]]);
  await dugme(p, 'Çıkar, S3::Test').click();
  await dugme(p, 'Satır ekle').click();
  await p.keyboard.type('Ev otomasyonu');
  await dugme(p, '3 satırı ekle').click();
  await baslik(p, 'Geçmiş süreler');
  await p.getByText('Son iki ayda ekip/isler projesine süre yazmamışsın.').waitFor();
  assert.equal(await p.locator('.setupfoot button.solid').count(), 0);
  await dugme(p, 'Atla ve bitir').click();

  await planim(p);
  await p.getByText('3 proje eklendi.').waitFor();
  assert.deepEqual(await projeler(p), [['Motor ECU', ['S3::Motor_ECU']], ['Hücre kartı', ['S3::Batarya']], ['Ev otomasyonu', []]]);
  // Bekleyen öneriler etiketlerinden projelerini bulur, görev kendiliğinden oluşmaz.
  await p.locator('.offer', { hasText: 'Hücre ölçümü' }).getByText('Hücre kartı').waitFor();
  assert.deepEqual(await oneriler(p), [['Hücre ölçümü', 'Hücre kartı'], ['Isıl test', 'Motor ECU']]);
  assert.deepEqual(Object.keys((await kayitlar(p)).tasks), []);
  // Hepsi tek adımda geri alınır. Öneriler kaybolmaz, projesiz bekler.
  await p.keyboard.press('Control+z');
  await p.locator('.offer', { hasText: 'Hücre ölçümü' }).getByText('Proje seç').waitFor();
  assert.deepEqual([await projeler(p), await oneriler(p)], [[], [['Hücre ölçümü', 'Proje seç'], ['Isıl test', 'Proje seç']]]);
});

await dene('bağlantı düşerse yeniden denenir ya da atlanır, sonra Ayarlar’dan tamamlanır', async (u) => {
  const { p } = u;
  git.araya = (_, y) => !!y.writeHead(502).end();
  await gitlabaBaglan(p);
  await p.locator('.setupbody [role=alert]').getByText(/yanıt vermiyor/).waitFor();
  assert.equal(await adim(p), 'GitLab bağlantısı');
  git.araya = null;
  await dugme(p, 'Yeniden dene').click();
  await baslik(p, 'Lokal AI bağlantısı');

  model.modeller = [];
  await modeleBaglan(p);
  await p.locator('.setupbody [role=alert]').getByText(/model yok/).waitFor();
  await dugme(p, 'Bu adımı atla').click();
  await baslik(p, 'Projeler');

  // Model yokken de adlar etiketten okunur; etiketler okunamazsa nedeni yazar.
  await p.locator('.labelrow').first().waitFor();
  assert.equal(await dugme(p, 'AI ile doldur').count(), 0);
  git.etiketler = null;
  await dugme(p, 'Etiketleri yeniden oku').click();
  await p.locator('.setupbody [role=alert]').getByText(/okuma izni yok/).waitFor();
  assert.equal(await p.locator('.labelrow').count(), 4, 'okunmuş satırlar durur');
  git.araya = (yol, y) => yol.startsWith('/api/graphql') && !!y.writeHead(403, { 'content-type': 'application/json' }).end('{"error":"insufficient_scope"}');
  await dugme(p, 'Bu adımı atla').click();
  await baslik(p, 'Geçmiş süreler');
  await p.locator('.setupbody [role=alert]').getByText(/okuma izni yok/).waitFor();
  await dugme(p, 'Yeniden dene').waitFor();
  await dugme(p, 'Atla ve bitir').click();
  git.araya = null;
  await planim(p);
  assert.deepEqual(await projeler(p), []);

  // Atlanan bağlantı Ayarlar’dadır.
  model.sifirla();
  git.etiketler = ETIKETLER;
  await dugme(p, 'Ayarlar').click();
  await modeleBaglan(p);
  await dugme(p, 'Ayarlara dön').click();
  await p.locator('[data-opens=projects]').click();
  await baslik(p, 'Etiketlerden proje ekle');
  await dugme(p, 'AI ile doldur').waitFor();
  await p.keyboard.press('Escape');
  await p.waitForFunction(() => document.activeElement?.matches('[data-opens=projects]'));
});

await dene('geçmiş süreler önizlenir, onaylananlar günlüğe girer, ikinci kez yazılmaz', async (u) => {
  const { p } = u;
  // Günlük GitLab’a yazılmayan bir satırla başlar.
  await komut(p, { type: 'work.add', day: '2026-12-21', title: 'Hücre ölçümü', minutes: 60 });
  git.sureler = [
    sure(1, 31, '2026-12-22', 90, { ozet: 'Isı odası' }), sure(2, 31, '2026-12-22', 30), sure(3, 32, '2026-12-21', 75), sure(4, 32, '2026-11-10', 45), sure(5, 31, '2026-12-22', 480, { kim: 'ahmet' }),
    sure(6, 31, '2026-08-03', 60), sure(7, 31, '2026-12-15', 60, { gizli: true }), sure(8, 0, '2026-12-15', 60, { mr: 4 }),
  ];
  await gitlabaBaglan(p);
  await baslik(p, 'Lokal AI bağlantısı');
  await dugme(p, 'Bu adımı atla').click();
  await dugme(p, 'Bu adımı atla').click();
  await baslik(p, 'Geçmiş süreler');
  await p.locator('.timerow').first().waitFor();
  assert.deepEqual(await sureler(p), [
    ['Günlükte olmayanlar', ['22 Ara Sal', '2 sa', 'Isıl test', true], ['10 Kas Sal', '45 dk', 'Hücre ölçümü', true]],
    ['Günlükte benzeri var', ['21 Ara Pzt', '1 sa 15 dk', 'Hücre ölçümü', false]],
  ]);
  await p.getByText('Günlükte: 1 sa · Hücre ölçümü').waitFor();
  await p.getByText('1 kayıt birleştirme isteğine yazılmış, alınmaz · 1 kayıt bu anahtarla görünmüyor').waitFor();
  assert.equal((await gunluk(p)).length, 1, 'onaydan önce günlüğe bir şey yazılmaz');
  // Kutuya basınca toplam değişir.
  await dugme(p, '2 kaydı günlüğe al · 2 sa 45 dk').waitFor();
  await p.locator('.timerow', { hasText: '10 Kas' }).getByRole('checkbox').uncheck();
  await dugme(p, '1 kaydı günlüğe al · 2 sa').click();

  await planim(p);
  await p.getByText('1 kayıt GitLab’dan günlüğe alındı.').waitFor();
  const elle = ['2026-12-21', 'Hücre ölçümü', 60, null, false, null], alinan = ['2026-12-22', 'Isıl test', 120, 31, true, [1, 2]];
  assert.deepEqual(await gunluk(p), [elle, alinan]);
  assert.deepEqual((await kayitlar(p)).workDays, {}, 'giriş, çıkış ve mola uydurulmaz');
  // Satırın nereden geldiği görünür, GitLab’a yeniden girilmesi istenmez.
  await p.keyboard.press('4');
  const satiri = p.locator('.workrow', { hasText: 'Isıl test' });
  await satiri.getByText('GitLab’dan', { exact: true }).waitFor();
  assert.ok(await satiri.getByRole('checkbox', { name: 'GitLab’a girdim, Isıl test' }).isChecked());
  assert.equal(await p.locator('.workrow .fromgit').count(), 1);

  // Sonradan Ayarlar’dan: alınan yinelenmez, GitLab’da artan süre ayrı sorulur.
  git.sureler.push(sure(9, 31, '2026-12-22', 15));
  await dugme(p, 'Ayarlar').click();
  await p.locator('[data-opens=times]').click();
  await baslik(p, 'Geçmiş süreleri al');
  await dugme(p, 'Süreleri yeniden oku').click();
  await p.getByText('Günlükte 2 sa', { exact: true }).waitFor();
  assert.deepEqual((await sureler(p)).at(-1), ['GitLab’da süresi değişenler', ['22 Ara Sal', '2 sa 15 dk', 'Isıl test', true]]);
  await p.locator('.timerow', { hasText: '10 Kas' }).getByRole('checkbox').uncheck();
  await dugme(p, '1 kaydı günlüğe al · 2 sa 15 dk').click();
  await p.getByText('1 kaydın süresi yenilendi.').waitFor();
  assert.deepEqual(await gunluk(p), [elle, ['2026-12-22', 'Isıl test', 135, 31, true, [1, 2, 9]]]);
  await p.keyboard.press('Control+z');
  await p.getByText('Günlükte 2 sa', { exact: true }).waitFor();
  assert.deepEqual(await gunluk(p), [elle, alinan]);
  await p.keyboard.press('Escape');
  await p.waitForFunction(() => document.activeElement?.matches('[data-opens=times]'));
}, { saat: '2026-12-23T18:00:05' });

await dene('süreleri vermeyen sürümde adım kendiliğinden atlanır, kurulum biter', async (u) => {
  const { p } = u;
  git.sureler = null;
  await gitlabaBaglan(p);
  await baslik(p, 'Lokal AI bağlantısı');
  await adimaGec(p, 'Projeler');
  await dugme(p, 'Bu adımı atla').click();
  await planim(p);
  await p.getByText('Bu GitLab sürümü geçmiş süreleri vermiyor, o adım atlandı.').waitFor();
  assert.deepEqual([await p.locator('.setupnav').count(), await gunluk(p)], [0, []]);
  // Ayarlar’da nedeni yazar, günlük elle yazılabilir.
  await dugme(p, 'Ayarlar').click();
  await p.locator('[data-opens=times]').click();
  await p.getByText(/^Bu GitLab sürümü süre kayıtlarını vermiyor/).waitFor();
  assert.equal(await p.locator('.setupfoot button').count(), 0);
});

await dene('başka hesaba geçince önceki hesabın süreleri görünmez', async (u) => {
  const { p } = u;
  git.sureler = [sure(1, 31, '2026-12-22', 90), sure(2, 32, '2026-12-21', 30, { kim: 'ahmet' })];
  await dugme(p, 'Ayarlar').click();
  await gitlabaBaglan(p);
  await p.locator('[data-opens=times]').click();
  await p.locator('.timerow').first().waitFor();
  assert.deepEqual(await sureler(p), [['Günlükte olmayanlar', ['22 Ara Sal', '1 sa 30 dk', 'Isıl test', true]]]);
  await p.keyboard.press('Escape');
  await dugme(p, 'Bağlantıyı kes').click();
  await gitlabaBaglan(p, 'glpat-ahmet');
  await p.locator('[data-opens=times]').click();
  await p.locator('.timerow').first().waitFor();
  assert.deepEqual(await sureler(p), [['Günlükte olmayanlar', ['21 Ara Pzt', '30 dk', 'Hücre ölçümü', true]]]);
}, { ilk: false, saat: '2026-12-23T18:00:05' });

await test('atlanan adımlar bir şey yazmaz, yarım kalan kurulum kaldığı adımdan sürer, biten bir daha açılmaz', async () => {
  sunucular();
  const klasor = fs.mkdtempSync(path.join(os.tmpdir(), 'asistan-kurulum-')), secim = { ornek: false, ilk: true, klasor } as const;
  let u = await ac(secim);
  try {
    await dugme(u.p, 'Bu adımı atla').click();
    await baslik(u.p, 'Lokal AI bağlantısı');
    await u.kapat();

    u = await ac(secim);
    assert.equal(await adim(u.p), 'Lokal AI bağlantısı');
    await dugme(u.p, 'Bu adımı atla').click();
    await baslik(u.p, 'Projeler');
    await dugme(u.p, 'Atla ve bitir').click();
    await planim(u.p);
    const bos = await kayitlar(u.p);
    assert.deepEqual([bos.projects, bos.tasks, bos.workEntries], [{}, {}, {}]);
    assert.deepEqual([git.istekler, model.istekler], [[], []], 'atlanınca hiçbir sunucuya gidilmez');
    await u.kapat();

    // Bitmiş kurulum, kayıtlar boş olsa da ve projelerin hepsi silinse de geri gelmez.
    u = await ac(secim);
    await planim(u.p);
    const id = await komut(u.p, { type: 'project.add', name: 'Fan', color: '#ff7b61', icon: 'chip' });
    await komut(u.p, { type: 'project.remove', id });
    await u.kapat();
    u = await ac(secim);
    await planim(u.p);
    assert.deepEqual([await u.p.locator('.setupnav').count(), u.hatalar], [0, []]);
  } finally {
    await u.kapat();
    fs.rmSync(klasor, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});

await test('eski bir hesap boş olsa da güncellemeden sonra kurulum açılmaz', async () => {
  const klasor = fs.mkdtempSync(path.join(os.tmpdir(), 'asistan-eski-'));
  // 1.6.2’nin hiç kayıt girilmemiş hâli: dosya var, yedek ve kurulumun izi yok.
  let u = await ac({ ornek: false, klasor });
  try {
    await planim(u.p);
    await u.kapat();
    const surum = path.join(klasor, 'sistem', 'surum');
    fs.rmSync(path.join(klasor, 'yedekler'), { recursive: true, force: true });
    fs.writeFileSync(surum, '1.0.0');
    u = await ac({ ornek: false, ilk: true, klasor });
    await planim(u.p);
    assert.notEqual(fs.readFileSync(surum, 'utf8'), '1.0.0', 'açılış güncelleme sayıldı');
    assert.deepEqual([await u.p.locator('.setupnav').count(), u.hatalar], [0, []]);
  } finally {
    await u.kapat();
    fs.rmSync(klasor, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});

await dene('tepsiden dönünce kurulum baştan başlamaz, bitmişse açılmaz', async (u) => {
  const acik = () => u.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().some((w) => w.webContents.getURL().endsWith('index.html')));
  const kapat = () => u.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().endsWith('index.html'))!.close());
  const don = async () => {
    await u.app.evaluate(({ app }) => app.emit('second-instance', {}, []));
    u.p = await pencere(u, 'index.html');
    await u.p.waitForSelector('.iz .mast');
  };
  await dugme(u.p, 'Bu adımı atla').click();
  await baslik(u.p, 'Lokal AI bağlantısı');
  // Yarım yazılmış adres kaybolmasın diye pencere kurulum açıkken bellekte kalır.
  await u.p.getByLabel('Sunucu adresi').fill('https://yz.sirket.test');
  await kapat();
  await new Promise((r) => setTimeout(r, 900));
  assert.ok(await acik());
  await don();
  assert.deepEqual([await adim(u.p), await u.p.getByLabel('Sunucu adresi').inputValue()], ['Lokal AI bağlantısı', 'https://yz.sirket.test']);
  await dugme(u.p, 'Kurulumu geç').click();
  await planim(u.p);
  await kapat();
  await olana(async () => !(await acik()), 'pencere bırakılmadı');
  await don();
  await planim(u.p);
  assert.equal(await u.p.locator('.setupnav').count(), 0);
}, { ortam: { ASISTAN_BIRAK: '300' } });

await dene('örnek verilerle gezilir, GitLab olmadan elle proje açılır', async (u) => {
  const { p } = u;
  await dugme(p, 'Bu adımı atla').click();
  await baslik(p, 'Lokal AI bağlantısı');
  await dugme(p, 'Örnek verilerle gez').click();
  await planim(p);
  assert.equal(await p.locator('.setupnav').count(), 0);
  await dugme(p, 'Kendi kayıtlarıma dön').click();
  await p.locator('.setupnav').waitFor();
  assert.equal(await adim(p), 'Lokal AI bağlantısı', 'örnekten dönünce kaldığı adımdadır');

  await adimaGec(p, 'Projeler');
  await p.getByText('GitLab bağlı değil, projelerini elle yaz.').waitFor();
  await p.getByLabel(/^Proje adı/).fill('Fan sürücüsü');
  await dugme(p, 'Satır ekle').click();
  await p.keyboard.type('fan sürücüsü');
  await p.keyboard.press('Enter');
  await planim(p);
  assert.deepEqual(await projeler(p), [['Fan sürücüsü', []]], 'aynı ad iki kez yazılsa da tek proje');
  assert.deepEqual(git.istekler, []);
});

await dene('Ayarlar’daki tabloda satır var olan projeye bağlanır, ikinci kez eklemek kopya açmaz', async (u) => {
  const { p } = u;
  await komut(p, { type: 'project.add', name: 'Batarya', color: '#ffd052', icon: 'battery' });
  await dugme(p, 'Ayarlar').click();
  await gitlabaBaglan(p);
  await p.locator('[data-opens=projects]').click();
  await p.locator('.labelrow').first().waitFor();
  assert.deepEqual(await tablo(p), [['S3::Motor_ECU', 'Motor ECU', true], ['S3::Batarya', '→ Batarya', true], ['S3::RS-485 köprüsü', 'RS-485 köprüsü', true], ['S3::Test', 'Test', false]]);
  // Etiket başka bir projeye bağlanır, var olan bir adı yazmak da ikinci proje açmaz.
  await satir(p, 'S3::RS-485').getByRole('combobox').selectOption({ label: 'Batarya' });
  await p.getByLabel('Proje adı, S3::Test').fill('batarya');
  await satir(p, 'S3::Test').getByText('Bu adda proje var, etiket ona bağlanır.').waitFor();
  await dugme(p, '4 satırı ekle').click();
  await p.getByText('1 proje eklendi, 3 etiket var olan projeye bağlandı.').waitFor();
  const sonuc = [['Batarya', ['S3::Batarya', 'S3::RS-485 köprüsü', 'S3::Test']], ['Motor ECU', ['S3::Motor_ECU']]];
  assert.deepEqual(await projeler(p), sonuc);
  await p.getByText('Eklenecek yeni S3 etiketi kalmadı.').waitFor();
  await dugme(p, 'Etiketleri yeniden oku').click();
  await p.getByText('4 etiket zaten bir projeye bağlı').waitFor();
  assert.deepEqual([await p.locator('.labelrow').count(), await projeler(p)], [0, sonuc]);
}, { ilk: false });

await git.kapat();
await model.kapat();
