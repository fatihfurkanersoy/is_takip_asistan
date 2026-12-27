// Çalışma günlüğüne kayıt: Planım, Odak, proje satırı ve toplantı. Kabul tablosu Docs/Akislar.md içindedir.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Page } from 'playwright-core';
import { CARSAMBA, projesi } from '../core/calisma-ornek.ts';
import { ac, bitir, dugme, gunlukAc, gunun, kayitlar, komut, otur, satir, temiz, type Uygulama } from './yardim.ts';

const IS = 'Saha testine hazırlık', SALI = '2026-12-22', PAZARTESI = '2026-12-21';
/** 23 Aralık’ta 4 saat kayıtlı, 9 saat net. Görev henüz günlükte yok. */
const dene = (ad: string, govde: (u: Uygulama & { id: string; motor: string }) => Promise<void>) =>
  test(ad, async () => {
    const u = await gunlukAc({}, { ilki: false });
    try {
      const motor = projesi(await kayitlar(u.p), 'Motor ECU');
      const id = await komut(u.p, { type: 'task.add', title: IS, projectId: motor, day: CARSAMBA });
      await satir(u.p, IS).waitFor();
      await govde({ ...u, id, motor });
      await temiz(u);
    } finally {
      await u.kapat();
    }
  });
const form = (p: Page, ad = IS) => p.getByRole('form', { name: new RegExp(`, ${ad}$`) });
const sure = (p: Page) => form(p).getByLabel(/(Harcanan|Günlük toplam) süre/);
const tarih = (p: Page) => form(p).getByLabel('Çalışma tarihi');
const ozet = (p: Page, gun = '23 Aralık') => p.getByRole('group', { name: `${gun} günlüğü` });
const odaktaki = (p: Page) => p.evaluate(() => (document.activeElement as HTMLElement | null)?.ariaLabel ?? document.activeElement?.tagName);

await dene('halka yalnız formu açar, vazgeçince hiçbir kayıt değişmez, ad odağa gider', async ({ p }) => {
  const once = await kayitlar(p);
  for (const kapat of [() => p.keyboard.press('Escape'), () => dugme(p, `Vazgeç, ${IS}`).click(), () => dugme(p, `Tamamla, ${IS}`).click()]) {
    await dugme(p, `Tamamla, ${IS}`).click();
    await form(p).waitFor();
    // Süre baştan yazılmış gelmez, tarih bugündür.
    assert.deepEqual([await sure(p).inputValue(), await tarih(p).inputValue()], ['', CARSAMBA]);
    assert.equal(await p.locator('.logform').count(), 1);
    await p.keyboard.type('2');
    assert.equal(await sure(p).inputValue(), '2', 'imleç süre alanındadır, rakam ekran değiştirmez');
    await kapat();
    await form(p).waitFor({ state: 'detached' });
    await otur(p);
    assert.equal(await odaktaki(p), `Tamamla, ${IS}`);
  }
  assert.deepEqual(await kayitlar(p), once);
  await dugme(p, `Odaklan, ${IS}`).first().click();
  await p.locator('.closer').getByText(IS).first().waitFor();
});

