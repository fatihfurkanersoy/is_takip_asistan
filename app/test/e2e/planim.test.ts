// Planım’ın iki sütunu: Issues, ajanda ve Diğer işler. Sahte GitLab’a bağlı dolu haftada, gerçek pencerede.
import assert from 'node:assert/strict';
import type { Locator, Page } from 'playwright-core';
import { olana } from '../bekle.ts';
import { deniz, eda, ornekIs } from '../ekip-ornek.ts';
import { acilanlar, boyut, cagir, dugme, grup, kayitlar, otur, satir } from './yardim.ts';
import { baglan, BUGUN, dene, git, isler, model } from './uc-ekran-yardim.ts';

const kart = (p: Page) => p.getByRole('group', { name: 'Issues' });
const etiketliler = (p: Page) => kart(p).getByLabel('Etiketlenenleri göster');
/** Karttaki işler: numarası, projesi ve tarihi. Kırpılmış satırlar sayılmaz. */
const isleri = (p: Page) => kart(p).locator('.mine:not(.cut)').evaluateAll((l) => l.map((x) => ['.myno', '.myproject', '.myday'].map((s) => x.querySelector(s)!.textContent).join(' ').trim()));
/** Başlıktaki toplam ile geciken sayısı. */
const sayilari = async (p: Page) => [await kart(p).locator('h2 .count').textContent(), (await kart(p).locator('.mylate').allTextContents()).join('')];
/** Öğelerin tamamı kaplarının içinde mi? */
const icinde = (l: Locator, kap: string) => l.evaluateAll((all, k) => all.every((x) => { const a = x.getBoundingClientRect(), b = x.closest(k)!.getBoundingClientRect(); return a.top >= b.top - 1 && a.bottom <= b.bottom + 1; }), kap);

await dene('Issues: atananlar ve etiketlenenler son güne göre tek listededir, etiketlenenler kutuyla kalkar, seçim yalnız bu kartı değiştirir', async (u) => {
  const { p } = u;
  await boyut(u.app, 1445, 1100);
  const ATANAN = ['#142 Motor ECU 22 Ara', '#205 Batarya Bugün', '#212 Sensör Kartı 25 Ara', '#233 Test Standı 28 Ara', '#241 Telemetri 30 Ara', '#318 Motor ECU 15 Oca', '#271 Test Standı Tarihsiz', '#288  Tarihsiz'];
  // #142 ve #205 hem atanmış hem anılmıştır, yine bir kez görünür. #305’te yalnız bir yorumda anılmıştır.
  const HEPSI = [['#301 Batarya 21 Ara', ...ATANAN.slice(0, 5), '#305 Sensör Kartı 6 Oca', ...ATANAN.slice(5)], ['10', '2 geciken']];
  assert.equal(await etiketliler(p).isChecked(), true, 'kutu ilk kullanımda işaretlidir');
  assert.deepEqual([await isleri(p), await sayilari(p)], HEPSI);
  assert.equal(await kart(p).locator('.mylist h3').count(), 0, 'liste bölünmez');
  const once = await kayitlar(p), rev = async () => (await cagir<{ rev: number }>(p, 'boot')).rev, ilk = await rev();
  const sekmede = async () => { await dugme(p, 'GitLab').click(); await p.locator('.gl-read').getByText('Son okuma').waitFor(); const x = await p.locator('main').innerText(); await dugme(p, 'Planım').click(); return x.replace(/Son okuma.*/, ''); };
  const ekip = await sekmede(), oneriler = await grup(p, 'offers' as 'pool').innerText();

  // Kutu başlığın hemen sağındadır, geciken varken de ortaya kaymaz.
  const aralik = () => kart(p).locator('.myhead').evaluate((x) => { const [ad, kutu, son] = ['h2', '.tagged', '.mylate'].map((s) => x.querySelector(s)!.getBoundingClientRect()); return { ad: kutu!.left - ad!.right, son: x.getBoundingClientRect().right - son!.right, sira: Math.abs(kutu!.top + kutu!.height / 2 - ad!.top - ad!.height / 2) }; });
  const yer = await aralik();
  assert.ok(yer.ad >= 0 && yer.ad <= 24 && yer.son <= 1 && yer.sira <= 3, JSON.stringify(yer));

  await etiketliler(p).uncheck();
  assert.deepEqual([await isleri(p), await sayilari(p)], [ATANAN, ['8', '1 geciken']]);
  assert.equal(await sekmede(), ekip, 'GitLab sekmesi aynı kalır');
  assert.equal(await grup(p, 'offers' as 'pool').innerText(), oneriler, 'öneriler aynı kalır');

  // Satır, işi tarayıcıda açar. Bakmak, süzmek ve açmak hiçbir kayıt yazmaz.
  await kart(p).locator('[data-issue="212"]').click();
  await olana(async () => (await acilanlar(u)).length === 1, 'iş açıldı');
  assert.deepEqual(await acilanlar(u), [`${git.url}/ekip/isler/-/issues/212`]);
  assert.deepEqual([await kayitlar(p), await rev()], [once, ilk]);

  // Bağlı görevi bitirmek GitLab işini listeden düşürmez.
  await u.run({ type: 'task.done', id: Object.values(once.tasks).find((t) => t.link?.iid === 205)!.id, done: true });
  assert.ok((await isleri(p)).includes('#205 Batarya Bugün'));
  await u.yeniden();
  await kart(u.p).locator('.mine').first().waitFor();
  assert.equal(await etiketliler(u.p).isChecked(), false, 'seçim program kapanınca da durur');
});

