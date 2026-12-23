// calisma-ornek.md ile aynı on gün. Çekirdek, kayıt ve pencere testleri bunu kullanır.
import type { Day } from '../../src/core/dates.ts';
import type { Command, Context } from '../../src/core/commands.ts';
import { emptyState, type DayKind, type Id, type IssueLink, type ProjectIcon, type State } from '../../src/core/model.ts';
import { an, yap } from './yardim.ts';

export const CARSAMBA = '2026-12-23';
export const PROJELER: [ad: string, renk: string, simge: ProjectIcon][] = [
  ['Motor ECU', '#ff7b61', 'chip'], ['Batarya', '#ffd052', 'battery'], ['Telemetri', '#aa8aff', 'radio'], ['Sensör Kartı', '#41d9ee', 'wave'],
  ['Test Standı', '#fc75d5', 'gauge'], ['Planlayıcı', '#94dc58', 'layers'],
];
const saat = (metin: string) => Number(metin.slice(0, 2)) * 60 + Number(metin.slice(3));
const is = (gun: Day, baslik: string, proje: string, dk: number | null, girildi = false, no?: number) => ({ gun, baslik, proje, dk, girildi, no });
export const MESAI: [gun: Day, tur: DayKind, giris?: string, cikis?: string, mola?: number][] = [
  ['2026-12-23', 'work', '08:30', '18:30', 60], ['2026-12-22', 'work', '08:30', '18:30', 60], ['2026-12-20', 'holiday'],
  ['2026-12-19', 'work', '08:30', '18:30', 60], ['2026-12-18', 'work', '08:30', '22:00', 120], ['2026-12-17', 'leave'],
  ['2026-12-16', 'work', '08:30', '18:30', 60], ['2026-12-15', 'work', '08:30', '18:30', 60], ['2026-12-14', 'work', '08:30', '18:30', 60],
];
export const ISLER = [
  is('2026-12-23', 'Saha testine hazırlık', 'Motor ECU', 120),
  is('2026-12-23', 'CAN kayıtlarını inceleme', 'Motor ECU', 150, true, 142),
  is('2026-12-23', 'Şarj eğrilerini karşılaştırma', 'Batarya', 90),
  is('2026-12-22', 'Saha testine hazırlık', 'Motor ECU', 180, true),
  is('2026-12-22', 'Telemetri gecikme analizi', 'Telemetri', 300, true, 205),
  is('2026-12-22', 'Sensör kartı lehim kontrolü', 'Sensör Kartı', null),
  is('2026-12-21', 'Kayıt sunucusunu kurma', 'Telemetri', 345, true, 1),
  is('2026-12-21', 'Planlayıcı çekirdeğini yazma', 'Planlayıcı', 85, true, 2),
  is('2026-12-19', 'Saha testi için hazırlık', 'Motor ECU', 240),
  is('2026-12-19', 'Saha testine katılım', 'Motor ECU', 300, true),
  is('2026-12-18', 'Akım limiti kontrolü', 'Batarya', 240, true),
  is('2026-12-18', 'Dayanım testi raporu', 'Test Standı', 450, true),
  is('2026-12-16', 'Sensör kartı yerleşimi', 'Sensör Kartı', 540, true),
  is('2026-12-15', 'Planlayıcı çekirdeğini yazma', 'Planlayıcı', 195, true, 2),
  is('2026-12-15', 'Konnektör bağlantı testi', 'Sensör Kartı', 225),
  is('2026-12-14', 'Kart tasarımı', 'Sensör Kartı', 270, true),
  is('2026-12-14', 'Kapasite verilerini inceleme', 'Batarya', 270, true),
];
export const bag = (no: number): IssueLink => ({ project: 'ekip/isler', iid: no, url: `https://gitlab.ornek/ekip/isler/-/issues/${no}`, state: 'opened', due: null, spent: 0, estimate: 0 });

/** Örneği kuran komutlar. Verilen her komutun oluşturduğu kaydın kimliği geri beklenir. */
export function* kur({ ilki = true } = {}): Generator<Command, void, Id> {
  const projeler: Record<string, Id> = {};
  for (const [name, color, icon] of PROJELER) projeler[name] = yield { type: 'project.add', name, color, icon };
  for (const [day, kind, giris, cikis, rest] of MESAI) yield { type: 'work.day', day, kind, ...(giris && { start: saat(giris), end: saat(cikis!), rest }) };
  for (const { gun, baslik, proje, dk, girildi, no } of ilki ? ISLER : ISLER.slice(1)) {
    const id = yield { type: 'work.add', day: gun, title: baslik, minutes: dk, projectId: projeler[proje], ...(no && { link: bag(no) }) };
    if (girildi) yield { type: 'work.mark', id, done: true };
  }
}

let sira = 0;
export const cagi = (day: Day = CARSAMBA, zaman = '18:00'): Context => ({ today: day, now: an(day, zaman), id: () => `ç${++sira}` });
/** On günlük örnek. `ilki` kapalıysa 23 Aralık’ta ilk iş yoktur, 4 saat kayıtlıdır. */
export function onGun(secim?: { ilki?: boolean }): State {
  const adimlar = kur(secim);
  let state = emptyState(), adim = adimlar.next();
  while (!adim.done) {
    const sonuc = yap(state, adim.value, cagi());
    state = sonuc.state;
    adim = adimlar.next(sonuc.created!);
  }
  return state;
}
export const satir = (s: State, day: Day, title: string) => {
  const e = Object.values(s.workEntries).find((x) => x.day === day && x.title === title);
  if (!e) throw Error(`Günlükte yok: ${day} ${title}`);
  return e;
};
export const projesi = (s: State, name: string) => Object.values(s.projects).find((p) => p.name === name)!.id;
