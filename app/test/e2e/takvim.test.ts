// Takvim’in ay ve hafta görünümü: toplantılar, görevlerin son günleri ve GitLab teslimleri. Sahte GitLab’a bağlı dolu haftada, gerçek pencerede.
import assert from 'node:assert/strict';
import type { Locator, Page } from 'playwright-core';
import { olana } from '../bekle.ts';
import { acilanlar, boyut, cagir, dugme, kayitlar, otur } from './yardim.ts';
import { baglan, BUGUN, dene, git, model } from './uc-ekran-yardim.ts';

const takvim = async (p: Page) => { await dugme(p, 'Takvim').first().click(); await p.locator('.month, .calendar').first().waitFor(); };
const baslik = (p: Page) => p.locator('.calhead h1').innerText();
const hucre = (p: Page, gun: string) => p.locator('.monthday', { has: dugme(p, gun) });
const temizle = (x: string | null) => (x ?? '').replace(/\s+/g, ' ').trim();
/** Hücredeki toplantılar ya da teslimler: yazıları ve sığmayanların sayısı. */
const seritler = async (kap: Locator, teslim: boolean) => (await kap.locator(teslim ? '.calbar[data-tone]' : '.calbar:not([data-tone])').allTextContents()).map(temizle);
/** Şeritlerin gösterdiği ile “+N” dediği toplam. */
const toplam = (x: string[]) => x.reduce((n, y) => n + 1 + Number(/\+(\d+)$/.exec(y)?.[1] ?? 0), 0);
const panel = (p: Page, ad: string) => p.getByRole('region', { name: ad, exact: true });
/** Paneldeki teslimler: adı, projesi ve günü. */
const teslimler = async (kap: Locator) => (await kap.locator('.duerow').evaluateAll((l) => l.map((x) => ['.dueopen', '.tag, .duekind', '.time'].map((s) => x.querySelector(s)?.textContent?.trim()).filter(Boolean).join(' · '))));
/** Sayfadan yana taşan düğmeler ile yatay kaydırma. */
const tasma = (p: Page) => p.evaluate(() => {
  const s = document.querySelector<HTMLElement>('.scroll')!, disarida = [...document.querySelectorAll<HTMLElement>('.page button')].filter((x) => { const b = x.getBoundingClientRect(); return b.width && (b.right > innerWidth + 1 || b.left < -1); });
  return [s.scrollWidth - s.offsetWidth, disarida.map((x) => x.ariaLabel ?? x.textContent)];
});

const UZUN = '#142 · GENEL | CAN ve LIN Kayıtlarının Tek Dosyada Toplanması ve Eksik Kalan Mesajların Belirlenmesi · Motor ECU · 22 Ara';
/** Aylara yalnız GitLab işleri dağılır, görevler günlerinin altındadır. */
const ARALIK = [
  '#301 · Şarj kontrol yazılımının gözden geçirilmesi · Batarya · 21 Ara', UZUN,
  '#205 · BTR | Koruma Kartının Akım Sınırlarının Belirlenmesi ve Yük Altında Uzun Süre Doğrulanması · Batarya · 24 Ara',
  '#212 · Kalibrasyon · Sensör Kartı · 25 Ara',
  '#233 · GENEL | Ölçüm Kartının Sıcaklık Testlerinin Tamamlanması ve Sonuçların Raporlanması · Test Standı · 28 Ara', '#241 · TLM | Anten Bağlantılarının Saha Koşullarında Denenmesi ve Kayıtların İncelenmesi · Telemetri · 30 Ara',
];
const OCAK = ['#305 · Bağlantı şemasının güncellenmesi · Sensör Kartı · 6 Oca', '#318 · Ara sürüm hazırlığı · Motor ECU · 15 Oca'];
/** Bugünün altı: geciken görev kendi adıyla ve günüyle, sonra bugün bitenler. */
const BUGUNKU = ['CAN hata kaydını incele · 22 Ara', '#205 · BTR | Koruma Kartının Akım Sınırlarının Belirlenmesi ve Yük Altında Uzun Süre Doğrulanması', 'Eda ile şemayı incele'];

