// Onaylanan taslaktaki altı projeli hafta. Uygulamanın kendi örneği dört projedir, bu veri yalnız sınama içindir.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { addDays, dayAt, instant } from '../../src/core/dates.ts';
import { demoState } from '../../src/core/demo.ts';
import { diffStates, emptyState, type Meeting, type Message, type Project, type Section, type State, type StepGroup, type Task } from '../../src/core/model.ts';
import { Store } from '../../src/main/store.ts';
import { ac, type Acilis, type Uygulama } from './yardim.ts';

const SAAT = new Date('2026-12-21T09:50:05').getTime();

/** Proje, o projenin haftadaki işi ve tasarımdaki rengi. */
export const ALTI = [
  ['Motor ECU', 'Dünkü testin raporunu yaz', '#ff7b61'],
  ['Sensör Kartı', 'Eda ile şemayı incele', '#41d9ee'],
  ['Batarya', '40 A koruma testini yap', '#ffd052'],
  ['Telemetri', 'Telemetri dalını birleştir', '#aa8aff'],
  ['Test Standı', 'CAN hattını yükte test et', '#fc75d5'],
  ['Şarj Ünitesi', 'Şarj eğrisini doğrula', '#94dc58'],
] as const;

type Yazilir<T> = { -readonly [K in keyof T]: T[K] };
export function taslakHaftasi(): State {
  let sira = 0;
  const id = () => `taslak${++sira}`, today = dayAt(SAAT), gun = (n: number) => addDays(today, n), an = (n: number, dk: number) => instant(gun(n), dk);
  const s = structuredClone(demoState({ now: SAAT, today, id })) as { [K in keyof State]: Record<string, unknown> };
  const proje = (ad: string) => (Object.values(s.projects) as Yazilir<Project>[]).find((p) => p.name === ad)!;
  const is = (ad: string) => (Object.values(s.tasks) as Yazilir<Task>[]).find((t) => t.title === ad)!;
  const adimlar = (title: string, items: string[], biten = 0): StepGroup => ({
    id: id(), title, items: items.map((t, i) => ({ id: id(), title: t, doneAt: i < biten ? an(-6, 600) : null })),
  });

  const yeni = (pos: number, ad: string, icon: Project['icon'], color: string, not: [string, number, number], basliklar: string[], mesaj: string, sonra: string[]) => {
    const p: Project = {
      id: id(), name: ad, color, icon, pos, note: { text: not[0], at: an(not[1], not[2]) }, labels: [], repos: [], wiki: null, archivedAt: null, createdAt: an(-40, 600),
    };
    s.projects[p.id] = p;
    const bolumler = basliklar.map((title, i) => ({ id: id(), projectId: p.id, title, pos: pos * 2 + i, link: null }) satisfies Section);
    for (const b of bolumler) s.sections[b.id] = b;
    const m: Message = { id: id(), projectId: p.id, text: mesaj, author: 'Ahmet', day: gun(-3), ref: null, reader: null, createdAt: an(-3, 600) };
    s.messages[m.id] = m;
    sonra.forEach((title, i) => {
      const t: Task = { ...is('Hata sayaçlarını kaydet'), id: id(), projectId: p.id, sectionId: bolumler[i]!.id, title, pos: 100 + pos * 2 + i };
      s.tasks[t.id] = t;
    });
    return { id: p.id, bolum: bolumler[0]!.id };
  };
  const stand = yeni(5, 'Test Standı', 'gauge', '#fc75d5', ['Yük testi için düzenek hazır.', -1, 860], ['Yük testi', 'Ölçüm kayıtları'], 'Test standı hazır.', ['Ölçüm aralığını belirle', 'Test sonuçlarını arşivle']);
  const sarj = yeni(6, 'Şarj Ünitesi', 'plug', '#94dc58', ['İlk şarj çevrimi kaydedildi.', -1, 665], ['Şarj profili', 'Sıcaklık takibi'], 'İkinci çevrim için kabin ayrıldı.', ['Tepe akımını ölç', 'Sıcaklık kayıtlarını paylaş']);

  proje('Sensör Kartı').note = { text: 'Besleme hattı kontrol edildi.', at: an(0, 575) };
  Object.assign(is('CAN hattını yükte test et'), { projectId: stand.id, sectionId: stand.bolum });
  Object.assign(is('Anten seçeneklerini karşılaştır'), {
    title: 'Şarj eğrisini doğrula', projectId: sarj.id, sectionId: sarj.bolum, steps: [adimlar('Şarj ölçümü', ['Akım profilini yükle', 'İkinci çevrimi kaydet', 'Eğrileri karşılaştır'], 1)],
    memo: { text: 'İlk ölçüm tamamlandı. İkinci çevrimdeki sıcaklık değişimini kontrol edeceğim.', at: an(-6, 600) },
  });
  Object.assign(is('Eda ile şemayı incele'), {
    memo: { text: 'Besleme hattını kontrol ettik. Eda ile giriş filtresinin değerlerini netleştireceğiz.', at: an(-6, 600) },
    steps: [
      adimlar('Şema kontrolü', ['Son revizyonu Eda ile paylaş', 'Besleme hattını kontrol et', 'Giriş filtresinin değerlerini doğrula'], 2),
      adimlar('PCB hazırlığı', ['Konnektör yerleşimini onayla', 'Değişiklikleri tasarım notlarına ekle']),
    ],
  });
  for (const [n, start, projectId, title] of [[2, 600, sarj.id, 'Şarj eğrisi'], [4, 660, stand.id, 'Test sırası']] as const) {
    const m: Meeting = { id: id(), projectId, title, day: gun(n), start, duration: 30, repeat: null, until: null, skips: [], place: null, attended: [], createdAt: an(-6, 600) };
    s.meetings[m.id] = m;
  }
  return s as unknown as State;
}

/** Uygulamayı taslağın haftasıyla açar. Kayıtlar geçici bir klasördedir, kapanınca silinir. */
export async function taslakAc(a: Omit<Acilis, 'klasor' | 'ornek'> = {}): Promise<Uygulama> {
  const klasor = fs.mkdtempSync(path.join(os.tmpdir(), 'asistan-taslak-')), store = Store.open(klasor, { now: () => SAAT });
  store.external(diffStates(emptyState(), taslakHaftasi()));
  store.close();
  const u = await ac({ ...a, ornek: false, klasor });
  return {
    ...u,
    async kapat() {
      await u.kapat();
      fs.rmSync(klasor, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    },
  };
}
