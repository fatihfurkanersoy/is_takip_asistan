// GitLab süreleri denemelerinin penceresi: sahte sunucuya bağlı gerçek program, günlüğe ve sunucuya konan süreler, ekranda görünenler.
import { test } from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Page } from 'playwright-core';
import type { WorkEntry } from '../../src/core/model.ts';
import type { TimesView } from '../../src/core/protocol.ts';
import { olana } from '../bekle.ts';
import { deniz } from '../ekip-ornek.ts';
import { ANAHTAR, ekibiKur, sahteGitLab, sahteIs, type SahteSure } from '../sahte-gitlab.ts';
import { ac, arkadaOkundu, cagir, cikti, dugme, kayitlar, komut, temiz, type Acilis, type Uygulama } from './yardim.ts';

export const git = await sahteGitLab();
export const BUGUN = '2026-12-26';
let no = 500;
export const sure = (iid: number, gun: string, dk: number, ozet = '', ek: Partial<SahteSure> = {}): SahteSure => ({ id: ++no, iid, at: `${gun}T09:00:00Z`, sn: dk * 60, ozet, ...ek });
export function sunucu() {
  ekibiKur(git, []);
  Object.assign(git, {
    hesaplar: { [ANAHTAR]: deniz }, istekler: [], araya: null, sureler: [], surum: '16.0', izinler: ['api'], yetki: true, yazmada: [],
    isler: [
      sahteIs(git, 142, 'Motor ECU | Test planı ve ölçüm', { labels: ['S3::Motor ECU'] }), sahteIs(git, 138, 'Motor ECU | Sürücü kartı', { labels: ['S3::Motor ECU'] }),
      sahteIs(git, 205, 'Telemetri | Paket kaybı', { labels: ['S3::Telemetri'] }), sahteIs(git, 211, 'Telemetri | Anten ölçümü', { labels: ['S3::Telemetri'] }), sahteIs(git, 96, 'GENEL | Toplantı & Destek', { labels: ['S3::Genel'] }),
    ],
  });
}
/** GitLab’a bağlanmadan önce projeleri kurar. */
export async function projeler(p: Page) {
  const kimlik: Record<string, string> = {};
  for (const [name, color, icon] of [['Motor ECU', '#e8705a', 'engine'], ['Telemetri', '#58a6d6', 'antenna'], ['Genel', '#8b93a7', 'folder']] as const) {
    kimlik[name] = await komut(p, { type: 'project.add', name, color, icon: icon as never });
    await komut(p, { type: 'project.edit', id: kimlik[name]!, labels: [`S3::${name}`] });
  }
  return kimlik;
}
export const baglan = async (p: Page) => {
  await cagir(p, 'connectGitLab', `${git.url}/ekip/isler/-/issues`, ANAHTAR);
  await arkadaOkundu(p, git);
};
export const is = (iid: number | null) => (iid ? { project: 'ekip/isler', iid, url: `${git.url}/ekip/isler/-/issues/${iid}` } : null);
export async function yaz(p: Page, day: string, title: string, minutes: number | null, iid: number | null = null, isaretli = false, projectId: string | null = null) {
  const id = await komut(p, { type: 'work.add', day, title, minutes, link: is(iid), projectId });
  if (isaretli) await komut(p, { type: 'work.mark', id, done: true });
  return id;
}
/** Süre okuması ve süren gönderim biter. */
export async function okundu(p: Page) {
  await olana(async () => { const t = (await cagir<{ times: TimesView }>(p, 'boot')).times; return !t.busy && !t.first && !Object.values(t.working).some((w) => w !== 'unsure'); }, 'süreler okundu', 8000);
}
export const gunluk = async (p: Page) => { await p.keyboard.press('4'); await p.locator('.loghead').waitFor(); await okundu(p); };
export const satir = (p: Page, ad: string) => p.locator('.workrow', { hasText: ad });
export const kutu = (p: Page, ad: string) => satir(p, ad).getByRole('checkbox');
export const panel = (p: Page) => p.getByRole('dialog', { name: 'GitLab uyarıları' });
export const madde = (p: Page, ad: string) => panel(p).locator('.underitem', { hasText: ad });
export const uyarilar = async (p: Page) => { await p.locator('.warner').click(); await panel(p).waitFor(); };
export const yazilan = () => git.istekler.filter((x) => x.yontem !== 'GET').map((x) => (/timelogDelete/.test(x.govde!) ? 'sil' : 'ekle'));
export const sunucuda = () => git.sureler!.map((t) => [t.iid, t.at.slice(0, 10), t.sn / 60, t.ozet]);
export const kayit = async (p: Page, ad: string): Promise<WorkEntry | undefined> => Object.values((await kayitlar(p)).workEntries).find((e) => e.title === ad);
export const cek = (p: Page, ad: string) => p.screenshot({ path: path.join(cikti, `${ad}.png`) });

