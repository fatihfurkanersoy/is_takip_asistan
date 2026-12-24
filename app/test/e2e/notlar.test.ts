// Toplantı ve proje notları, nottan görev çıkarma. Yapay zekâ bu bilgisayarda açılan sahte sunucudur.
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import type { Page } from 'playwright-core';
import type { Command } from '../../src/core/commands.ts';
import type { State } from '../../src/core/model.ts';
import type { RunResult } from '../../src/core/protocol.ts';
import { sahteModel } from '../sahte-model.ts';
import { ac, dugme, grup, satir, type Acilis, type Uygulama } from './yardim.ts';

const model = await sahteModel();
after(() => model.kapat());
const dene = (ad: string, govde: (u: Uygulama) => Promise<void>, acilis?: Acilis) =>
  test(ad, async () => {
    model.sifirla();
    const u = await ac(acilis);
    try {
      await govde(u);
      assert.deepEqual(u.hatalar, []);
    } finally {
      await u.kapat();
    }
  });
const cagir = <T>(p: Page, ad: string, ...girdi: unknown[]) =>
  p.evaluate(async ([ad, girdi]) => {
    const r = await window.asistan.call(ad as string, ...(girdi as unknown[]));
    if (!r.ok) throw Error(r.message);
    return r.value;
  }, [ad, girdi] as const) as Promise<T>;
const durum = async (p: Page) => (await cagir<{ state: State }>(p, 'boot')).state;
const yap = async (p: Page, komut: Command) => (await cagir<RunResult>(p, 'run', komut)).created!;
const notlar = async (p: Page) => Object.values((await durum(p)).notes);
const alan = (p: Page) => p.getByLabel('Toplantının notu');
/** Kayıt yazmanın ardından kısa bir süre sonra düşer. */
async function bekle(kosul: () => Promise<boolean>) {
  for (let i = 0; i < 60; i++) {
    if (await kosul()) return;
    await new Promise((r) => setTimeout(r, 50));
  }
  assert.fail('Beklenen kayıt gelmedi.');
}

dene('toplantı notu yazdıkça kaydedilir ve projenin notlarında durur', async ({ p }) => {
  await dugme(p, 'Not al, CAN test sonuçları').click();
  assert.ok(await alan(p).evaluate((x) => x === document.activeElement), 'yazmaya hazır açılır');
  await p.keyboard.type('Hız 250 kbit kalacak');
  await bekle(async () => (await notlar(p))[0]?.text === 'Hız 250 kbit kalacak');
  await p.getByText('Kaydedildi', { exact: true }).waitFor();
  await p.keyboard.press('Enter');
  await p.keyboard.type('- Rapor cumaya yazılacak');
  await bekle(async () => (await notlar(p))[0]?.text === 'Hız 250 kbit kalacak\n- Rapor cumaya yazılacak');
  assert.equal(await alan(p).inputValue(), 'Hız 250 kbit kalacak\n- Rapor cumaya yazılacak');
  await p.keyboard.press('Escape');
  await p.locator('.dock').waitFor({ state: 'detached' });
  await dugme(p, 'Notu aç, CAN test sonuçları').waitFor();
  // Notu olan toplantı takvimde de belli olur.
  assert.deepEqual(await p.locator('.agenda .event:has(.notemark) b').allTextContents(), ['CAN test sonuçları']);
  await dugme(p, 'Takvim').first().click();
  await dugme(p, 'Hafta').click();
  assert.deepEqual(await p.locator('.calendar .event:has(.notemark) b').allTextContents(), ['CAN test sonuçları']);

  await dugme(p, 'Projeler').click();
  await dugme(p, /^Motor ECU/).first().click();
  const kart = p.locator('.noterow', { hasText: 'CAN test sonuçları' });
  assert.match((await kart.textContent())!.replace(/\s+/g, ' '), /CAN test sonuçları.*21 Aralık.*Hız 250 kbit kalacak/);
  await kart.click();
  assert.equal(await alan(p).inputValue(), 'Hız 250 kbit kalacak\n- Rapor cumaya yazılacak');
});

