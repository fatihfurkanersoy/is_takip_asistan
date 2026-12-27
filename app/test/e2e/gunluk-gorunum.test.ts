// Çalışma Günlüğü’nün görünümü: tek satırlık gün başlıkları, hizalı sütunlar, yedi günün bir bakışta sığması ve GitLab’a girilen satır.
import assert from 'node:assert/strict';
import type { Page } from 'playwright-core';
import { boyut, cagir, dugme, kayitlar, otur } from './yardim.ts';
import { BUGUN, dene, git, gunluk, model, type UcEkran } from './uc-ekran-yardim.ts';

const ac = async (u: UcEkran) => {
  await gunluk(u);
  await u.p.keyboard.press('4');
  await u.p.locator('.workday').nth(6).waitFor();
};
const satiri = (p: Page, ad: string) => p.locator('.workrow', { hasText: ad });
/** Adın kaç satıra yayıldığı. */
const kacSatir = (p: Page, ad: string) => satiri(p, ad).locator('.namebtn>span').first().evaluate((x) => {
  const r = document.createRange();
  r.selectNodeContents(x);
  return new Set([...r.getClientRects()].map((y) => Math.round(y.top))).size;
});
const olc = <T>(p: Page, secici: string, is: (all: Element[]) => T) => otur(p).then(() => p.locator(secici).evaluateAll(is as never)) as Promise<T>;

