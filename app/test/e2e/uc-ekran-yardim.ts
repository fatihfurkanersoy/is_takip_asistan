// Planım, Çalışma Günlüğü ve Takvim’in ortak denemesi: sahte GitLab’a bağlı, dolu bir hafta. Gerçek bir sunucuya hiç gidilmez.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Page } from 'playwright-core';
import type { Command } from '../../src/core/commands.ts';
import type { Id, IssueLink, ProjectIcon } from '../../src/core/model.ts';
import { ahmet, deniz, eda, ornekIs, type OrnekIs, type OrnekYorum } from '../ekip-ornek.ts';
import { ANAHTAR, ekibiKur, sahteGitLab } from '../sahte-gitlab.ts';
import { sahteModel } from '../sahte-model.ts';
import { ac, arkadaOkundu, cagir, cikti, disariyiTut, dugme, komut, temiz, type Acilis, type Uygulama } from './yardim.ts';

export const git = await sahteGitLab(), model = await sahteModel();
/** Haftanın perşembesi. */
export const BUGUN = '2026-12-24', SAAT = `${BUGUN}T09:32:05`;
const PROJELER: readonly (readonly [string, ProjectIcon, string, string])[] = [
  ['Motor ECU', 'chip', '#ff7b61', 'Paket kaybı %1’e düştü.'], ['Batarya', 'battery', '#ffd052', 'Akım sınırı 40 A oldu.'],
  ['Sensör Kartı', 'wave', '#41d9ee', 'Şema revizyonu hazır.'], ['Telemetri', 'radio', '#aa8aff', 'İlk loglar alındı.'],
  ['Test Standı', 'gauge', '#fc75d5', 'Kablo testi kaldı.'], ['Şarj Ünitesi', 'plug', '#94dc58', 'Yük testi onaylandı.'],
];
const S3 = ['S3::Motor ECU', 'S3::Batarya', 'S3::Sensör Kartı', 'S3::Telemetri', 'S3::Test Standı'] as const;
const is = (iid: number, ad: string, son: string | null, etiket: string | null, atanan = [deniz], aciklama: string | null = null) =>
  ornekIs(iid, ad, '2026-12-01', son, atanan, aciklama, { labels: etiket ? [etiket] : [] });
/** Deniz’in işleri. #205 ve #142 hem ona atanmış hem de onu anıyor, #301 yalnız açıklamada, #305 yalnız yorumda anıyor. */
export const isler = (): OrnekIs[] => [
  is(142, 'GENEL | CAN ve LIN Kayıtlarının Tek Dosyada Toplanması ve Eksik Kalan Mesajların Belirlenmesi', '2026-12-22', S3[0], [deniz], '@deniz proje çalışanı'),
  is(205, 'BTR | Koruma Kartının Akım Sınırlarının Belirlenmesi ve Yük Altında Uzun Süre Doğrulanması', BUGUN, S3[1], [deniz, eda], '@deniz takip ediyor'),
  is(212, 'Kalibrasyon', '2026-12-25', S3[2]),
  is(233, 'GENEL | Ölçüm Kartının Sıcaklık Testlerinin Tamamlanması ve Sonuçların Raporlanması', '2026-12-28', S3[4]),
  is(241, 'TLM | Anten Bağlantılarının Saha Koşullarında Denenmesi ve Kayıtların İncelenmesi', '2026-12-30', S3[3]),
  is(271, 'GENEL | Yedek Parça Listesinin Düzenlenmesi ve Eksiklerin Bildirilmesi', null, S3[4]),
  is(288, 'Kalibrasyon belgesi', null, null),
  is(301, 'Şarj kontrol yazılımının gözden geçirilmesi', '2026-12-21', S3[1], [ahmet], '@deniz proje çalışanı'),
  is(305, 'Bağlantı şemasının güncellenmesi', '2027-01-06', S3[2], [eda]),
  is(318, 'Ara sürüm hazırlığı', '2027-01-15', S3[0]),
  is(320, 'Biten iş', '2026-12-23', S3[0], [deniz], '```mermaid\ngantt\n    Tamamlanan Kısım: done, t1, 0, 100\n```'),
];
export const yorumlar = (): Record<number, OrnekYorum[]> => ({ 305: [{ id: 1, system: false, body: '@deniz şemaya bakabilir misin?' }] });
const bag = (iid: number, due: string | null): IssueLink => ({ project: 'ekip/isler', iid, url: `${git.url}/ekip/isler/-/issues/${iid}`, state: 'opened', due, spent: 0, estimate: 0 });

export interface Kurulum extends Acilis {
  bagli?: boolean; isler?: OrnekIs[]; yorumlar?: Record<number, OrnekYorum[]>;
  /** Günün yapay zekâ özeti. */
  ozet?: string; gorevsiz?: boolean;
}
export interface UcEkran extends Uygulama {
  proje: Record<string, Id>; run(c: Command): Promise<Id>;
  /** Programı kapatıp aynı kayıtlarla yeniden açar. */
  yeniden(a?: Acilis): Promise<void>;
}