await dene('bitir ve kaydet görevi ve süresini tek adımda yazar, geri al ikisini birlikte alır', async ({ p, id }) => {
  const once = await kayitlar(p);
  assert.equal(await ozet(p).count(), 0, 'gün özeti yalnız süre yazarken görünür');
  await dugme(p, `Tamamla, ${IS}`).click();
  await ozet(p).getByText('4 sa / 9 sa').waitFor();
  await ozet(p).getByText('5 sa eksik').waitFor();
  await sure(p).fill('2');
  await form(p).getByText('Çalışma günlüğüne eklenecek').waitFor();
  await ozet(p).getByText('Şu an 4 sa · Kaydedince 6 sa').waitFor();
  await ozet(p).getByText('3 sa eksik').waitFor();
  assert.deepEqual(await kayitlar(p), once, 'önizleme kayıt değildir');

  await dugme(p, 'Bitir ve kaydet').click();
  const bildirim = p.locator('.toast');
  await bildirim.getByText('23 Aralık günlüğüne 2 sa eklendi.').waitFor();
  await ozet(p).waitFor({ state: 'detached' });
  const sonra = await kayitlar(p), [yeni, ...eski] = gunun(sonra, CARSAMBA);
  assert.ok(sonra.tasks[id]!.doneAt);
  assert.deepEqual([yeni!.title, yeni!.minutes, yeni!.taskId, yeni!.markedAt, eski.length], [IS, 120, id, null, 2]);

  // Basmadan önce ne olacağı okunur. Bildirimin kendi cümlesi yinelenmez.
  const geri = bildirim.getByRole('button', { name: 'Geri al' }), etki = bildirim.getByRole('tooltip');
  assert.equal(await etki.isVisible(), false);
  await geri.hover();
  await etki.waitFor();
  assert.equal(await etki.innerText(), 'Görev yeniden açılacak. Günlükteki satırı kaldırılacak (2 saat).');
  await geri.click();
  await satir(p, IS).waitFor();
  assert.deepEqual(await kayitlar(p), once, 'görev de satır da eski hâlinde');
  await p.keyboard.press('Control+y');
  await satir(p, IS).waitFor({ state: 'detached' });
  assert.deepEqual(await kayitlar(p), sonra, 'yinele ikisini de geri getirir');
});

await dene('bildirimdeki düğme kaydı günlükteki yerinde gösterir', async ({ p, id }) => {
  await dugme(p, `Tamamla, ${IS}`).click();
  await tarih(p).selectOption('2026-12-15');
  await sure(p).fill('1:25');
  await p.keyboard.press('Enter');
  await dugme(p, 'Günlükte gör').click();
  await p.getByRole('heading', { name: 'Çalışma Günlüğü' }).waitFor();
  const yer = p.locator(`[data-work="${gunun(await kayitlar(p), '2026-12-15').find((e) => e.taskId === id)!.id}"]`);
  await p.waitForFunction((x) => { const r = x!.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }, await yer.elementHandle());
  assert.match((await yer.textContent())!, /^\s*1 sa 25 dk\s*Saha testine hazırlık/);
  assert.equal(await yer.getAttribute('data-flash'), 'true');
});

await dene('sadece bitir kayıt oluşturmaz, boş süreyle bitirilen iş süresiz yazılır', async ({ p, id, motor }) => {
  await bitir(p, IS);
  const s1 = await kayitlar(p);
  assert.ok(s1.tasks[id]!.doneAt);
  assert.equal(gunun(s1, CARSAMBA).length, 2);

  const ikinci = await komut(p, { type: 'task.add', title: 'Süresini bilmediğim iş', projectId: motor, day: CARSAMBA });
  await dugme(p, 'Tamamla, Süresini bilmediğim iş').click();
  await form(p, 'Süresini bilmediğim iş').getByText('Çalışma günlüğüne süresiz eklenecek').waitFor();
  // Çift tıklama aynı işi iki kez yazmaz.
  await dugme(p, 'Bitir ve kaydet').dblclick();
  await p.locator('.toast').getByText('23 Aralık günlüğüne süresiz eklendi.').waitFor();
  const s2 = await kayitlar(p);
  assert.ok(s2.tasks[ikinci]!.doneAt);
  assert.deepEqual(gunun(s2, CARSAMBA).filter((e) => e.taskId === ikinci).map((e) => [e.title, e.minutes]), [['Süresini bilmediğim iş', null]]);
  await p.locator('.toast').getByRole('button', { name: 'Günlükte gör' }).click();
  await p.locator(`[data-day="${CARSAMBA}"]`).getByText('1 süresiz').waitFor();
});