await dene('yedi gün bir bakışta görünür, başlıklar tek satırdır, sağda dönemin özeti durur', async (u) => {
  await ac(u);
  const gunler = await olc(u.p, '.workday', (all) => all.slice(0, 7).map((x) => ({
    // Çalışılmayan pazarın düğmeleri güne gelince görünür.
    yazan: [...x.querySelectorAll<HTMLElement>('.dayname, .hoursline, .pause>span, .dayend>:is(b, span)')].map((y) => y.innerText.trim()).join(' '),
    boy: (x.querySelector('.dayhead') as HTMLElement).offsetHeight, alt: x.getBoundingClientRect().bottom,
  })));
  assert.deepEqual(gunler.map((x) => x.yazan), [
    '24 Ara · Perşembe 08:30 – 18:30 Mola 1 sa Net 9 sa Kayıt 6 sa 3 sa eksik', '23 Ara · Çarşamba 08:30 – 18:30 Mola 1 sa Net 9 sa Kayıt 9 sa Tamam', '22 Ara · Salı 08:30 – 18:30 Mola 1 sa Net 9 sa Kayıt 9 sa Tamam',
    '21 Ara · Pazartesi 08:30 – 18:30 Mola 1 sa Net 9 sa Kayıt 9 sa Tamam', '20 Ara · Pazar Tatil', '19 Ara · Cumartesi 08:30 – 13:30 Mola 0 dk Net 5 sa Kayıt 5 sa Tamam', '18 Ara · Cuma 08:30 – 18:30 Mola 1 sa Net 9 sa Kayıt 9 sa Tamam',
  ]);
  assert.ok(gunler.every((x) => x.boy < 30), `başlıklar ${gunler.map((x) => x.boy)}`);
  assert.ok(gunler[6]!.alt <= 720, `yedinci gün ${gunler[6]!.alt} pikselde bitiyor`);
  // Gün adı işin adından koyudur, saatler normal kalınlıktadır, en belirgin süre nettir. Haftaları ince bir çizgi ayırır.
  const yazi = (secici: string) => u.p.locator(secici).first().evaluate((x) => { const s = getComputedStyle(x); return [parseFloat(s.fontSize), Number(s.fontWeight)] as const; });
  const [gun, is, saat, net, kayit, mola] = await Promise.all(['.dayname', '.workrow.open .namebtn', '.hoursline', '.net', '.net+span', '.pause'].map(yazi)) as [readonly [number, number], ...(readonly [number, number])[]];
  assert.ok(gun[0] >= is![0] && gun[1] >= 660 && gun[1] > is![1] && is![0] >= 14, `gün ${gun}, iş ${is}`);
  assert.ok(saat![1] === 400 && net![0] > saat![0] && net![1] >= 700, `saat ${saat}, net ${net}`);
  assert.ok([kayit!, mola!].every(([boy, kalin]) => boy < saat![0] && boy >= 12.5 && kalin === 400), `kayıt ${kayit}, mola ${mola}`);
  assert.deepEqual(await olc(u.p, '.weekmark', (all) => all.map((x) => [x.textContent, getComputedStyle(x, '::after').height])), [['21 – 27 Aralık 2026', '1px'], ['14 – 20 Aralık 2026', '1px']]);

  // Özet: girilenler ve kalan süre, dönemin net mesaisi, kaydı eksik ve fazla günler. Üçü de pencerenin içindedir.
  const ozet = async (secici: string) => (await u.p.locator(secici).innerText()).replace(/\s+/g, ' ');
  assert.equal(await ozet('.gitlabcard'), 'GitLab 8 / 13 eşleşti Gönderilecek 12 sa 15 dk Son kontrol 09.32 Yenile');
  assert.equal(await ozet('.keptcard'), '10 günün özeti Net mesai 50 sa Kayıtlı süre 47 sa');
  assert.equal(await ozet('.gapcard'), 'Kayıt farkları Eksik kayıt 24 Ara 3 sa eksik');
  const kartlar = await olc(u.p, '.sidecard', (all) => all.map((x) => { const r = x.getBoundingClientRect(); return [r.top, r.bottom, r.width] as const; }));
  assert.ok(kartlar[2]![1] <= 720, `farklar ${kartlar[2]![1]} pikselde bitiyor`);
  assert.equal(kartlar[0]![0], await u.p.locator('.workday').first().evaluate((x) => x.getBoundingClientRect().top), 'özet ilk günle aynı hizada başlar');
  const sol = await u.p.locator('.logflow').evaluate((x) => x.getBoundingClientRect().width), pay = sol / (sol + kartlar[0]![2]);
  assert.ok(pay > 0.73 && pay < 0.78, `sol sütun %${Math.round(pay * 100)}`);

  // Dönem değişince üçü de onu izler.
  await dugme(u.p, 'Hafta').click();
  assert.deepEqual([await ozet('.gitlabcard'), await ozet('.keptcard')], ['GitLab 6 / 10 eşleşti Gönderilecek 10 sa 15 dk Son kontrol 09.32 Yenile', 'Hafta özeti Net mesai 36 sa Kayıtlı süre 33 sa']);
}, { en: 1270, boy: 720 });

await dene('numara ve proje her kartta aynı sütundadır, uzun ad kırılır, hiçbir kayıt gizlenmez', async (u) => {
  const UZUN = 'Yeni akım sensörünün kalibrasyon verilerini iki farklı sıcaklıkta karşılaştırıp sonuçları ekipteki tabloya işleme ve eksik ölçümleri tamamlama';
  const link = { project: 'ekip/isler', iid: 1212, url: `${git.url}/ekip/isler/-/issues/1212` };
  await u.run({ type: 'work.add', day: '2026-12-23', title: UZUN, minutes: 95, projectId: u.proje['Sensör Kartı']!, link, note: 'Tablo ekipte' });
  await u.run({ type: 'work.add', day: '2026-12-22', title: 'İşi ve projesi olmayan kısa kayıt', minutes: null });
  await ac(u);
  for (const [en, boy] of [[1270, 720], [1920, 1080], [900, 760], [420, 860]] as const) {
    await boyut(u.app, en, boy);
    const x = await olc(u.p, '.workrow', (all) => {
      const sol = (r: Element, s: string) => { const e = r.querySelector(s); return e ? Math.round(e.getBoundingClientRect().left) : null; };
      const tek = (s: string) => [...new Set(all.map((r) => sol(r, s)).filter((n) => n !== null))].length;
      return {
        sutun: ['.markbox', '.spancell', '.namebtn', '.issue', '.tag'].map(tek), kayit: all.length,
        // Ad, not simgesi, numara ve proje birbirine girmez.
        ustuste: all.filter((r) => { const u = [...r.querySelectorAll('.spancell, .namebtn, .issue, .tag')].map((e) => e.getBoundingClientRect()); return u.some((a, i) => i && a.left < u[i - 1]!.right - 0.5); }).length,
        yana: document.documentElement.scrollWidth - innerWidth,
      };
    });
    assert.deepEqual(x, { sutun: [1, 1, 1, 1, 1], kayit: 15, ustuste: 0, yana: 0 }, `${en} × ${boy}`);
  }
  assert.ok((await kacSatir(u.p, UZUN)) >= 2, 'dar pencerede uzun ad kırılır');
  // Dar pencerede özet günlerin altına geçer.
  const [akis, yan] = await olc(u.p, '.logflow, .logside', (all) => all.map((x) => x.getBoundingClientRect().toJSON() as DOMRect));
  assert.ok(yan!.top >= akis!.bottom && yan!.width === akis!.width, 'özet altta');
}, { en: 1270, boy: 720 });