await dene('Issues: sığmayan işler gerçek sayısıyla açılır, uzun ad klavyeyle tam okunur', async ({ app, p }) => {
  const tamami = async () => { const n = Number(/\d+/.exec(await dugme(kart(p), /iş daha$/).innerText())![0]); return [(await isleri(p)).length + n, n > 0]; };
  for (const [en, boy] of [[1445, 815], [1280, 760], [1920, 1080]] as const) {
    await boyut(app, en, boy);
    await otur(p);
    if (await dugme(kart(p), /iş daha$/).count()) assert.deepEqual(await tamami(), [30, true], `${en}×${boy}`);
    // Yarım görünen satır yoktur, ad en çok iki satırdır.
    assert.ok(await icinde(kart(p).locator('.mine:not(.cut)'), '.mylist'), `${en}×${boy}: yarım satır`);
    assert.ok(await kart(p).locator('.mine:not(.cut)').evaluateAll((l) => l.every((x) => { const [ad, proje, gun] = ['.myname', '.myproject', '.myday'].map((s) => x.querySelector(s)!.getBoundingClientRect()); return ad!.right <= proje!.left + 1 && proje!.right <= gun!.left + 1 && ad!.height <= 40; })), `${en}×${boy}: ad, proje ve tarih birbirine girmez`);
  }
  await boyut(app, 1445, 815);
  const once = (await isleri(p)).length;
  await dugme(kart(p), /iş daha$/).click();
  assert.equal((await isleri(p)).length, 30);
  await kart(p).locator('.mine').last().scrollIntoViewIfNeeded();
  // “GitLab bağlandı” bildirimi düğmenin üstüne gelebilir.
  if (await p.locator('.notice').count()) await p.locator('.notice .icon').click();
  await dugme(kart(p), 'Daha az').click();
  await otur(p);
  assert.equal((await isleri(p)).length, once);

  // Kesilen adın tamamı klavyeyle gelince de görünür, ekran okuyucu tarihi ve gecikmeyi söyler.
  const uzun = kart(p).locator('[data-issue="142"]'), ad = uzun.locator('.myname');
  assert.equal(await uzun.getAttribute('aria-label'), '#142 GENEL | CAN ve LIN Kayıtlarının Tek Dosyada Toplanması ve Eksik Kalan Mesajların Belirlenmesi · Motor ECU · son günü 22 Aralık, 2 gün gecikti');
  await etiketliler(p).focus();
  await p.keyboard.press('Tab');
  await p.keyboard.press('Tab');
  await otur(p);
  assert.equal(await p.evaluate(() => (document.activeElement as HTMLElement).dataset.issue), '142');
  assert.ok(await ad.evaluate((x) => x.scrollHeight <= x.clientHeight + 1), 'adın tamamı açılır');
}, { isler: [...isler(), ...Array.from({ length: 20 }, (_, i) => ornekIs(400 + i, `Ek iş ${i + 1}`, '2026-12-01', '2027-01-20', [deniz]))] });