await dene('saat simgesi görevi bitirmeden yazar: aynı gün tek satır, ertesi gün ayrı satır', async ({ p, id }) => {
  const kaydet = async (gun: string, saat: string, bildirim: string) => {
    await dugme(p, `Süre yaz, ${IS}`).click();
    await tarih(p).selectOption(gun);
    await sure(p).fill(saat);
    await dugme(p, 'Süreyi kaydet').click();
    await p.locator('.toast').getByText(bildirim).waitFor();
  };
  const odak = (await kayitlar(p)).app.app!.focus;
  await kaydet(SALI, '3', '22 Aralık günlüğüne 3 sa eklendi.');

  // Aynı güne dönünce kayıtlı toplam gelir, kaydedince ne olacağı yazar.
  await dugme(p, `Süre yaz, ${IS}`).click();
  assert.equal(await sure(p).inputValue(), '', 'bugün için kayıt yok');
  await tarih(p).selectOption(SALI);
  await form(p).getByText('Günlük toplam süre').waitFor();
  assert.equal(await sure(p).inputValue(), '3h');
  await sure(p).fill('4');
  await form(p).getByText('Mevcut kayıt güncellenecek · 3 sa → 4 sa').waitFor();
  await ozet(p, '22 Aralık').getByText('Şu an 11 sa · Kaydedince 12 sa').waitFor();
  // Salının süresi pazartesiye taşınmaz, salıya dönünce kayıtlı süre gelir.
  await tarih(p).selectOption(PAZARTESI);
  assert.equal(await sure(p).inputValue(), '');
  await tarih(p).selectOption(SALI);
  assert.equal(await sure(p).inputValue(), '3h');
  // Kaydı olmayan günlerde yazılan süre taşınır. Süresi bilinen iş yoksa toplam sıfır diye gösterilmez.
  await tarih(p).selectOption(PAZARTESI);
  await sure(p).fill('2');
  await sure(p).press('Tab');
  await tarih(p).selectOption('2026-12-17');
  assert.equal(await sure(p).inputValue(), '2h');
  await ozet(p, '17 Aralık').getByText('Şu an kayıt yok · Kaydedince 2 sa').waitFor();
  // Form açıkken satır sürüklenmez.
  assert.equal(await satir(p, IS).getAttribute('draggable'), 'false');
  await p.keyboard.press('Escape');
  await form(p).waitFor({ state: 'detached' });
  assert.equal(await satir(p, IS).getAttribute('draggable'), 'true');

  await kaydet(SALI, '4', '22 Aralık kaydı güncellendi, 3 sa → 4 sa.');
  await kaydet(CARSAMBA, '2', '23 Aralık günlüğüne 2 sa eklendi.');
  await kaydet(SALI, '4', '22 Aralık kaydı aynı kaldı, 4 sa.');
  const s = await kayitlar(p);
  assert.deepEqual(Object.values(s.workEntries).filter((e) => e.taskId === id).map((e) => [e.day, e.minutes]).sort(), [[SALI, 240], [CARSAMBA, 120]]);
  assert.deepEqual([s.tasks[id]!.doneAt, s.app.app!.focus], [null, odak], 'görev açık, odak yerinde');
  assert.equal(await satir(p, IS).count(), 1);
});

