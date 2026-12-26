// Deniz’in GitLab’a yazdığı süreler ve günlüğü. Çekirdek denemeleri bununla kurulur, ağa çıkılmaz.
import type { Command } from '../../src/core/commands.ts';
import type { Day } from '../../src/core/dates.ts';
import { applyChanges, emptyState, type State, type WorkEntry } from '../../src/core/model.ts';
import { reconcile } from '../../src/core/time-sync.ts';
import { gapOf, troublesOf } from '../../src/core/time-view.ts';
import { sortTimes, type RawTime } from '../../src/core/timelogs.ts';
import { markOf } from '../../src/core/work.ts';
import { baglam, yap } from './yardim.ts';

export const SUNUCU = 'https://git.test', YOL = 'ekip/isler', BUGUN = '2026-12-25';
export const ADLAR: Record<number, [ad: string, ...etiketler: string[]]> = { 31: ['Motor ECU — Termokapül okuma', 'S1::Yazılım'], 32: ['Şarj eğrisi raporu', 'S3::Batarya'], 33: ['Toplantı & Destek'] };
export const adres = (iid: number, yol = YOL, sunucu = SUNUCU) => `${sunucu}/${yol}/-/issues/${iid}`;
export const bag = (iid: number, ek: { project?: string; url?: string } = {}) => ({ project: YOL, iid, url: adres(iid), ...ek });
/** Numarası verilen süre kaydı. Saati verilmezse o günün öğlenidir. */
export const sure = (id: number, iid: number, gun: string, dk: number, summary = '', ek: Partial<RawTime> = {}): RawTime => {
  const [title, ...labels] = ADLAR[iid] ?? [`İş ${iid}`];
  return { id, at: gun.includes('T') ? gun : `${gun}T12:00:00+03:00`, seconds: dk * 60, username: 'deniz', summary, issue: { iid, title, url: adres(iid), labels }, merge: false, ...ek };
};
export const YER = { server: SUNUCU, project: YOL, user: 'deniz', from: '2026-10-25', to: BUGUN };
export const ctx = (gun: Day = BUGUN) => baglam(gun, '18:00');
export const oku = (kayitlar: RawTime[], yer: Partial<typeof YER> = {}, ek: { unread?: number; total?: number | null } = {}) => sortTimes({ times: kayitlar, unread: 0, total: kayitlar.length, ...ek }, { ...YER, ...yer });
/** Okur, günlüğe uygular. */
export function esitle(s: State, kayitlar: RawTime[], yer: Partial<typeof YER> = {}, ek: { unread?: number; total?: number | null } = {}) {
  const { changes, news } = reconcile(s, oku(kayitlar, yer, ek), ctx());
  return { state: applyChanges(s, changes), changes, news };
}
export const yaz = (s: State, ...komutlar: Command[]) => komutlar.reduce((x, k) => yap(x, k, ctx()).state, s);
export const gunluk = (...satirlar: [gun: Day, ad: string, dk: number | null, iid?: number | null, isaretli?: boolean][]): State => satirlar.reduce((s, [day, title, minutes, iid, isaretli]) => {
  const r = yap(s, { type: 'work.add', day, title, minutes, link: iid ? bag(iid) : null }, ctx());
  return isaretli ? yap(r.state, { type: 'work.mark', id: r.created!, done: true }, ctx()).state : r.state;
}, emptyState());
export const satirlar = (s: State) => Object.values(s.workEntries).sort((a, b) => a.day.localeCompare(b.day) || a.pos - b.pos);
/** Satırların adı, süresi, kutusu, GitLab’daki payı ve farkı. */
export const kisa = (s: State) => satirlar(s).map((e) => [e.title, e.minutes, markOf(e), e.source?.minutes ?? null, gapOf(e, s.timeLogs)]);
export const sorunlar = (s: State) => troublesOf(s).filter((t) => !t.calm).map((t) => [t.kind, 'entry' in t ? t.entry.title : t.log.summary, ...('entry' in t ? [] : t.rivals.map((e) => e.title))]);
export const bul = (s: State, ad: string): WorkEntry => {
  const e = satirlar(s).find((x) => x.title === ad);
  if (!e) throw Error(`Günlükte yok: ${ad}`);
  return e;
};