await dene('ay: GitLab işleri son gününe göre iki aya dağılır, geciken ve bugün biten görevler bugünün altındadır; tarihsiz ve bitmiş iş yoktur, bakmak kayıt yazmaz', async (u) => {
  const { p } = u, rev = async () => (await cagir<{ rev: number }>(p, 'boot')).rev, once = await kayitlar(p), ilk = await rev();
  await takvim(p);
  assert.equal(await baslik(p), 'Aralık 2026');
  // #142 ve #205 hem atanmış hem anılmıştır, #301 açıklamada, #305 yalnız bir yorumda anıyor. Aynı gün biten bağlı görevler ayrıca sayılmaz.
  assert.deepEqual([await teslimler(panel(p, 'Bu ayın teslimleri')), await teslimler(panel(p, 'Gelecek ayın teslimleri')), await teslimler(p.locator('.daypanel'))], [ARALIK, OCAK, BUGUNKU]);
  assert.deepEqual(await p.locator('.duepanel h2').allInnerTexts().then((x) => x.map(temizle)), [`Bu ayın teslimleri ${ARALIK.length}`, `Gelecek ayın teslimleri ${OCAK.length}`]);
  assert.doesNotMatch(await p.locator('main').innerText(), /#271|#288|#320/, 'tarihsiz ve tamamlanmış iş takvimde değildir');

  // GitLab işi ile yerel görev simgesinden ayrılır. Geciken, bugün biten ve ilerideki iş ayrı renktedir.
  const satirlari = await p.locator('.monthfoot .duerow').evaluateAll((l) => l.map((x) => ({
    gitlab: x.querySelector('.dueopen')!.textContent!.trim().startsWith('#'), simge: x.querySelector('svg')!.innerHTML, ton: x.getAttribute('data-tone')!, renk: getComputedStyle(x.querySelector('.dueopen span')!).color,
  })));
  const simgeler = [true, false].map((g) => new Set(satirlari.filter((x) => x.gitlab === g).map((x) => x.simge)));
  assert.deepEqual([simgeler.map((x) => x.size), new Set([...simgeler[0]!, ...simgeler[1]!]).size], [[1, 1], 2]);
  assert.deepEqual(satirlari.map((x) => x.ton), ['late', 'today', 'today', 'late', 'late', 'today', ...Array(5).fill('later')]);
  assert.equal(new Set(satirlari.map((x) => x.ton + x.renk)).size, 3, 'her tonun tek rengi vardır');
  assert.equal(new Set(satirlari.map((x) => x.renk)).size, 3);
  assert.equal(await panel(p, 'Bu ayın teslimleri').locator('.dueopen').nth(1).getAttribute('aria-label'), `${UZUN.replace(' · ', ' ').replace(' · 22 Ara', '')} · son günü 22 Aralık, 2 gün gecikti · görevin: CAN hata kaydını incele`);
  assert.deepEqual([await kayitlar(p), await rev()], [once, ilk]);
});

await dene('ay hücresi: toplantı ile teslime birlikte yer kalır, sığmayanlar gerçek sayısıyla yazar; gün seçilince ay yerinde kalır', async (u) => {
  const { app, p } = u;
  const GUNLER: Record<string, [number, number]> = {
    '21 Aralık Pazartesi': [1, 1], '22 Aralık Salı': [3, 1], '23 Aralık Çarşamba': [4, 0], '24 Aralık Perşembe': [2, 2], '25 Aralık Cuma': [0, 2], '26 Aralık Cumartesi': [1, 1], '27 Aralık Pazar': [0, 0], '28 Aralık Pazartesi': [0, 1],
  };
  await takvim(p);
  for (const [en, boy] of [[1445, 815], [1391, 784], [1920, 1080]] as const) {
    await boyut(app, en, boy);
    await otur(p);
    for (const [gun, [kac, son]] of Object.entries(GUNLER)) {
      const m = await seritler(hucre(p, gun), false), t = await seritler(hucre(p, gun), true);
      assert.deepEqual([toplam(m), toplam(t)], [kac, son], `${en}×${boy} ${gun}: ${m} / ${t}`);
      assert.ok((!kac || m.length) && (!son || t.length), `${en}×${boy} ${gun}: ikisi de görünür`);
    }
    // Şeritler hücrenin içinde kalır.
    assert.ok(await p.locator('.monthday .calbar').evaluateAll((l) => l.every((x) => x.getBoundingClientRect().bottom <= x.parentElement!.getBoundingClientRect().bottom + 0.5)), `${en}×${boy}`);
    assert.deepEqual(await tasma(p), [0, []], `${en}×${boy}`);
  }
  await boyut(app, 1391, 784);
  await otur(p);
  assert.equal((await seritler(hucre(p, '22 Aralık Salı'), false))[0], '09:00 Güç modülü +2');
  assert.equal((await seritler(hucre(p, '22 Aralık Salı'), true))[0], '#142 CAN ve LIN Kayıtlarının Tek Dosyada Toplanması ve Eksik Kalan Mesajların Belirlenmesi', 'baştaki kısa kod hücrede yer tutmaz');

  // Açılışta bugün seçilidir. Güne ya da “+N”e basınca yalnız panel değişir.
  const secili = async () => [await baslik(p), await p.locator('.monthday.on .daynum').innerText(), await p.locator('.daypanel h2').innerText(), await p.locator('.daypanel .event').count(), await p.locator('.daypanel .duerow').count()];
  assert.deepEqual(await secili(), ['Aralık 2026', '24', '24 Aralık Perşembe', 2, 3]);
  await dugme(hucre(p, '22 Aralık Salı'), '2 toplantı daha').click();
  assert.deepEqual(await secili(), ['Aralık 2026', '22', '22 Aralık Salı', 3, 1]);
  assert.deepEqual((await p.locator('.daypanel .slot').allInnerTexts()).map(temizle), ['09:00 Güç modülü', '11:00 Kablo demeti', '13:00 Montaj'], 'toplantılar saatleriyle');
  await dugme(p, '23 Aralık Çarşamba').click();
  assert.deepEqual(await secili(), ['Aralık 2026', '23', '23 Aralık Çarşamba', 4, 0]);
  await dugme(p, '27 Aralık Pazar').click();
  assert.deepEqual((await secili()).slice(1), ['27', '27 Aralık Pazar', 0, 0]);

  // Hücreden toplantı eklenir, kayıt açılır. GitLab işi tarayıcıda, görev kendi listesinde açılır.
  await hucre(p, '29 Aralık Salı').hover();
  await dugme(p, '29 Aralık toplantı ekle').click();
  await p.getByLabel('Başlık', { exact: true }).fill('Ay sonu değerlendirmesi');
  await p.keyboard.press('Enter');
  await hucre(p, '29 Aralık Salı').getByText('Ay sonu değerlendirmesi').waitFor();
  await hucre(p, '26 Aralık Cumartesi').getByText('Test sonuçları').click();
  await p.getByRole('heading', { name: 'Test sonuçları' }).waitFor();
  await p.keyboard.press('Escape');
  await hucre(p, '28 Aralık Pazartesi').locator('.calbar[data-tone] .chip').click();
  await olana(async () => (await acilanlar(u)).length === 1, 'iş açıldı');
  assert.deepEqual(await acilanlar(u), [`${git.url}/ekip/isler/-/issues/233`]);
  await hucre(p, '26 Aralık Cumartesi').getByText('Kablo listesini paylaş').click();
  await p.locator('main [data-flash]', { hasText: 'Kablo listesini paylaş' }).first().waitFor();
});

await dene('aynı işin aynı günkü teslimi bir kez sayılır, bağlı görevlere ulaşılır; başka gün biten görev kendi gününde durur', async (u) => {
  const { p } = u, bag = Object.values((await kayitlar(p)).tasks).find((t) => t.link?.iid === 142)!.link!, is233 = { ...bag, iid: 233, url: bag.url.replace(/142$/, '233'), due: '2026-12-28' };
  await takvim(p);
  const ay = panel(p, 'Bu ayın teslimleri'), bayrak = (gorevler: string) => ay.getByRole('button', { name: `Görevini göster, ${gorevler}` });
  assert.equal(await ay.getByText('CAN hata kaydını incele').count(), 0);
  await bayrak('CAN hata kaydını incele').click();
  await p.locator('main [data-flash]', { hasText: 'CAN hata kaydını incele' }).waitFor();

  for (const [title, due] of [['Sıcaklık sensörünü bağla', '2026-12-28'], ['Sıcaklık raporunu yaz', null], ['Fırını ayır', '2026-12-15']] as const) await u.run({ type: 'task.add', title, projectId: u.proje['Test Standı']!, due, link: is233 });
  await takvim(p);
  assert.deepEqual(await teslimler(ay), ARALIK, 'görev ayın listesine girmez');
  assert.deepEqual(await teslimler(p.locator('.daypanel')), ['Fırını ayır · 15 Ara', ...BUGUNKU], 'geciken görev bugünün altındadır');
  assert.deepEqual([await seritler(hucre(p, '15 Aralık Salı'), true), toplam(await seritler(hucre(p, '28 Aralık Pazartesi'), true))], [['Fırını ayır'], 1]);
  // İşin iki görevi var: hangisi olduğu sorulur.
  await ay.locator('.duerow', { hasText: '#233' }).locator('.duetask').click();
  await p.getByRole('menuitem', { name: 'Sıcaklık raporunu yaz' }).click();
  await p.locator('main [data-flash]', { hasText: 'Sıcaklık raporunu yaz' }).waitFor();
});

await dene('ay geçişi: aralıktan ocağa, boş aya ve altı satırlı aya; üç panel birlikte değişir', async ({ p }) => {
  await takvim(p);
  const basliklar = async () => [await baslik(p), await p.locator('.daypanel h2').innerText(), ...(await p.locator('.duepanel h2').allInnerTexts()).map(temizle)];
  const olc = () => p.locator('.month').evaluate((x) => { const g = [...x.querySelectorAll('.monthday')].map((y) => y.getBoundingClientRect()); return [g.length, new Set(g.map((y) => Math.round(y.height))).size, g[0]!.height >= 60, Math.max(...g.map((y) => y.bottom)) <= x.getBoundingClientRect().bottom + 1]; });
  await dugme(p, 'Sonraki ay').click();
  assert.deepEqual(await basliklar(), ['Ocak 2027', '24 Ocak Pazar', 'Ocak ayının teslimleri 2', 'Şubat ayının teslimleri 0']);
  assert.deepEqual([await teslimler(panel(p, 'Ocak ayının teslimleri')), await panel(p, 'Şubat ayının teslimleri').locator('.none').innerText()], [OCAK, 'Şubat ayında teslimi olan issue yok.']);
  assert.deepEqual(await olc(), [35, 1, true, true]);
  for (let i = 0; i < 2; i++) await dugme(p, 'Önceki ay').click();
  assert.deepEqual(await basliklar(), ['Kasım 2026', '24 Kasım Salı', 'Kasım ayının teslimleri 0', `Aralık ayının teslimleri ${ARALIK.length}`]);
  assert.deepEqual([await panel(p, 'Kasım ayının teslimleri').locator('.none').innerText(), (await teslimler(panel(p, 'Aralık ayının teslimleri'))).length], ['Kasım ayında teslimi olan issue yok.', ARALIK.length], 'boş ayda sonraki ayın teslimleri erişilebilir');
  for (let i = 0; i < 3; i++) await dugme(p, 'Önceki ay').click();
  // Ağustos 2026 cumartesi başlar, 31 gündür.
  assert.equal(await baslik(p), 'Ağustos 2026');
  assert.deepEqual(await olc(), [42, 1, true, true]);
  assert.deepEqual([await p.locator('.monthday.out').count(), (await dugme(p, '31 Ağustos Pazartesi').innerText()).trim()], [11, '31']);
  await dugme(p, 'Bugün').click();
  assert.equal(await baslik(p), 'Aralık 2026');
});

await dene('hafta: teslimler saatlerin üstünde kadar yer kaplar, kalabalıkta kısalır ve açılır, saatler kaymaz; boşken yer ayrılmaz', async (u) => {
  const { p } = u, alan = p.locator('.weekdues');
  await takvim(p);
  await dugme(p, 'Hafta').click();
  /** Toplantının başı ile saat yazısı arasındaki fark. Teslimler ne kadar yer kaplarsa kaplasın aynı kalır. */
  const kayma = async () => {
    const [olay, saat] = await Promise.all([p.locator('.calendar .event', { hasText: 'Batarya toplantısı' }).boundingBox(), p.locator('.calendar .hours .time', { hasText: '10:00' }).boundingBox()]);
    return Math.round(olay!.y - (saat!.y + saat!.height / 2));
  };
  const gunun = (i: number) => alan.locator(':scope > div').nth(i), boy = async () => (await alan.boundingBox())!.height;
  assert.deepEqual(await Promise.all([0, 1, 2, 3, 4, 5, 6].map((i) => gunun(i).locator('.chip').count())), [1, 1, 0, 2, 2, 1, 0]);
  const once = await kayma(), az = await boy();
  assert.ok(az < 60, `iki satırlık teslim ${az} piksel`);
  const saatler = await p.locator('.calendar .hours .time').allTextContents();

  for (let i = 0; i < 14; i++) await u.run({ type: 'task.add', title: `Yoğun iş ${i + 1}`, projectId: null, due: BUGUN });
  await gunun(3).getByText(/teslim daha$/).waitFor();
  const kalan = Number(/\d+/.exec(await gunun(3).locator('.link').innerText())![0]), gorunen = await gunun(3).locator('.chip').count(), saat = await p.getByRole('button', { name: '24 Aralık 16:00 toplantı ekle' }).boundingBox();
  assert.equal(gorunen + kalan, 16, `${gorunen} görünür, ${kalan} kalan`);
  assert.ok(await boy() <= Math.max(5 * 21, 4 * 64) + 10 && (await boy()) > az, `kapalı alan ${await boy()} piksel, bir saat ${saat!.height}`);
  assert.deepEqual([await kayma(), await p.locator('.calendar .hours .time').allTextContents()], [once, saatler], 'saatler yerinde');
  await gunun(3).locator('.link').click();
  assert.deepEqual([await gunun(3).locator('.chip').count(), await gunun(3).locator('.link').innerText()], [16, 'Daha az']);
  await otur(p);
  assert.equal(await kayma(), once, 'açılınca da');
  await gunun(3).locator('.link').click();
  assert.equal(await gunun(3).locator('.chip').count(), gorunen);

  // Teslimi olmayan haftada alan yoktur.
  for (let i = 0; i < 6; i++) await dugme(p, 'Sonraki hafta').click();
  assert.deepEqual([await alan.count(), await p.locator('.calendar .hours').count()], [0, 1]);
});

await dene('dar pencerede ve büyük yazıda paneller alt alta gelir, hiçbir düğme taşmaz', async ({ app, p }) => {
  await takvim(p);
  const kutular = () => p.locator('.monthfoot > section').evaluateAll((l) => l.map((x) => x.getBoundingClientRect()).map((b) => [Math.round(b.left), Math.round(b.top), Math.round(b.width)]));
  const genis = await kutular();
  assert.ok(genis.every((x) => x[1] === genis[0]![1]) && Math.abs(genis[1]![2]! / genis[0]![2]! - 42 / 29) < 0.05, `yan yana, 29 / 42 / 29: ${JSON.stringify(genis)}`);
  for (const en of [900, 700, 480, 375]) {
    await boyut(app, en, 812);
    await otur(p);
    assert.deepEqual(await tasma(p), [0, []], `${en} ay`);
    const [gun, bu, gelecek] = await kutular();
    if (en <= 700) assert.ok(gun![0] === bu![0] && bu![1]! > gun![1]! && gelecek![1]! > bu![1]!, `${en}: alt alta`);
    assert.equal((await teslimler(panel(p, 'Bu ayın teslimleri'))).length, ARALIK.length);
    await dugme(p, 'Hafta').click();
    await otur(p);
    assert.deepEqual(await tasma(p), [0, []], `${en} hafta`);
    if (en <= 480) {
      // Dar pencerede hafta liste olur, teslimler yine oradadır.
      const liste = p.getByRole('region', { name: 'Haftanın teslimleri' });
      assert.equal(await liste.locator('.duerow').count(), 6);
      await dugme(liste, '1 teslim daha').click();
      assert.equal(await liste.locator('.duerow').count(), 7);
      await dugme(liste, 'Daha az').click();
    }
    await dugme(p, 'Ay').click();
  }
  await boyut(app, 1445, 815);
  for (const textSize of [125, 160, 250]) {
    await cagir(p, 'settings', { textSize });
    await otur(p);
    assert.deepEqual(await tasma(p), [0, []], `yazı %${textSize}`);
  }
});

await dene('sunucuya ulaşılamazken son bilgi saatiyle durur, bağlantı kesilince yalnız kendi görevleri kalır', async (u) => {
  await takvim(u.p);
  assert.equal(await u.p.locator('.mynote').count(), 0, 'her şey okunduysa uyarı yoktur');
  git.araya = (_, yanit) => { yanit.destroy(); return true; };
  await u.yeniden({ saat: `${BUGUN}T10:15:05` });
  await takvim(u.p);
  await panel(u.p, 'Bu ayın teslimleri').getByText(/Görünen bilgi .* okumasından\./).waitFor();
  assert.deepEqual(await teslimler(panel(u.p, 'Bu ayın teslimleri')), ARALIK);
  git.araya = null;

  await cagir(u.p, 'leaveGitLab');
  await panel(u.p, 'Bu ayın teslimleri').getByText('GitLab bağlanınca sana atanan açık işler son günlerine göre burada durur.').waitFor();
  assert.deepEqual([await teslimler(panel(u.p, 'Bu ayın teslimleri')), (await teslimler(u.p.locator('.daypanel'))).sort()], [[], ['40 A sınırını doğrula', 'CAN hata kaydını incele · 22 Ara', 'Eda ile şemayı incele']]);
  assert.deepEqual(await u.p.locator('.month .calbar[data-tone] .chip').allTextContents().then((x) => x.filter((y) => y.includes('#'))), [], 'hücrelerde de yalnız görevler kalır');
  assert.equal(await u.p.locator('.mynote').count(), 0);
  await baglan(u.p);
  await takvim(u.p);
  await olana(async () => (await teslimler(panel(u.p, 'Bu ayın teslimleri'))).length > 0, 'işler okundu');
  assert.deepEqual(await teslimler(panel(u.p, 'Bu ayın teslimleri')), ARALIK, 'yeniden bağlanınca döner');
});

await git.kapat();
await model.kapat();