await dene('işaretli satırın yalnız adı çizilir: GitLab’da olanın kutusu mat yeşil, elle işaretlenenin tiki gridir, süre değişince ikisi de kalkar', async (u) => {
  const { p } = u, AD = 'Akım sensörünün kalibrasyon verilerini iki farklı sıcaklıkta karşılaştırıp sonuçları ekipteki tabloya işleme', once = await kayitlar(p);
  // Tikle gönderme kapalıyken kutu kullanıcının beyanıdır: GitLab’da karşılığı bulunan yeşile döner, bulunmayan gri kalır.
  await cagir(p, 'settings', { gitlab: { send: false } });
  const id = await u.run({ type: 'work.add', day: BUGUN, title: AD, minutes: 60, projectId: u.proje['Batarya']!, link: { project: 'ekip/isler', iid: 205, url: `${git.url}/ekip/isler/-/issues/205` }, note: 'Tablo ekipte' });
  const EKLI = 'Ekipteki kayıtla aynı iş';
  await u.run({ type: 'work.add', day: BUGUN, title: EKLI, minutes: 45, link: { project: 'ekip/isler', iid: 142, url: `${git.url}/ekip/isler/-/issues/142` } });
  git.sureler!.push({ id: 950, iid: 142, at: `${BUGUN}T09:00:00Z`, sn: 2700, ozet: EKLI });
  await p.keyboard.press('4');
  const satir = satiri(p, AD), kutu = satir.getByRole('checkbox'), yesil = satiri(p, EKLI);
  await yesil.and(p.locator('.done')).waitFor();
  /** Satırın o anki görünüşü. Renkler 0–255 arası üçlüdür. */
  const bak = async (hangi = satir) => {
    await p.mouse.move(0, 0);
    return hangi.evaluate(async (x) => {
      await Promise.all(x.getAnimations({ subtree: true }).map((a) => a.finished));
      const tuval = new OffscreenCanvas(1, 1).getContext('2d', { willReadFrequently: true })!;
      const oku = (renk: string) => { tuval.clearRect(0, 0, 1, 1); tuval.fillStyle = renk; tuval.fillRect(0, 0, 1, 1); const [r, g, b, s] = tuval.getImageData(0, 0, 1, 1).data; return { r: r!, g: g!, b: b!, s: s! / 255 }; };
      const cizgi = [...x.querySelectorAll('*')].filter((e) => getComputedStyle(e).textDecorationLine.includes('line-through'));
      const ad = x.querySelector('.namebtn>span')!, st = getComputedStyle(ad), i = x.querySelector('.markbox i')!;
      return {
        cizili: cizgi.map((e) => e.textContent), kalin: parseFloat(st.textDecorationThickness), yogun: oku(st.textDecorationColor).s, yazi: oku(st.color).s,
        kutu: oku(getComputedStyle(i).backgroundColor), tik: oku(getComputedStyle(i, '::after').borderLeftColor), zemin: oku(getComputedStyle(x.closest('.workday')!).backgroundColor), hal: x.querySelector('[role=checkbox]')!.ariaChecked,
      };
    });
  };
  const isik = ({ r, g, b }: { r: number; g: number; b: number }) => { const [x, y, z] = [r, g, b].map((n) => { const v = n / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }) as [number, number, number]; return 0.2126 * x + 0.7152 * y + 0.0722 * z; };
  const fark = (x: Parameters<typeof isik>[0], y: Parameters<typeof isik>[0]) => { const [a, b] = [isik(x), isik(y)].toSorted((m, n) => n - m) as [number, number]; return (a + 0.05) / (b + 0.05); };

  for (const theme of ['dark', 'light'] as const) {
    await p.evaluate((t) => (window as any).asistan.call('settings', { theme: t }), theme);
    await otur(p);
    const bos = await bak();
    assert.deepEqual([bos.cizili, bos.kutu.s, bos.hal], [[], 0, 'false'], `${theme}: boş kutu nötrdür`);
    await kutu.focus();
    await p.keyboard.press('Space');
    await satir.and(p.locator('.hand')).waitFor();
    const girildi = await bak();
    assert.deepEqual([girildi.cizili, girildi.hal, await kacSatir(p, AD)], [[AD], 'true', 2], `${theme}: iki satırlık adın kendisi çizilir`);
    assert.ok(girildi.kalin >= 1.5 && girildi.kalin <= 2 && girildi.yogun >= 0.8 && girildi.yogun <= 0.9 && girildi.yazi === 1, `${theme}: çizgi ${girildi.kalin} px, %${girildi.yogun * 100}`);
    assert.ok(girildi.kutu.s === 0 && fark(girildi.zemin, girildi.tik) >= 4.5, `${theme}: elle işaretin tiki ${fark(girildi.zemin, girildi.tik)}, kutusu ${JSON.stringify(girildi.kutu)}`);
    const dogru = await bak(yesil);
    assert.deepEqual([dogru.cizili, dogru.hal], [[EKLI], 'true'], `${theme}: GitLab’da olan`);
    assert.ok(dogru.kutu.g > dogru.kutu.r + 25 && dogru.kutu.g > dogru.kutu.b + 15, `${theme}: yeşil ${JSON.stringify(dogru.kutu)}`);
    assert.ok(fark(dogru.kutu, dogru.tik) >= 4.5, `${theme}: tikin kontrastı ${fark(dogru.kutu, dogru.tik)}`);
    // Girilen süre değişince uyarı amberdir. Yeniden işaretlenince yeni süreyle geri gelir.
    await u.run({ type: 'work.edit', id, minutes: 90 });
    await satir.getByText('1 sa olarak işaretledin · Şimdi 1 sa 30 dk · +30 dk · GitLab’ı kontrol et').waitFor();
    const degisti = await bak();
    assert.deepEqual([degisti.cizili, degisti.hal], [[], 'mixed']);
    assert.ok(degisti.kutu.r > degisti.kutu.g && degisti.kutu.g > degisti.kutu.b, `${theme}: amber ${JSON.stringify(degisti.kutu)}`);
    await kutu.click();
    await satir.and(p.locator('.hand')).waitFor();
    assert.deepEqual([(await bak()).cizili, await satir.locator('.marknote').count()], [[AD], 0]);
    await kutu.click();
    await satir.and(p.locator('.open')).waitFor();
    await u.run({ type: 'work.edit', id, minutes: 60 });
  }
  // Kutu görev bitirmez.
  const son = await kayitlar(p);
  assert.deepEqual([son.tasks, son.suggestions], [once.tasks, once.suggestions]);
}, { en: 1000, boy: 720 });

await git.kapat();
await model.kapat();
