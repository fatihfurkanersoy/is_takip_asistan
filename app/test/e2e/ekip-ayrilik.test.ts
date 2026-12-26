// K31: ekibin işleri kişisel önerilere karışmaz. Kullanıcının yapabileceği her şey gerçek pencerede yapılır, kayıtlar öncesi ve sonrasıyla karşılaştırılır.
import assert from 'node:assert/strict';
import type { Page } from 'playwright-core';
import { olana } from '../bekle.ts';
import { ahmet, deniz, eda, ornekIs, osman } from '../ekip-ornek.ts';
import { ANAHTAR, ekipIsi } from '../sahte-gitlab.ts';
import { dugme, grup, kayitlar, komut, satir } from './yardim.ts';
import { ayrinti, baglan, cek, cizelge, cubuk, dene, git, herkes, liste, okundu, sayilar, sec, sekme, yenile, yeniden } from './ekip-yardim.ts';

/** Kullanıcıya atanmamış, onu geçerli biçimde etiketlememiş işler. */
const BASKASININ = [49, 42, 71, 75, 67];
const oneri = (p: Page) => p.locator('.offer');

/** Kişisel GitLab bilgisinin durduğu ve göründüğü her yer. `gunlukte`, günlükteki aramanın bir şey yazılmadan gösterdikleridir. */
async function kisisel(p: Page) {
  await dugme(p, 'Planım').click();
  for (const ad of [/geçilen öneri/, /öneri daha$/]) if (await dugme(p, ad).and(p.locator('[aria-expanded=false]')).isVisible()) await dugme(p, ad).click();
  const plan = await p.locator('main').innerText(), sayi = await grup(p, 'offers' as 'pool').locator('h3').innerText();
  await dugme(p, 'Hızlı ekle').click();
  await p.getByRole('combobox', { name: 'GitLab işi', exact: true }).click();
  await p.locator('.issuecell .find').first().waitFor();
  const gorevde = await p.locator('.issuecell .find').evaluateAll((l) => l.map((x) => `${x.querySelector('b')!.textContent} ${x.querySelector('.findname')!.textContent}`));
  await p.keyboard.press('Escape');
  await p.keyboard.press('Escape');
  await dugme(p, 'Çalışma Günlüğü').click();
  await p.locator('.addwork').first().click();
  await dugme(p.locator('.workadd'), 'GitLab işi').click();
  await p.locator('.workadd .find').first().waitFor();
  const gunlukte = await p.locator('.workadd .find').evaluateAll((l) => l.map((x) => `${x.querySelector('b')!.textContent} ${x.querySelector('.findname')!.textContent}`));
  await p.keyboard.press('Escape');
  await dugme(p, 'Ayarlar').click();
  const sorular = await p.locator('.panel', { hasText: 'GitLab' }).locator('b,small,p').allInnerTexts();
  return { durum: await kayitlar(p), plan, sayi, gorevde, gunlukte, sorular: sorular.filter((x) => /hangi proje|ad olmayan|iş:/.test(x)) };
}
const surum = (p: Page) => p.evaluate(async () => (await (window as any).asistan.call('boot')).value.rev as number);