dene('panel hemen kapansa da not kaybolmaz, boşaltılan not silinir ve geri alınır', async ({ p }) => {
  await dugme(p, 'Not al, CAN test sonuçları').click();
  await p.keyboard.type('Son anda yazılan');
  await p.keyboard.press('Escape');
  await bekle(async () => (await notlar(p))[0]?.text === 'Son anda yazılan');
  await dugme(p, 'Notu aç, CAN test sonuçları').click();
  await alan(p).fill('');
  await p.keyboard.press('Escape');
  await p.getByText('Not silindi').waitFor();
  assert.deepEqual(await notlar(p), []);
  await dugme(p, 'Geri al').click();
  await dugme(p, 'Notu aç, CAN test sonuçları').click();
  assert.equal(await alan(p).inputValue(), 'Son anda yazılan');
});

dene('notun satırlarından seçilenler görev olur', async ({ p }) => {
  await dugme(p, 'Not al, CAN test sonuçları').click();
  await p.keyboard.insertText('Kararlar\n- Rapor cuma gününe kadar gönderilecek\n- Kablo değişecek\n- Terminatör ölçülecek');
  await dugme(p, 'Satırlardan görev seç').click();
  const adaylar = p.getByRole('group', { name: 'Nottan görevler' });
  assert.deepEqual(await adaylar.getByRole('checkbox').evaluateAll((all) => all.map((x) => (x as HTMLInputElement).checked)), [false, false, false, false]);
  await adaylar.getByRole('checkbox', { name: /^Rapor gönderilecek/ }).check();
  await adaylar.getByRole('checkbox', { name: /^Kablo değişecek/ }).check();
  await p.getByRole('combobox', { name: 'Proje başlığı', exact: true }).selectOption({ label: 'CAN haberleşmesi' });
  await dugme(p, '2 görevi ekle').click();
  await p.getByText('2 görev eklendi').waitFor();
  assert.equal(await adaylar.count(), 0);
  const { tasks, sections } = await durum(p), t = Object.values(tasks).find((x) => x.title === 'Rapor gönderilecek')!;
  assert.deepEqual([t.due, t.week, sections[t.sectionId!]!.title], ['2026-12-25', '2026-12-21', 'CAN haberleşmesi']);
  await satir(p, 'Kablo değişecek').waitFor();
  // Eklenenler bir daha sorulmaz.
  await dugme(p, 'Satırlardan görev seç').click();
  assert.equal(await adaylar.getByRole('checkbox').count(), 2);
  await dugme(p, 'Vazgeç').click();
  assert.equal(await adaylar.count(), 0);
});