/** `once` bağlanmadan önce günlüğü ve sunucuyu doldurur. */
export async function dene(ad: string, once: (p: Page) => Promise<void>, is: (u: Uygulama) => Promise<void>, secim: Acilis = {}) {
  await test(ad, async () => {
    sunucu();
    const klasor = fs.mkdtempSync(path.join(os.tmpdir(), 'asistan-sureler-')), u = await ac({ ornek: false, saat: `${BUGUN}T13:42:05`, en: 1440, boy: 900, klasor, ...secim });
    try {
      await once(u.p);
      await baglan(u.p);
      await gunluk(u.p);
      git.istekler = [];
      await is(u);
      await temiz(u);
    } catch (hata) {
      await cek(u.p, `sure-takilan-${ad.slice(0, 14)}`).catch(() => {});
      throw hata;
    } finally {
      await u.kapat();
      fs.rmSync(klasor, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    }
  });
}
export { dugme };

/** Bütün durumları taşıyan hafta: biri eksik, birinin işareti kaldırılmış, ikisi GitLab’dan gelmiş, biri gönderilmeyi bekliyor. */
export async function ornekHafta(p: Page) {
  const k = await projeler(p), M = k['Motor ECU']!, T = k.Telemetri!, G = k.Genel!, sureler: SahteSure[] = [];
  const gunler: [string, [string, number, number | null, string, boolean, number?][]][] = [
    ['2026-12-21', [['Sürücü kartı şemasını gözden geçirme', 180, 138, M, true], ['Test planını hazırlama', 210, 142, M, true], ['Haftalık planlama toplantısı', 60, 96, G, true], ['Paket kaybı kayıtlarını toplama', 75, 205, T, true]]],
    ['2026-12-22', [['Termokapül kanallarını ölçme', 240, 142, M, true], ['Anten yerleşimi denemesi', 150, 211, T, true], ['Kod inceleme', 45, 138, M, true], ['Tedarikçi görüşmesi', 90, 96, G, true]]],
    ['2026-12-23', [['Sürücü kartı ilk çalıştırma', 285, 138, M, true], ['Paket kaybı analizi', 180, 205, T, true], ['Destek talepleri', 60, 96, G, true]]],
    ['2026-12-24', [['Röle testlerinin tekrarı', 195, 142, M, true], ['Anten kazanç ölçümü', 210, 211, T, true], ['Ekip toplantısı', 60, 96, G, true], ['Raporu düzenleme', 60, 142, M, true]]],
    ['2026-12-25', [['Isıl test ve raporu', 270, 142, M, true], ['Telemetri kayıtlarını ayıklama', 195, 205, T, true]]],
    ['2026-12-26', [['Sürücü kartı testleri', 90, 142, M, true, 60], ['Paket kaybı testinin tekrarı', 60, 205, T, true], ['Ölçüm sonuçlarını derleme', 45, 138, M, false]]],
  ];
  for (const [gun, satirlar] of gunler) {
    const cts = gun === BUGUN;
    await komut(p, { type: 'work.day', day: gun, kind: 'work', start: 510, end: cts ? 810 : 1110, rest: cts ? 0 : 60 });
    for (const [ad, dk, iid, proje, isaretli, orada] of satirlar) {
      await yaz(p, gun, ad, dk, iid, isaretli, proje);
      if (isaretli) sureler.push(sure(iid!, gun, orada ?? dk, ad));
    }
  }
  // GitLab’da yazılmış, günlükte olmayanlar.
  sureler.push(sure(96, '2026-12-25', 30, 'Sunucu bakımı desteği'), sure(96, '2026-12-25', 30, 'Yeni çalışana kurulum yardımı'));
  git.sureler = sureler;
}