await dene('ekipte gezinmek önerileri, geçilenleri, görev bağlarını ve sayıları değiştirmez', async (u) => {
  const { p } = u;
  for (const iid of [90, 91, 92]) git.isler.push(ekipIsi(git, ornekIs(iid, `Kişisel iş ${iid}`, '2026-12-14', '2027-01-15', [deniz])));
  // Öneriler son değişikliğe göre dizilir, her birinin saati ayrıdır.
  git.isler.forEach((i, n) => (i.updated_at = `2026-12-23T05:${String(10 + n)}:00Z`));
  // Ahmet’in 49 numaralı işiyle aynı adı taşıyan, hiçbir yere bağlanmamış kişisel görev.
  await komut(p, { type: 'task.add', title: 'Besleme kontrolü', projectId: null });
  await baglan(p);
  await dugme(p, 'Planım').click();
  await dugme(p, 'Haftaya ekle, Kişisel iş 92').click();
  await satir(p, 'Kişisel iş 92').and(p.locator(':not(.offer)')).waitFor();
  await dugme(p, 'Öneriyi geç, Kişisel iş 91').click();
  await dugme(p, '1 geçilen öneri').waitFor();

  // Ekibin işleri arkada okunur, sekme açılmadan da günlükteki aramaya Deniz’in etiketlendiği işler girer.
  const aramada = () => p.evaluate(async () => (await (window as any).asistan.call('findIssues', '', 'local')).value.issues.map((i: any) => i.iid) as number[]);
  await olana(async () => (await aramada()).includes(56), 'ekibin işleri okundu');
  const once = await kisisel(p), rev = await surum(p);
  const kimlikler = Object.values(once.durum.suggestions).map((x) => [x.id, x.state]).sort();
  assert.deepEqual(kimlikler, [['gl:is:ekip/isler#1', 'open'], ['gl:is:ekip/isler#47', 'open'], ['gl:is:ekip/isler#52', 'open'], ['gl:is:ekip/isler#90', 'open'], ['gl:is:ekip/isler#91', 'skipped'], ['gl:is:ekip/isler#92', 'taken']]);
  assert.equal(once.sayi.replace(/\s+/g, ' '), 'Öneriler 4');
  assert.equal(once.gunlukte.length, 8, 'göreve bağlanan ve etiketlenenler de, en çok sekiz satır');
  assert.deepEqual(once.gorevde, once.gunlukte, 'görev formunda da aynı arama');
  assert.ok(once.gunlukte.includes('#61 Not düzeni') && once.gunlukte.includes('#56 Paket kaybı'), 'açıklamada ve yalnız yorumda etiketlendiği');

  // Bütün ekip, sonra yalnız Ahmet, onun işinin ayrıntısı, liste, yenileme ve tarihsizler.
  await sekme(p);
  await dugme(p, 'Bana özel').click();
  assert.equal(await sayilar(p), '13 farklı iş 2 geciken');
  await sec(p, 'Ahmet');
  assert.deepEqual(await cizelge(p), [['Ahmet', '3 iş, 1 geciken', '#47@ #49 #2@']]);
  await cubuk(p, 49).click();
  await ayrinti(p).getByRole('heading', { name: 'Besleme kontrolü' }).waitFor();
  await p.keyboard.press('Escape');
  await dugme(p, 'Tüm işler').click();
  await dugme(p, '#49 Besleme kontrolü').click();
  await ayrinti(p).locator('.gl-one', { hasText: '@ahmet' }).waitFor();
  await p.keyboard.press('Escape');
  await yenile(p);
  await p.getByLabel('Tarihsizleri göster').check();
  await herkes(p);
  assert.equal(await liste(p), '#47 #71 #38 #52 #49 #2 #75 #1 #56 #42 #90 #91 #92 #61 #67');
  for (const iid of BASKASININ) await p.locator(`[data-iid="${iid}"]`).waitFor();
  await cek(p, 'ekip-liste');
  // Görünümün tercihleri de kişisel yerlere dokunmaz.
  await dugme(p, 'Filtreler').click();
  await p.getByLabel('Kişi sırası').selectOption('name');
  await p.getByLabel('@etiketlenenleri dahil et').uncheck();
  await p.keyboard.press('Escape');

  const sonra = await kisisel(p);
  assert.deepEqual(sonra, once, 'kayıtlar ve ekranlar aynı, günlükteki aramaya da başkasının işi eklenmez');
  assert.equal(await surum(p), rev, 'tek bir kayıt bile yazılmadı');

  // Yeniden açılınca kişisel okuma aynı yanıtı alır, ekip önbellekten gelir.
  await yeniden(u);
  await sekme(u.p);
  assert.equal(await sayilar(u.p), '15 iş 2 geciken', 'seçimler ve ekip duruyor');
  const acilinca = await kisisel(u.p);
  // Önbellekteki ekip işinin ne zaman değiştiği bilinmez. Günlükteki arama bu yüzden Deniz’e atananlarla başlar, sırası değişir.
  assert.deepEqual({ ...acilinca, gunlukte: sonra.gunlukte }, sonra, 'yeniden açılınca da aynı');
  assert.deepEqual(acilinca.gunlukte.map((x) => x.split(' ')[0]), ['#92', '#91', '#90', '#1', '#52', '#47', '#61', '#56']);
  for (const { durum, plan, gorevde, gunlukte, sorular } of [once, sonra, acilinca]) {
    const metin = JSON.stringify([durum.suggestions, durum.activities, gorevde, gunlukte, sorular]);
    for (const iid of BASKASININ) assert.ok(!new RegExp(`#${iid}\\b`).test(metin + plan), `#${iid} kişisel bir yerde görünmez`);
    for (const ad of ['Akım sınırı', 'Hata kayıtları', 'Sürüm incelemesi', 'Deneme planı']) assert.ok(!plan.includes(ad), ad);
    assert.deepEqual(Object.values(durum.tasks).filter((t) => t.title === 'Besleme kontrolü').map((t) => t.link), [null], 'aynı adlı görev bağlanmadı');
  }
  // Arama da yalnız kişisel kayıtlara bakar.
  await u.p.keyboard.press('Control+k');
  await u.p.keyboard.type('Akım sınırı');
  await u.p.getByText('Sonuç bulunamadı.').waitFor();
});