await dene('görev satırının düğmeleri yan yana ve en sağdadır, proje rozeti varsa hemen solunda', async ({ app, p }) => {
  for (const en of [1920, 1445, 1100, 860]) {
    await boyut(app, en, 1000);
    await otur(p);
    for (const satir of (await p.locator('.weekwork .line[data-task]:visible').all()).slice(0, 4)) {
      await satir.hover();
      const x = await satir.evaluate((l) => {
        const yer = (s: string) => l.querySelector(`.rowend ${s}`)?.getBoundingClientRect(), [uc, daha, saat, odak, proje] = [l.querySelector('.rowend')!.getBoundingClientRect(), yer('.more'), yer('.timebtn'), yer('.pin'), yer('.tag')];
        return { ara: [saat!.left - daha!.right, odak!.left - saat!.right, (proje?.left ?? uc.right) - odak!.right], son: uc.right - (proje ?? odak)!.right, sira: Math.abs(daha!.top + daha!.height / 2 - odak!.top - odak!.height / 2) };
      });
      assert.ok(x.ara.every((a) => a >= -0.5 && a <= 14) && x.son <= 1 && x.sira <= 1, `${en} px ${JSON.stringify(x)}`);
    }
  }
});

await dene('ajanda: 0, 2, 3, 4 ve daha çok toplantı okunur, Toplantı ekle üçten sonra kalkar, kalan yer GitLab listesinindir', async (u) => {
  const { p } = u, ajanda = p.locator('.agenda'), yer: number[] = [];
  for (const [gun, kac] of [[/^27 Aralık/, 0], [/^24 Aralık/, 2], [/^22 Aralık/, 3], [/^23 Aralık/, 4]] as const) {
    await dugme(ajanda, gun).click();
    await otur(p);
    assert.deepEqual([await ajanda.locator('.event').count(), await dugme(ajanda, 'Toplantı ekle').count()], [kac, kac < 3 ? 1 : 0], String(gun));
    assert.ok(await icinde(ajanda.locator('.slot'), '.fitlist'), `${gun}: toplantıların saati ve adı görünür`);
    assert.ok(await ajanda.locator('.event b').evaluateAll((l) => l.every((x) => x.scrollWidth <= x.clientWidth + 1)), `${gun}: adlar kesilmez`);
    yer.push((await isleri(p)).length);
  }
  assert.ok(yer[0]! >= yer[3]! && yer[3]! >= 2, `az toplantıda listeye daha çok yer kalır: ${yer}`);

  // Kalabalık günde de her toplantıya kaydırarak ulaşılır, liste ekranda kalır.
  for (let i = 0; i < 6; i++) await u.run({ type: 'meeting.add', title: `Ek görüşme ${i + 1}`, projectId: null, day: '2026-12-23', start: 1020 + i * 30, duration: 30 });
  await otur(p);
  assert.equal(await ajanda.locator('.event').count(), 10);
  await ajanda.locator('.event').last().scrollIntoViewIfNeeded();
  assert.ok(await icinde(ajanda.locator('.event').last(), '.fitlist'));
  await ajanda.locator('.laterrow').last().scrollIntoViewIfNeeded();
  assert.ok(await icinde(ajanda.locator('.laterrow').last(), '.fitlist'), 'haftanın diğer toplantıları da');
  assert.ok((await isleri(p)).length >= 2, 'GitLab işleri de görünür');
});