await dene('eski ve yanlış tarihler, okunamayan süre', async ({ p, id }) => {
  const once = await kayitlar(p);
  await dugme(p, `Tamamla, ${IS}`).click();
  await tarih(p).selectOption({ label: 'Başka tarih…' });
  const elle = form(p).getByLabel('Başka tarih', { exact: true });
  for (const [gun, sorun] of [['2026-12-24', 'Gelecek bir güne çalışma yazılamaz.'], ['', 'Geçerli bir tarih seç.']] as const) {
    await elle.fill(gun);
    await dugme(p, 'Bitir ve kaydet').click();
    await form(p).getByText(sorun).waitFor();
  }
  await elle.fill('2025-12-31');
  for (const [yazilan, sorun] of [['-1', 'Süre eksi olamaz.'], ['2.30', 'iki türlü okunuyor'], ['1h75m', 'Dakika 0 ile 59 arasında olmalı.'], ['25h', '24 saatten uzun'], ['0', 'Sıfır yazılmaz.']] as const) {
    await sure(p).fill(yazilan);
    await dugme(p, 'Bitir ve kaydet').click();
    await form(p).getByText(sorun).waitFor();
    assert.equal(await sure(p).inputValue(), yazilan, 'okunamayan süre silinmez');
  }
  assert.deepEqual(await kayitlar(p), once, 'geçersiz süreyle görev de bitmez');
  // Alandan çıkınca okunan süre GitLab’daki gibi yazılır.
  for (const [yazilan, olan] of [['2sa15dk', '2h 15m'], ['2h15m', '2h 15m'], ['2h15', '2h 15m'], ['2', '2h'], ['45 dk', '45m'], ['2,5', '2h 30m']] as const) {
    await sure(p).fill(yazilan);
    await sure(p).press('Tab');
    assert.equal(await sure(p).inputValue(), olan, yazilan);
  }
  await dugme(p, 'Bitir ve kaydet').click();
  await p.locator('.toast').getByText('31 Aralık 2025 günlüğüne 2 sa 30 dk eklendi.').waitFor();
  const s = await kayitlar(p);
  assert.deepEqual([gunun(s, '2025-12-31').map((e) => e.minutes), !!s.tasks[id]!.doneAt], [[150], true]);
});

test('pazar, tarih listesinde soluk ama okunur durur, bugün ya da dünse adı da yazar, seçilince kaydedilir', async () => {
  const PAZAR = '2026-12-20';
  for (const [bugun, yazan] of [[PAZAR, 'Bugün, Pazar · 20 Aralık'], [PAZARTESI, 'Dün, Pazar · 20 Aralık']] as const) {
    const u = await ac({ ornek: false, saat: `${bugun}T18:00:05` }), { p } = u;
    try {
      await komut(p, { type: 'task.add', title: IS, projectId: null, day: bugun });
      await dugme(p, `Tamamla, ${IS}`).click();
      const liste = await tarih(p).locator('option').evaluateAll((all) => all.map((x) => ({ gun: (x as HTMLOptionElement).value, ad: x.textContent!, kapali: (x as HTMLOptionElement).disabled, renk: getComputedStyle(x).color })));
      const pazarlar = liste.filter((x) => x.ad.includes('Pazar ·')), oburleri = liste.filter((x) => !x.ad.includes('Pazar ·'));
      assert.deepEqual(pazarlar.map((x) => x.ad), [yazan, 'Pazar · 13 Aralık']);
      // Soluk renk listedeki öbür yazılardan ayrılır, zeminle karşıtlığı okunacak kadardır.
      const soluk = await p.evaluate(() => { const e = document.createElement('i'); e.style.color = 'var(--soft)'; document.querySelector('.iz')!.append(e); const c = getComputedStyle(e).color; e.remove(); return c; });
      assert.deepEqual([...new Set(pazarlar.map((x) => x.renk))], [soluk]);
      assert.ok(oburleri.every((x) => x.renk !== soluk));
      const isik = (renk: string) => renk.match(/[\d.]+/g)!.slice(0, 3).map((x) => Number(x) / 255).map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)).reduce((t, x, i) => t + x * [0.2126, 0.7152, 0.0722][i]!, 0);
      const zemin = await tarih(p).locator('option').first().evaluate((x) => getComputedStyle(x).backgroundColor);
      assert.ok((isik(soluk) + 0.05) / (isik(zemin) + 0.05) > 4.5, `${soluk} / ${zemin}`);
      // Seçilebilir, listede gelecek bir gün yoktur.
      assert.ok(liste.every((x) => !x.kapali && (x.gun <= bugun || x.ad === 'Başka tarih…')));
      await tarih(p).selectOption(PAZAR);
      await sure(p).fill('2');
      await dugme(p, 'Bitir ve kaydet').click();
      await p.locator('.toast').getByText('20 Aralık günlüğüne 2 sa eklendi.').waitFor();
      assert.deepEqual(gunun(await kayitlar(p), PAZAR).map((e) => [e.title, e.minutes]), [[IS, 120]]);
      await temiz(u);
    } finally {
      await u.kapat();
    }
  }
});