await dene('başkasına geçen iş önerilerden ve Bana özel’den düşer, ekipte yeni sahibinde kalır', async ({ p }) => {
  await baglan(p);
  await dugme(p, 'Planım').click();
  await dugme(p, 'Haftaya ekle, Ölçüm raporu').click();
  await satir(p, 'Ölçüm raporu').and(p.locator(':not(.offer)')).waitFor();
  await sekme(p);
  assert.deepEqual(await cizelge(p), [['Deniz Yılmaz Kara', '6 iş, 1 geciken', '#47 #38@ #52 #2@ #1 #56@']]);
  // İki iş el değiştirir: biri önerideydi, biri göreve dönüşmüştü. Açıklamalarında @deniz de kalmaz.
  for (const [iid, kime] of [[1, osman], [47, ahmet]] as const) Object.assign(git.isler.find((i) => i.iid === iid)!, { assignees: [kime], description: 'Devredildi.', updated_at: '2026-12-23T06:45:00Z' });
  await yenile(p);
  assert.deepEqual(await cizelge(p), [['Deniz Yılmaz Kara', '4 iş', '#38@ #52 #2@ #56@']]);
  await dugme(p, 'Planım').click();
  assert.deepEqual(await oneri(p).locator('.taskcopy > :first-child').allTextContents().then((l) => l.sort()), ['Kart doğrulama', 'Sunucu taslağı'], 'ekip okuması öneriyi kaldırmaz');
  const gorev = Object.values((await kayitlar(p)).tasks);

  await dugme(p, 'Ayarlar').click();
  await dugme(p, 'Şimdi oku').click();
  await dugme(p, 'Planım').click();
  await oneri(p).filter({ hasText: 'Sunucu taslağı' }).waitFor({ state: 'detached' });
  assert.deepEqual(await oneri(p).locator('.taskcopy > :first-child').allTextContents(), ['Kart doğrulama']);
  const kalan = Object.values((await kayitlar(p)).tasks);
  assert.deepEqual(kalan.map((t) => [t.id, t.title, t.link?.iid, t.doneAt]), gorev.map((t) => [t.id, t.title, t.link?.iid, t.doneAt]), 'daha önce eklenen görev ve bağı durur');
  await sekme(p);
  await herkes(p);
  assert.deepEqual((await cizelge(p)).map(([ad, , isler]) => [ad, isler]), [
    ['Deniz Yılmaz Kara', '#38@ #52 #2@ #56@'], ['Ahmet', '#47 #49 #2@'], ['Eda', '#71 #52@ #56'], ['Osman', '#2@ #1 #42'], ['Atanmamış', '#75'],
  ]);
});

await dene('atanmayan ve etiketlenmeyen kullanıcı: ekipte 120 iş, kendisinde hiç', async (u) => {
  const bak = async () => {
    await sekme(u.p);
    assert.deepEqual([await cizelge(u.p), await sayilar(u.p)], [[['Deniz Yılmaz Kara', '0 iş', '']], '0 iş']);
    await u.p.getByText('Görünen iş yok').waitFor();
    await dugme(u.p, 'Tüm işler').click();
    await u.p.getByRole('heading', { name: 'Sana ait açık iş yok' }).waitFor();
    await dugme(u.p, 'Ekip planı').click();
    await dugme(u.p, 'Bana özel').click();
    assert.equal(await sayilar(u.p), '120 farklı iş');
    await dugme(u.p, 'Tüm işler').click();
    assert.deepEqual([await sayilar(u.p), await u.p.locator('.gl-line:not(.heads)').count()], ['120 iş', 120]);
    await dugme(u.p, 'Ekip planı').click();
    await dugme(u.p, 'Bana özel').click();
    await dugme(u.p, 'Planım').click();
    await u.p.locator('.weekwork').waitFor();
    assert.deepEqual([await oneri(u.p).count(), await grup(u.p, 'offers' as 'pool').count(), Object.keys((await kayitlar(u.p)).suggestions).length], [0, 0, 0]);
  };
  await baglan(u.p);
  await bak();
  assert.ok(git.istekler.some((x) => /scope=all.*[?&]page=2/.test(x.yol)), 'ikinci sayfa da okundu');
  await yeniden(u);
  await bak();
}, { isler: Array.from({ length: 120 }, (_, i) => ornekIs(i + 1, `Ekip işi ${i + 1}`, '2026-12-01', '2027-01-10', [[ahmet, osman, eda][i % 3]!])) });

