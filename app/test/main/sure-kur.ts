// Süre denemelerinin ortak kurulumu: geçici kayıtlar, sahte GitLab’a bağlı eşitleme ve gönderim, elle ilerleyen saat.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { WorkEntry } from '../../src/core/model.ts';
import { siteOf } from '../../src/core/gitlab.ts';
import { gapOf } from '../../src/core/time-view.ts';
import { scopeOf } from '../../src/core/timelogs.ts';
import { markOf } from '../../src/core/work.ts';
import { Bell } from '../../src/main/bell.ts';
import { GitLabLink } from '../../src/main/gitlab-link.ts';
import { Records } from '../../src/main/records.ts';
import { TimeSend } from '../../src/main/time-send.ts';
import { Times } from '../../src/main/times.ts';
import { ahmet, deniz } from '../ekip-ornek.ts';
import { ANAHTAR, sahteGitLab, sahteIs, type SahteSure } from '../sahte-gitlab.ts';
import { an } from '../core/yardim.ts';
import { bellek } from './kasa.ts';

export const BUGUN = '2026-12-25', DAKIKA = 60_000, s = await sahteGitLab(), temizlik: (() => void)[] = [];
export function sifirla() {
  Object.assign(s, {
    hesaplar: { [ANAHTAR]: deniz, 'glpat-ahmet': ahmet, 'glpat-adsiz': null }, istekler: [], araya: null, sureler: [], surum: '16.0', izinler: ['api'], yetki: true, yazmada: [], enCok: 0,
    isler: [sahteIs(s, 31, 'Motor ECU — Termokapül okuma', { labels: ['S3::Motor ECU'] }), sahteIs(s, 32, 'Şarj eğrisi raporu', { state: 'closed', assignees: [ahmet] }), sahteIs(s, 33, 'Toplantı & Destek')],
  });
}
let no = 0;
export const sure = (iid: number, gun: string, dk: number, ozet = '', ek: Partial<SahteSure> = {}): SahteSure => ({ id: ++no, iid, at: gun.includes('T') ? gun : `${gun}T09:00:00Z`, sn: dk * 60, ozet, ...ek });
export async function kapat() {
  await s.kapat();
  temizlik.forEach((is) => is());
}
/** `ilk` verilmezse bütün geçmiş daha önce bir kez alınmış sayılır, denemeler olağan eşitlemeyle başlar. */
export async function kur({ bagli = true, ilk = false, anahtar = ANAHTAR, klasor = fs.mkdtempSync(path.join(os.tmpdir(), 'asistan-sure-')), saat = { simdi: an(BUGUN, '18:00') } } = {}) {
  const now = () => saat.simdi, records = new Records(klasor, now), durus = { bekleme: [] as number[], araya: null as null | (() => void) };
  const git: GitLabLink = new GitLabLink({ records, vault: bellek(JSON.stringify({ url: s.url, token: anahtar })), now, onAccount: () => { times.reset(); send.reset(); } });
  const bell = new Bell(records, now), sessiz = { evet: true };
  const times: Times = new Times({
    records, gitlab: git, now, pause: async (ms) => { durus.bekleme.push(ms); durus.araya?.(); }, isQuiet: () => sessiz.evet,
    onNews: ({ added, matched }) => bell.ring({ text: 'eşitlendi', about: `${added.length}/${matched.length}`, go: 'times' }),
  });
  const send: TimeSend = new TimeSend({ records, times, now });
  // Aynı klasör iki kez açılmış olabilir: önce hepsi kapanır, sonra silinir.
  temizlik.unshift(() => records.close());
  temizlik.push(() => fs.rmSync(klasor, { recursive: true, force: true }));
  if (bagli && !records.settings.gitlab.on) await git.connect(`${s.url}/ekip/isler/-/issues`, anahtar);
  const kisi = s.hesaplar[anahtar]?.username;
  if (bagli && !ilk && kisi && !records.own.getMeta('times')) records.own.setMeta('times', { site: siteOf(s.url), scope: scopeOf('ekip/isler', kisi), covers: [], night: null, full: true });
  s.istekler.length = 0;
  /** Sıradaki bütün süre işleri biter. */
  const bitsin = async () => { for (let i = 0; i < 400 && (times.view.busy || i < 3); i++) await new Promise((r) => setTimeout(r, 1)); };
  const yaz = (day: string, title: string, minutes: number | null, iid: number | null = 31, marked = false) => {
    const id = records.own.run({ type: 'work.add', day, title, minutes, link: iid ? { project: 'ekip/isler', iid, url: `${s.url}/ekip/isler/-/issues/${iid}` } : null }).created!;
    if (marked) records.own.run({ type: 'work.mark', id, done: true });
    return id;
  };
  return { klasor, saat, records, git, times, send, bell, durus, sessiz, bitsin, yaz, now };
}
export type Kurulu = Awaited<ReturnType<typeof kur>>;
/** GraphQL okumaları: istenen aralıkların başı ve sonu. */
export const okunan = () => s.istekler.filter((x) => x.yontem === 'GET' && x.yol.startsWith('/api/graphql')).map((x) => { const v = JSON.parse(new URL(x.yol, s.url).searchParams.get('variables')!); return `${v.from}…${v.to}`; });
export const yazilan = () => s.istekler.filter((x) => x.yontem !== 'GET').map((x) => JSON.parse(x.govde!).query as string);
export const kisa = ({ records: { own } }: Kurulu) => (Object.values(own.state.workEntries) as WorkEntry[]).sort((a, b) => a.day.localeCompare(b.day) || a.pos - b.pos).map((e) => [e.title, e.minutes, markOf(e), gapOf(e, own.state.timeLogs)]);
export const satir = ({ records: { own } }: Kurulu, ad: string) => Object.values(own.state.workEntries).find((e) => e.title === ad)!;
export const sunucuda = () => s.sureler!.map((t) => [t.iid, t.at.slice(0, 10), t.sn / 60, t.ozet]);
export const site = () => siteOf(s.url);