await dene('odaktan ve proje sayfasından da aynı formla yazılır', async ({ p, id, motor }) => {
  await dugme(p, `Odaklan, ${IS}`).first().click();
  await dugme(p, 'Süre yaz').click();
  await sure(p).fill('45m');
  await dugme(p, 'Süreyi kaydet').click();
  await p.locator('.toast').getByText('23 Aralık günlüğüne 45 dk eklendi.').waitFor();
  assert.equal(await p.locator('.closer').count(), 1, 'süre yazmak odağı bırakmaz');
  await dugme(p, 'İşi bitir').click();
  await form(p).getByText('Mevcut kayıt güncellenecek · 45 dk').waitFor();
  assert.equal(await sure(p).inputValue(), '45m');
  await sure(p).fill('1h45');
  await dugme(p, 'Bitir ve kaydet').click();
  await p.getByRole('heading', { name: 'Bu hafta' }).waitFor();
  assert.deepEqual(gunun(await kayitlar(p), CARSAMBA).filter((e) => e.taskId === id).map((e) => e.minutes), [105]);

  const diger = await komut(p, { type: 'task.add', title: 'Proje sayfasındaki iş', projectId: motor, week: null });
  await dugme(p, 'Projeler').click();
  await p.locator('.tile', { hasText: 'Motor ECU' }).getByRole('button').first().click();
  await dugme(p, 'Tamamla, Proje sayfasındaki iş').click();
  await form(p, 'Proje sayfasındaki iş').getByLabel('Harcanan süre').fill('3');
  await p.keyboard.press('Enter');
  await p.locator('.toast').getByText('23 Aralık günlüğüne 3 sa eklendi.').waitFor();
  const s = await kayitlar(p);
  assert.ok(s.tasks[diger]!.doneAt);
  assert.deepEqual(gunun(s, CARSAMBA).filter((e) => e.taskId === diger).map((e) => [e.projectName, e.minutes]), [['Motor ECU', 180]]);
});

await dene('görev yeniden açılınca, silinince ve başka projeye geçince günlükteki süre durur', async ({ p, id }) => {
  await dugme(p, `Tamamla, ${IS}`).click();
  await sure(p).fill('2');
  await p.keyboard.press('Enter');
  await p.locator('.toast').getByText('eklendi').waitFor();
  const satirim = async () => gunun(await kayitlar(p), CARSAMBA).filter((e) => e.title === IS).map((e) => [e.minutes, e.projectName, e.taskId]);
  await komut(p, { type: 'task.done', id, done: false });
  assert.deepEqual(await satirim(), [[120, 'Motor ECU', id]]);
  await komut(p, { type: 'task.edit', id, title: 'Adı değişti', projectId: projesi(await kayitlar(p), 'Batarya') });
  assert.deepEqual(await satirim(), [[120, 'Motor ECU', id]]);
  await komut(p, { type: 'task.remove', id });
  assert.deepEqual(await satirim(), [[120, 'Motor ECU', null]]);
});