await dene('yalnız yorumda etiketlenen iş Bana özel’dedir, bakmak öneri üretmez', async ({ p }) => {
  await baglan(p);
  await sekme(p);
  await cubuk(p, 56).click();
  await ayrinti(p).getByText('Deniz Yılmaz Kara').waitFor();
  await p.keyboard.press('Escape');
  // Hem atanmış hem etiketlenmiş iş tek satırdır ve atanmış sayılır.
  assert.equal(await cubuk(p, 47).count(), 1);
  assert.equal(await cubuk(p, 47).locator('.gl-at').count(), 0);
  assert.deepEqual(Object.keys((await kayitlar(p)).suggestions).sort(), ['gl:is:ekip/isler#1', 'gl:is:ekip/isler#47', 'gl:is:ekip/isler#52']);
});

await dene('kimlik doğrulanamazsa kimse “Ben” değildir, Bana özel projeyi göstermez', async ({ p }) => {
  git.hesaplar = { [ANAHTAR]: null };
  // Kişisel istek de kime ait olduğunu bilmeden süzemez; sunucu yine yalnız atananları döndürür.
  git.araya = (yol, yanit) => yol.includes('scope=assigned_to_me') && !!yanit.writeHead(200, { 'content-type': 'application/json' }).end('[]');
  await baglan(p);
  await sekme(p);
  await p.getByRole('heading', { name: 'Sana ait açık iş yok' }).waitFor();
  await p.getByText('GitLab bu anahtarın kimin olduğunu söylemiyor.').waitFor();
  await herkes(p);
  assert.equal(await sayilar(p), '10 farklı iş 2 geciken');
  await dugme(p, /^Kişiler/).click();
  assert.equal(await p.locator('.gl-me').count(), 0);
  await p.keyboard.press('Escape');
  assert.deepEqual(Object.keys((await kayitlar(p)).suggestions), []);
});

await dene('yarıda kesilen ekip okuması tamammış gibi gösterilmez, önerilere dokunmaz', async ({ p }) => {
  // İkinci sayfaya gelince bağlantı kopar. Ekip bağlanır bağlanmaz arkada okunmaya başlar.
  git.araya = (yol, yanit) => {
    if (!yol.includes('scope=all')) return false;
    if (/[?&]page=1(&|$)/.test(yol)) return !!yanit.writeHead(200, { 'content-type': 'application/json', 'x-next-page': '2' }).end(JSON.stringify(git.isler.slice(0, 4)));
    yanit.destroy();
    return true;
  };
  await baglan(p);
  const once = await kayitlar(p);
  await dugme(p, 'GitLab').click();
  await p.getByRole('heading', { name: 'İşler okunamadı' }).waitFor();
  assert.deepEqual([await p.locator('.gl-group').count(), await p.locator('.gl-line').count()], [0, 0]);
  assert.deepEqual(await kayitlar(p), once);
  // Sekme açılınca başlayan okuma da kesilsin: sürerken bağlantı gelirse program kendisi toparlar, düğme kalmaz.
  await dugme(p, 'Yeniden dene').waitFor();
  git.araya = null;
  await dugme(p, 'Yeniden dene').click();
  await okundu(p);
  assert.equal(await sayilar(p), '6 iş 1 geciken');
  // Bir kez okunduktan sonraki kesintide son bilgi saatiyle durur.
  git.araya = (yol, yanit) => yol.includes('scope=all') && (yanit.destroy(), true);
  await dugme(p, 'Yenile').click();
  await p.locator('.gl-warnings').getByText('Görünen bilgi 09:50 okumasından.').waitFor();
  assert.equal(await sayilar(p), '6 iş 1 geciken');
  assert.deepEqual(await kayitlar(p), once);
  git.araya = null;
});

await dene('bağlantı kesilince ve başka hesapla bağlanınca önceki kişinin bilgisi kalmaz', async ({ p }) => {
  git.hesaplar['glpat-ahmet'] = ahmet;
  await baglan(p);
  await sekme(p);
  await sec(p, 'Osman', 'Eda');
  await dugme(p, 'Ayarlar').click();
  await dugme(p, 'Bağlantıyı kes').click();
  await p.getByText('Bağlantı kesildi').waitFor();
  await dugme(p, 'GitLab').click();
  await p.getByRole('heading', { name: 'GitLab bağlı değil' }).waitFor();
  assert.ok(!(await p.locator('main').innerText()).includes('Osman'));
  await dugme(p, 'GitLab ayarlarını aç').click();
  await baglan(p, 'glpat-ahmet');
  await sekme(p);
  assert.deepEqual(await cizelge(p), [['Ahmet', '3 iş, 1 geciken', '#47@ #49 #2@']], 'aynı numaralı işler artık Ahmet’e göre');
  await dugme(p, 'Planım').click();
  assert.deepEqual(await oneri(p).locator('.taskcopy > :first-child').allTextContents(), ['Besleme kontrolü'], 'öneriler de yalnız Ahmet’in');
});

await git.kapat();