await dene('Diğer işler: gelecek haftalar, plansızlar ve son günü olmayanlar, her iş bir kez, Bekleyenler kapalıyken de', async (u) => {
  const { p } = u;
  await cagir(p, 'settings', { waits: false });
  await dugme(p, /^Bekleyenler/).waitFor({ state: 'detached' });
  assert.match(await dugme(p, /^Diğer işler/).innerText(), /4$/);
  await dugme(p, /^Diğer işler/).click();
  const grubu = (ad: string) => p.getByRole('group', { name: ad, exact: true }), adlar = (ad: string) => grubu(ad).locator('.namebtn > span:first-child').allTextContents();
  const bak = async () => [await adlar('Gelecek haftalar'), await adlar('Planlanmamış'), await adlar('Bu haftanın son günü olmayanları')];
  assert.deepEqual(await bak(), [['Ölçüm kartının dizilimini bitir', 'Yük testinin raporunu yaz'], ['Yedek konnektörleri araştır'], ['Telemetri kayıtlarını ayır']]);
  assert.match(await satir(p, 'Ölçüm kartının').innerText(), /Son gün 31 Ara/);
  assert.match(await satir(p, 'Yük testinin').innerText(), /Son gün 8 Oca/);

  // Buradan bu haftaya, güne alınır ve düzenlenir.
  await dugme(p, 'Bu haftaya al, Yedek konnektörleri araştır').click();
  await dugme(p, 'Bugüne al, Ölçüm kartının dizilimini bitir').click();
  await olana(async () => JSON.stringify(await bak()) === JSON.stringify([['Yük testinin raporunu yaz'], [], ['Yedek konnektörleri araştır', 'Telemetri kayıtlarını ayır']]), 'işler yerine geçti');
  const s = await kayitlar(p), isi = (ad: string) => Object.values(s.tasks).find((t) => t.title === ad)!;
  assert.deepEqual([isi('Ölçüm kartının dizilimini bitir').day, isi('Ölçüm kartının dizilimini bitir').due], [BUGUN, '2026-12-31'], 'son gün değişmez');
  assert.deepEqual([isi('Yedek konnektörleri araştır').day, isi('Yedek konnektörleri araştır').due], [null, null], 'plansız işe tarih yazılmaz');
  await satir(p, 'Yük testinin').click({ button: 'right' });
  await p.getByRole('menuitem', { name: 'Düzenle' }).click();
  await p.getByRole('form').getByLabel('Son gün').waitFor();
  await p.keyboard.press('Escape');
  await dugme(p, 'Odaklan, Yük testinin raporunu yaz').first().click();
  await p.locator('.closer').getByText('Yük testinin raporunu yaz').first().waitFor();
});