/** Haftayı kurar: gecikenler, bugün bitenler, esnek iş, dört günün toplantıları, bekleyenler ve proje notları. */
export async function hafta(a: Kurulum = {}): Promise<UcEkran> {
  ekibiKur(git, a.isler ?? isler());
  git.yorumlar = a.yorumlar ?? yorumlar();
  for (const i of git.isler) i.user_notes_count = (git.yorumlar[i.iid as number] ?? []).length;
  const klasor = a.klasor ?? fs.mkdtempSync(path.join(os.tmpdir(), 'asistan-uc-ekran-'));
  const acilis = { ornek: false, saat: SAAT, en: 1445, boy: 815, ...a, klasor };
  let u = await ac(acilis);
  const proje: Record<string, Id> = {};
  try {
    const run = (c: Command) => komut(u.p, c);
    for (const [name, icon, color] of PROJELER) proje[name] = await run({ type: 'project.add', name, icon, color });
    for (const [i, ad] of ['Motor ECU', 'Batarya', 'Sensör Kartı', 'Telemetri', 'Test Standı'].entries()) await run({ type: 'project.label', id: proje[ad]!, label: S3[i]! });
    if (!a.gorevsiz) {
      const gorev = async (title: string, p: string | null, ek: Partial<Extract<Command, { type: 'task.add' }>> = {}) =>
        run({ type: 'task.add', title, projectId: p && proje[p]!, week: BUGUN, ...ek });
      await gorev('Telemetri kayıtlarını ayır', 'Telemetri');
      await gorev('CAN hata kaydını incele', 'Motor ECU', { due: '2026-12-22', link: bag(142, '2026-12-22') });
      await gorev('Kablo listesini paylaş', 'Test Standı', { due: '2026-12-26', link: bag(178, null) });
      await gorev('40 A sınırını doğrula', 'Batarya', { due: BUGUN, link: bag(205, BUGUN) });
      await gorev('Eda ile şemayı incele', 'Batarya', { due: BUGUN, link: bag(230, null) });
      await gorev('Test raporunu tamamla', 'Test Standı', { due: '2026-12-25' });
      await gorev('Ölçüm kartının dizilimini bitir', 'Sensör Kartı', { week: '2026-12-28', day: '2026-12-29', due: '2026-12-31' });
      await gorev('Yük testinin raporunu yaz', 'Şarj Ünitesi', { week: '2027-01-04', due: '2027-01-08' });
      await gorev('Yedek konnektörleri araştır', null, { week: null });
      for (const [title, p] of [['Tedarikçiden anten fiyatı', 'Telemetri'], ['Eda’dan ölçüm sonuçları', 'Batarya']] as const) await run({ type: 'wait.add', title, projectId: proje[p]!, since: '2026-12-21' });
      const toplanti = (day: string, saat: number, title: string, p: string, place = '') => run({ type: 'meeting.add', title, projectId: proje[p]!, day, start: saat * 60, duration: 60, ...(place && { place }) });
      await toplanti('2026-12-21', 9, 'Haftalık plan', 'Motor ECU');
      for (const [i, ad] of ['Güç modülü', 'Kablo demeti', 'Montaj'].entries()) await toplanti('2026-12-22', 9 + 2 * i, ad, 'Şarj Ünitesi');
      for (const [i, ad] of ['Saha planı', 'Kart bağlantıları', 'Ölçüm sonuçları', 'Haftanın özeti'].entries()) await toplanti('2026-12-23', 9 + 2 * i, ad, 'Test Standı');
      await toplanti(BUGUN, 10, 'Batarya toplantısı', 'Batarya');
      await toplanti(BUGUN, 14.5, 'Tasarım incelemesi', 'Sensör Kartı');
      await toplanti('2026-12-26', 9, 'Test sonuçları', 'Test Standı');
    }
    const ozet = a.ozet ?? 'Şema hazır. Sırada 40 A sınırının doğrulanması var.';
    // Kapalı yapay zekânın yazdıkları açılışta silinir.
    if (ozet) await cagir(u.p, 'connectAi', model.url, '', 'kucuk:4b');
    await u.kapat();
    // Notların ve özetin günleri farklı olsun diye doğrudan yazılır, komutlar hep “şimdi”yi yazar.
    notlariYaz(klasor, ozet);
    u = await ac(acilis);
    await disariyiTut(u);
    if (a.bagli !== false) await baglan(u.p);
    const uc: UcEkran = Object.assign(u, {
      proje, run: (c: Command) => komut(uc.p, c),
      async yeniden(b: Acilis = {}) {
        await uc.kapat();
        Object.assign(uc, await ac({ ...acilis, ...b }));
        await disariyiTut(uc);
      },
    });
    return uc;
  } catch (hata) {
    await u.kapat();
    throw hata;
  }
}
function notlariYaz(klasor: string, ozet: string) {
  const db = new DatabaseSync(path.join(klasor, 'asistan.db'));
  const an = (gun: string, saat = '15:00') => new Date(`${gun}T${saat}:00`).getTime();
  const gunler = [an(BUGUN, '09:32'), an('2026-12-23'), an('2026-12-23', '11:00'), an('2026-12-22'), an('2026-12-21'), an('2026-12-18')];
  for (const [i, [ad, , , not]] of PROJELER.entries()) db.prepare('update projects set note = ? where name = ?').run(JSON.stringify({ text: not, at: gunler[i] }), ad);
  if (ozet) db.prepare('insert into activities (id, projectId, kind, text, url, at) values (?, null, ?, ?, null, ?)').run('ai:gun', 'day', ozet, an(BUGUN, '08:00'));
  db.close();
}
/** Günlüğün yedi günü: 13 çalışmanın 8’i GitLab’a girilmiş ve orada da duruyor, bugünün 3 saati eksik, cumartesi yarım gün, pazar boş. */
export async function gunluk({ run, proje }: Pick<UcEkran, 'run' | 'proje'>) {
  const gun = async (day: string, saatler: [start: number, end: number, rest: number], ...islerim: [dk: number, title: string, p: string, iid: number, girildi: boolean][]) => {
    await run({ type: 'work.day', day, kind: 'work', start: saatler[0], end: saatler[1], rest: saatler[2] });
    for (const [minutes, title, p, iid, girildi] of islerim) {
      const id = await run({ type: 'work.add', day, title, minutes, projectId: proje[p]!, link: { project: 'ekip/isler', iid, url: `${git.url}/ekip/isler/-/issues/${iid}` } });
      if (!girildi) continue;
      await run({ type: 'work.mark', id, done: true });
      git.sureler!.push({ id: 900 + git.sureler!.length, iid, at: `${day}T09:00:00Z`, sn: minutes * 60, ozet: title });
    }
  };
  const TAM = [510, 1110, 60] as [number, number, number];
  await gun(BUGUN, TAM, [120, 'Saha testine hazırlık', 'Test Standı', 241, false], [150, 'CAN kayıtlarını inceleme', 'Motor ECU', 142, true], [90, 'Şarj eğrilerini karşılaştırma', 'Batarya', 205, false]);
  await gun('2026-12-23', TAM, [180, 'Kablo testi', 'Test Standı', 241, true], [300, 'Paket kaybı analizi', 'Telemetri', 157, true], [60, 'Şema kontrolü', 'Sensör Kartı', 212, false]);
  await gun('2026-12-22', TAM, [345, 'Sunucu mimarisini kurma', 'Telemetri', 271, false], [195, 'Test sonuçlarını değerlendirme', 'Batarya', 205, true]);
  await gun('2026-12-21', TAM, [270, 'Kart tasarımını gözden geçirme', 'Sensör Kartı', 212, true], [270, 'Ölçüm verilerini inceleme', 'Motor ECU', 142, true]);
  await gun('2026-12-19', [510, 810, 0], [180, 'Bağlantı testi', 'Test Standı', 178, true], [120, 'CAN testi', 'Motor ECU', 142, false]);
  await gun('2026-12-18', TAM, [540, 'Yük testi raporu', 'Şarj Ünitesi', 233, true]);
}
export const cek = (p: Page, ad: string) => p.screenshot({ path: path.join(cikti, `${ad}.png`) });
/** Dolu haftada bir deneme. Sonunda GitLab’a hiçbir şey yazılmadığına da bakılır. */
export const dene = (ad: string, is: (u: UcEkran) => Promise<void>, kurulum: Kurulum = {}) =>
  test(ad, async () => {
    Object.assign(git, { gecikme: 0, araya: null });
    const klasor = fs.mkdtempSync(path.join(os.tmpdir(), 'asistan-uc-ekran-'));
    let u: UcEkran | null = null;
    try {
      u = await hafta({ ...kurulum, klasor });
      await is(u);
      await temiz(u);
      assert.deepEqual(git.istekler.filter((x) => x.yontem !== 'GET'), [], 'GitLab’a yazan istek yok');
    } catch (hata) {
      if (u) await cek(u.p, 'uc-ekran-takilan').catch(() => {});
      throw hata;
    } finally {
      await u?.kapat();
      fs.rmSync(klasor, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    }
  });
/** GitLab’ı arayüzün yaptığı gibi bağlar ve Planım’a döner. */
export async function baglan(p: Page) {
  await dugme(p, 'Ayarlar').click();
  await p.getByLabel('İş listesinin adresi').fill(`${git.url}/ekip/isler/-/issues`);
  await p.getByLabel('Erişim anahtarı', { exact: true }).fill(ANAHTAR);
  await p.keyboard.press('Enter');
  await p.getByText('Son okuma').waitFor();
  await dugme(p, 'Planım').click();
  await arkadaOkundu(p, git);
}