dene('AI nottaki işleri çıkarır, seçileni kullanıcı ekler, panel kapansa da liste bekler', async ({ p }) => {
  const projectId = await yap(p, { type: 'project.add', name: 'Fırın', color: '#ff7a6b', icon: 'chip' });
  const id = await yap(p, { type: 'meeting.add', title: 'Haftalık durum', projectId, day: '2026-12-21', start: 600, duration: 30 });
  await yap(p, { type: 'note.add', meetingId: id, day: '2026-12-21', text: 'Rapor cuma gününe kadar gönderilecek\nEda kabloyu değiştirecek' });
  await dugme(p, 'Notu aç, Haftalık durum').click();
  assert.equal(await dugme(p, 'AI ile görev çıkar').count(), 0);
  await dugme(p, 'Yapay zekâyı bağla').click();
  await p.getByRole('heading', { name: 'Yapay zekâ' }).waitFor();
  await cagir(p, 'connectAi', model.url, '', '');

  model.cevap = () => JSON.stringify({ isler: [{ is: 'Raporu gönder', satir: 1, kim: null }, { is: 'Kabloyu değiştir', satir: 2, kim: 'Eda' }] });
  await dugme(p, 'Planım').click();
  await dugme(p, 'Notu aç, Haftalık durum').click();
  // Yavaş model: cevap, panel kapandıktan sonra gelir.
  let birak = () => {};
  const izin = new Promise<void>((r) => (birak = r));
  model.araya = (govde, yanit) => {
    if (!JSON.stringify(govde ?? '').includes('Eda')) return false;
    void izin.then(() => yanit.end(JSON.stringify({ choices: [{ message: { content: model.cevap('') } }] })));
    return true;
  };
  await dugme(p, 'AI ile görev çıkar').click();
  await dugme(p, 'Çıkarılıyor…').waitFor();
  await p.keyboard.press('Escape');
  await p.locator('.dock').waitFor({ state: 'detached' });
  birak();
  await p.getByText('Nottan 2 iş çıktı').waitFor();
  assert.equal(Object.keys((await durum(p)).tasks).length, 0, 'kendiliğinden iş eklenmez');
  await dugme(p, 'Notu aç, Haftalık durum').click();
  const adaylar = p.getByRole('group', { name: 'Nottan görevler' });
  assert.deepEqual(await adaylar.getByRole('checkbox').evaluateAll((all) => all.map((x) => (x as HTMLInputElement).checked)), [true, false], 'Eda’nın işi seçili gelmez');
  await dugme(p, '1 görevi ekle').click();
  await satir(p, 'Raporu gönder').waitFor();
  assert.equal(await grup(p, 'pool').locator('.line', { hasText: 'Kabloyu değiştir' }).count(), 0);
  model.araya = null;
  model.cevap = () => '{"isler":[]}';
  await dugme(p, 'AI ile görev çıkar').click();
  await p.getByText('Bu notta yapılacak bir iş bulunamadı.').waitFor();
}, { ornek: false });

dene('projeye not eklenir, adı ve günü değişir, aramada bulunur', async ({ p }) => {
  await dugme(p, 'Projeler').click();
  await dugme(p, /^Batarya/).first().click();
  await dugme(p, 'Not ekle').click();
  await p.keyboard.type('Saha ziyareti');
  await p.keyboard.press('Enter');
  await p.keyboard.type('Termokapül gevşek');
  await bekle(async () => (await notlar(p))[0]?.title === 'Saha ziyareti');
  await p.getByLabel('Not başlığı').fill('Fırın ziyareti');
  await p.getByLabel('Gün', { exact: true }).fill('2026-12-18');
  await p.keyboard.press('Escape');
  await bekle(async () => (await notlar(p))[0]?.day === '2026-12-18');
  assert.deepEqual((await notlar(p)).map((n) => [n.title, n.text]), [['Fırın ziyareti', 'Termokapül gevşek']]);
  await p.locator('.noterow', { hasText: 'Fırın ziyareti' }).waitFor();

  await p.keyboard.press('Control+k');
  await p.getByRole('combobox', { name: 'Ara', exact: true }).fill('termokap');
  await p.getByRole('option', { name: /Fırın ziyareti/ }).click();
  assert.equal(await p.getByLabel('Not', { exact: true }).inputValue(), 'Termokapül gevşek');
  await dugme(p, 'Sil').click();
  await p.getByText('Not silindi').waitFor();
  assert.equal(await p.locator('.dock').count(), 0);
});

dene('tekrarlanan toplantıda önceki günlerin notları okunur', async ({ p }) => {
  const id = await yap(p, { type: 'meeting.add', title: 'Ekip toplantısı', projectId: null, day: '2026-12-07', start: 540, duration: 30, repeat: 'weekly' });
  await yap(p, { type: 'note.add', meetingId: id, day: '2026-12-14', text: 'Geçen hafta konuşulan' });
  await dugme(p, 'Not al, Ekip toplantısı').click();
  await dugme(p, /14 Aralık.*Geçen hafta konuşulan/).click();
  assert.equal(await alan(p).inputValue(), 'Geçen hafta konuşulan');
  await p.locator('.dock').getByText(/14 Aralık Pazartesi/).waitFor();
});