await dene('bugün biten iş Bugün’ün başındadır, başka gün seçilince o günün adı yazar, elle dizilen sıra yenilenince bozulmaz', async ({ p }) => {
  const adlar = (id: 'late' | 'day' | 'pool') => grup(p, id).locator('.taskcopy').evaluateAll((l) => l.map((x) => x.querySelector('.namebtn span, .plain')!.textContent!.trim()));
  assert.deepEqual([await adlar('late'), await adlar('day'), await adlar('pool')], [
    ['CAN hata kaydını incele'], ['Eda ile şemayı incele', '40 A sınırını doğrula', 'Batarya toplantısı', 'Tasarım incelemesi'], ['Test raporunu tamamla', 'Kablo listesini paylaş', 'Telemetri kayıtlarını ayır'],
  ]);
  assert.match(await satir(p, 'CAN hata kaydını').locator('.lineinfo').innerText(), /^2 gün gecikti\s*#142$/);
  assert.match(await satir(p, '40 A sınırını').locator('.lineinfo').innerText(), /^Son gün bugün\s*#205$/);
  // Son günü bugün olan işin kaldırılacak bir günü yoktur.
  assert.equal(await dugme(satir(p, '40 A sınırını'), /Hafta listesine bırak|Bugüne al/).count(), 0);

  await satir(p, 'Telemetri kayıtlarını').locator('.namebtn').focus();
  await p.keyboard.press('Alt+ArrowUp');
  await olana(async () => (await adlar('pool'))[1] === 'Telemetri kayıtlarını ayır', 'iş yukarı taşındı');
  await p.keyboard.press('Alt+ArrowUp');
  const DIZILI = ['Telemetri kayıtlarını ayır', 'Test raporunu tamamla', 'Kablo listesini paylaş'];
  await olana(async () => JSON.stringify(await adlar('pool')) === JSON.stringify(DIZILI), 'esnek iş en üste alındı');
  await dugme(p, 'GitLab').click();
  await dugme(p, 'Yenile').click();
  await dugme(p, 'Planım').click();
  await dugme(p, '26 Aralık Cumartesi').click();
  assert.deepEqual([await grup(p, 'day').locator('h3').innerText().then((x) => x.replace(/\s+/g, ' ')), await adlar('day')], ['Cumartesi 2', ['Kablo listesini paylaş', 'Test sonuçları']]);
  await dugme(p, '24 Aralık Perşembe').click();
  assert.deepEqual(await adlar('pool'), DIZILI);
});

await dene('süre formunda günün toplamı ve kaydedince ne olacağı yazar, Planım’da ayrı bir Günlük kartı yoktur', async (u) => {
  const { p } = u;
  await u.run({ type: 'work.day', day: BUGUN, kind: 'work', start: 510, end: 1110, rest: 60 });
  await u.run({ type: 'work.add', day: BUGUN, title: 'Sabahki iş', minutes: 240 });
  assert.equal(await p.locator('.daylog').count(), 0);
  await dugme(p, 'Süre yaz, 40 A sınırını doğrula').click();
  const ozet = p.locator('.logform .daylog');
  assert.match((await ozet.innerText()).replace(/\s+/g, ' '), /^24 Aralık 4 sa \/ 9 sa 5 sa eksik$/);
  await p.locator('.logform').getByLabel('Harcanan süre').fill('2');
  await ozet.getByText('Şu an 4 sa · Kaydedince 6 sa').waitFor();
  assert.ok(await icinde(p.locator('.logform'), '.fitlist'), 'form kartın içindedir');
});

await dene('hafta başlığının yanında aralık ve günün özeti durur, özet bir kez yazar', async ({ p }) => {
  assert.match((await p.locator('.weektitle').innerText()).replace(/\s+/g, ' '), /^Bu hafta 21 – 27 Aralık Şema hazır\. Sırada 40 A sınırının doğrulanması var\.$/);
  assert.equal(await p.getByText('Şema hazır. Sırada').count(), 1);
  const [baslik, ozet, cizim] = await Promise.all(['.weektitle h1', '.dayline', '.ribbon .drawing'].map(async (s) => (await p.locator(s).boundingBox())!));
  assert.ok(ozet!.x > baslik!.x + baslik!.width && ozet!.x + ozet!.width <= cizim!.x + 24, 'özet başlık ile çizimin arasındadır');
  await dugme(p, 'Sonraki hafta').click();
  assert.equal(await p.locator('.dayline').count(), 0, 'özet yalnız içinde bulunulan haftanındır');
});

await dene('iki sütun altta aynı hizada biter, dar pencerede alt alta gelir, hiçbir boyda yana taşmaz', async ({ app, p }) => {
  const olc = () => p.evaluate(() => {
    const k = (s: string) => document.querySelector(s)!.getBoundingClientRect(), scroll = document.querySelector<HTMLElement>('.scroll')!;
    const tasan = [...document.querySelectorAll<HTMLElement>('.weekview button, .weekview input')].filter((x) => x.offsetWidth && !x.closest('.cut') && (x.getBoundingClientRect().right > innerWidth + 1 || x.getBoundingClientRect().left < -1)).map((x) => x.ariaLabel ?? x.textContent);
    return { sol: k('.weekwork'), kartlar: k('.shelf').bottom, sag: k('.mycard'), ajanda: k('.agenda'), yana: scroll.scrollWidth - scroll.offsetWidth, tasan };
  });
  for (const [en, boy] of [[1445, 815], [1536, 864], [1920, 1080], [1100, 760]] as const) {
    await boyut(app, en, boy);
    await otur(p);
    const x = await olc(), oran = x.sol.width / (x.sol.width + x.sag.width);
    assert.ok(Math.abs(x.kartlar - x.sag.bottom) < 2, `${en}×${boy}: ${x.kartlar} / ${x.sag.bottom}`);
    assert.ok(oran > 0.58 && oran < 0.66, `${en}×${boy}: sol sütun %${Math.round(oran * 100)}`);
    assert.deepEqual([x.yana, x.tasan], [0, []], `${en}×${boy}`);
  }
  for (const en of [700, 480, 375]) {
    await boyut(app, en, 812);
    await otur(p);
    const x = await olc();
    assert.ok(x.ajanda.top > x.sol.bottom - 1 && x.sag.top >= x.ajanda.bottom - 1, `${en}: alt alta`);
    assert.deepEqual([x.yana, x.tasan], [0, []], `${en}`);
  }
  // Büyütülmüş yazıda da taşmaz.
  await boyut(app, 1445, 815);
  await cagir(p, 'settings', { textSize: 160 });
  await otur(p);
  const x = await olc();
  assert.deepEqual([x.yana, x.tasan], [0, []], 'büyük yazı');
});

await dene('GitLab bağlı değilken, işi yokken ve sunucuya ulaşılamazken kart nedenini söyler, eski bilgi saatiyle durur', async (u) => {
  await kart(u.p).getByText('GitLab bağlanınca sana atanan açık işler burada durur.').waitFor();
  assert.equal(await etiketliler(u.p).count(), 0);
  await dugme(kart(u.p), 'GitLab’ı bağla').click();
  await u.p.getByLabel('İş listesinin adresi').waitFor();

  // Bağlandı ama ona ait iş yok.
  git.isler = git.isler.filter((i) => ![142, 205, 212, 233, 241, 271, 288, 318].includes(i.iid as number));
  await baglan(u.p);
  await kart(u.p).locator('[data-issue="305"]').waitFor();
  assert.deepEqual(await isleri(u.p), ['#301 Batarya 21 Ara', '#305 Sensör Kartı 6 Oca']);
  await etiketliler(u.p).uncheck();
  await kart(u.p).getByText('Sana atanan açık iş yok. Etiketlendiğin işler kutuyu işaretleyince görünür.').waitFor();
  assert.deepEqual(await sayilari(u.p), ['0', '']);
  await etiketliler(u.p).check();

  // Yorumlar okunamayınca eksik olduğu yazar, liste boş sanılmaz.
  git.araya = (yol, yanit) => yol.includes('/notes') && !!yanit.writeHead(500, { 'content-type': 'application/json' }).end('{}');
  for (const i of git.isler) if (i.iid === 305) i.updated_at = '2026-12-24T06:30:00Z';
  await dugme(u.p, 'GitLab').click();
  await dugme(u.p, 'Yenile').click();
  await dugme(u.p, 'Planım').click();
  await kart(u.p).getByText('1 işin yorumları okunamadı, etiketlendiğin işler eksik olabilir.').waitFor();

  // Bağlantı yokken açılan program son bilgiyi gösterir, Planım’ın geri kalanı çalışır.
  git.araya = (_, yanit) => { yanit.destroy(); return true; };
  await u.yeniden({ saat: `${BUGUN}T10:15:05` });
  await kart(u.p).getByText(/Görünen bilgi .* okumasından\./).waitFor();
  assert.ok((await isleri(u.p)).includes('#301 Batarya 21 Ara'));
  await dugme(u.p, 'Hızlı ekle').click();
  await u.p.getByRole('form', { name: 'Hızlı ekle' }).getByLabel('Başlık', { exact: true }).fill('Çevrimdışı eklenen iş');
  await u.p.keyboard.press('Enter');
  await satir(u.p, 'Çevrimdışı eklenen iş').waitFor();
  git.araya = null;
}, { bagli: false, isler: [...isler(), ornekIs(330, 'Eda’nın işi', '2026-12-01', '2026-12-24', [eda])] });

await git.kapat();
await model.kapat();