await dene('toplantıya katılmak tek başına çalışma sayılmaz, süresi istenince bir kez yazılır', async ({ p, motor }) => {
  const id = await komut(p, { type: 'meeting.add', title: 'Ekip toplantısı', projectId: motor, day: PAZARTESI, start: 600, duration: 45, repeat: 'weekdays' });
  const satirlari = async () => Object.values((await kayitlar(p)).workEntries).filter((e) => e.meetingId === id).map((e) => [e.day, e.meetingDay, e.minutes, e.projectName]).sort();
  await dugme(p, 'Katıldım, Ekip toplantısı').click();
  await dugme(p, 'Katıldım, Ekip toplantısı').waitFor({ state: 'detached' });
  assert.deepEqual((await kayitlar(p)).meetings[id]!.attended, [CARSAMBA]);
  assert.deepEqual(await satirlari(), []);

  // Takvimden, dünkü tekrar: planlanan süre hazır gelir, düzeltilebilir.
  await p.keyboard.press('3');
  await dugme(p, 'Hafta').click();
  const yaz = async (gun: number, sure: string) => {
    await p.locator('.calendar .event', { hasText: 'Ekip toplantısı' }).nth(gun).click({ button: 'right' });
    await p.getByRole('menuitem', { name: 'Günlüğe yaz' }).click();
    const f = p.getByRole('form', { name: 'Süre yaz, Ekip toplantısı' });
    const alan = f.getByLabel(/(Harcanan|Günlük toplam) süre/), gelen = await alan.inputValue();
    await alan.fill(sure);
    await f.getByRole('button', { name: 'Süreyi kaydet' }).click();
    await f.waitFor({ state: 'detached' });
    return gelen;
  };
  assert.deepEqual(await yaz(1, '1'), '45m');
  assert.deepEqual(await yaz(1, '1h10m'), '1h', 'aynı günün kaydı açılır, ikincisi yazılmaz');
  assert.deepEqual(await yaz(0, '45m'), '45m', 'öbür günün tekrarı ayrıdır');
  assert.deepEqual(await satirlari(), [[PAZARTESI, PAZARTESI, 45, 'Motor ECU'], [SALI, SALI, 70, 'Motor ECU']]);
  await p.getByText('Günlükte, 45 dk').waitFor();
  // Gelecek toplantının süresi yazılamaz.
  await p.keyboard.press('Escape');
  await p.locator('.calendar .event', { hasText: 'Ekip toplantısı' }).nth(3).click({ button: 'right' });
  await p.getByRole('menuitem', { name: 'Düzenle' }).waitFor();
  assert.equal(await p.getByRole('menuitem', { name: 'Günlüğe yaz' }).count(), 0);
});

test('uzun listede form görünür kalır, proje kartları ve kaydırma yeri değişmez', async () => {
  const u = await ac({ ornek: false, saat: `${CARSAMBA}T18:00:05` }), { p } = u;
  try {
    const proje = await komut(p, { type: 'project.add', name: 'Motor ECU', color: '#ff7b61', icon: 'chip' });
    for (let i = 20; i > 0; i--) await komut(p, { type: 'task.add', title: `Uzun listenin ${i}. işi`, projectId: proje, day: CARSAMBA });
    await satir(p, 'Uzun listenin 20. işi').waitFor();
    for (let i = 0; i < 3; i++) await otur(p);
    const kartlar = () => p.locator('.cards').evaluate((x) => Math.round(x.getBoundingClientRect().bottom));
    const liste = p.locator('.weekwork .fitlist'), once = await kartlar();
    await dugme(p, 'Tamamla, Uzun listenin 14. işi').click();
    await p.locator('.logform').waitFor();
    await otur(p);
    await otur(p);
    const yer = await p.evaluate(() => {
      const f = document.querySelector('.logform')!.getBoundingClientRect(), l = document.querySelector('.weekwork .fitlist')!.getBoundingClientRect();
      return [f.top >= l.top - 1, f.bottom <= l.bottom + 1];
    });
    assert.deepEqual(yer, [true, true], 'form listenin içinde bütünüyle görünür');
    assert.equal(await kartlar(), once, 'Kaldığın yer kartları yerinde');
    const kaydirma = await liste.evaluate((x) => x.scrollTop);
    assert.ok(kaydirma > 0);
    await p.keyboard.type('1');
    await p.keyboard.press('Enter');
    await satir(p, 'Uzun listenin 14. işi').waitFor({ state: 'detached' });
    await otur(p);
    assert.ok(Math.abs(await liste.evaluate((x) => x.scrollTop) - kaydirma) < 60, 'liste başa dönmez');
    assert.equal(await odaktaki(p), 'Tamamla, Uzun listenin 15. işi', 'klavye sıradaki işte');
    await temiz(u);
  } finally {
    await u.kapat();
  }
});
