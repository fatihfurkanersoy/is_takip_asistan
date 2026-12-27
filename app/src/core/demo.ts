import { addDays, instant, weekday, weekOf, type Day } from './dates.ts';
import type { Context } from './commands.ts';
import {
  applyChanges, emptyState,
  type Change, type Id, type IssueLink, type ProjectIcon, type State, type StepGroup, type TableName, type Tables,
} from './model.ts';

/** Onaylanan tasarımdaki örnek hafta. Günler `today`e göre yerleşir. */
export function demoState(ctx: Context): State {
  const { today } = ctx, week = weekOf(today), sunday = addDays(week, 6);
  const day = (n: number): Day => addDays(today, n);
  /** Bugünden sonraki n’inci iş günü. */
  const workday = (n: number): Day => {
    let d = today;
    for (let left = n; left > 0;) if (weekday((d = addDays(d, 1))) < 5) left--;
    return d;
  };
  // İki gün sonrası haftayı aşıyorsa iş pazara konur. Pazar günü ise günü boş kalır, geçmiş bir günde gecikmiş görünürdü.
  const otherDay = day(2) <= sunday ? day(2) : today < sunday ? sunday : null;
  const at = (n: number, time = 720) => Math.min(instant(day(n), time), ctx.now - 1000);
  const rows: Change[] = [];
  const add = <K extends TableName>(t: K, row: Tables[K]) => {
    rows.push({ t, id: row.id, b: null, a: row } as unknown as Change);
    return row.id;
  };
  const issue = (iid: number): IssueLink => ({
    project: 'ekip/isler', iid, url: `https://gitlab.ornek/ekip/isler/-/issues/${iid}`, state: 'opened', due: null, spent: 0, estimate: 0,
  });

  const project = (
    pos: number, name: string, icon: ProjectIcon, color: string, noteAt: number, note: string, sections: [string, string], chat: string,
  ) => {
    const id = add('projects', {
      id: ctx.id(), name, color, icon, pos, note: { text: note, at: noteAt }, labels: [], repos: [], wiki: null, archivedAt: null,
      createdAt: at(-40),
    });
    const [first, second] = sections.map((title, i) =>
      add('sections', { id: ctx.id(), projectId: id, title, pos: pos * 2 + i, link: null })) as [Id, Id];
    add('messages', { id: ctx.id(), projectId: id, text: chat, author: 'Ahmet', day: day(-3), ref: null, reader: null, createdAt: at(-3) });
    return { id, name, first, second };
  };
  const motor = project(1, 'Motor ECU', 'chip', '#ff7b61', at(0, 552), 'Paket kaybı %3’ten %1’e düştü.',
    ['CAN haberleşmesi', 'Sürüm hazırlığı'], 'Test düzeneği hazır.');
  const batarya = project(2, 'Batarya', 'battery', '#ffd052', at(-1, 1000), 'Akım sınırı 40 A olarak belirlendi.',
    ['Akım koruması', 'Isıl testler'], 'Test için iki hücre ayrıldı.');
  const telemetri = project(3, 'Telemetri', 'radio', '#aa8aff', at(-3), 'Anten için fiyat teklifi istendi.',
    ['Veri aktarımı', 'Donanım'], 'Teklif pazartesi netleşecek.');
  const sensor = project(4, 'Sensör Kartı', 'wave', '#41d9ee', at(-12), 'Şema hazır. PCB dizilimi bekliyor.',
    ['Kart tasarımı', 'Montaj'], 'Yeni revizyonu inceleyebilirim.');

  type P = typeof motor;
  let pos = 0;
  const steps = (title: string, items: string[], done = 0): StepGroup => ({
    id: ctx.id(), title, items: items.map((t, i) => ({ id: ctx.id(), title: t, doneAt: i < done ? at(-2, 900) : null })),
  });
  const task = (p: P, title: string, more: Partial<Tables['tasks']> = {}) =>
    add('tasks', {
      id: ctx.id(), projectId: p.id, sectionId: p.first, title, week, day: null, due: null, dueSetAt: null, autoDue: null, doneAt: null, pos: ++pos, memo: null,
      steps: [], link: null, declined: null, createdAt: at(-5), ...more,
    });
  task(motor, 'Dünkü testin raporunu yaz', {
    day: today, link: issue(142),
    steps: [steps('Test raporu', ['Ölçüm kayıtlarını topla', 'Paket kaybı grafiğini ekle', 'Sonuçları yorumla'], 1)],
    memo: { text: 'Kayıtlar hazır. Sırada yük altındaki paket kaybı grafiği var.', at: at(-2, 960) },
  });
  task(telemetri, 'Telemetri dalını birleştir', {
    day: today, link: issue(205), steps: [steps('Birleştirme', ['Son değişiklikleri kontrol et', 'Geliştirme dalına birleştir'])],
  });
  task(sensor, 'Eda ile şemayı incele', { day: today, link: issue(212) });
  task(batarya, '40 A koruma testini yap', {
    due: workday(3), link: issue(187),
    steps: [
      steps('Hazırlık', ['Düzeneği kur', 'Akım probunu kalibre et'], 2),
      steps('Yük testi', ['20 A ölçümünü al', '40 A sınırını doğrula', 'Sıcaklık eğrisini kaydet']),
    ],
  });
  task(motor, 'CAN hattını yükte test et', {
    due: workday(4), steps: [steps('CAN testi', ['Hata sayaçlarını sıfırla', 'Yük altında tekrar ölç', 'İki ölçümü karşılaştır'])],
  });
  task(telemetri, 'Anten seçeneklerini karşılaştır', { day: otherDay });
  const later: [P, string, string][] = [
    [motor, 'Hata sayaçlarını kaydet', 'Sürüm notlarını hazırla'],
    [batarya, 'Ölçüm sonuçlarını karşılaştır', 'Hücre sıcaklıklarını kaydet'],
    [telemetri, 'Bağlantı kaybını test et', 'Anten modelini seç'],
    [sensor, 'PCB dizilimine başla', 'Konnektörleri kontrol et'],
  ];
  for (const [p, next, misc] of later) {
    task(p, next, { week: null });
    task(p, misc, { week: null, sectionId: p.second });
  }
  add('waits', { id: ctx.id(), projectId: telemetri.id, title: 'Anten fiyat teklifi', since: at(-3), doneAt: null });
  add('waits', { id: ctx.id(), projectId: batarya.id, title: 'Hücrelerin teslim tarihi', since: at(-1), doneAt: null });

  const meeting = (n: number, start: number, duration: number, p: P, title: string) =>
    add('meetings', {
      id: ctx.id(), projectId: p.id, title, day: workday(n), start, duration, repeat: null, until: null, skips: [], place: null, attended: [], createdAt: at(-6),
    });
  meeting(0, 600, 30, batarya, 'Batarya toplantısı');
  meeting(0, 840, 45, motor, 'CAN test sonuçları');
  meeting(0, 960, 30, sensor, 'Tasarım incelemesi');
  meeting(1, 660, 30, batarya, 'Akım limiti kontrolü');
  meeting(2, 810, 45, telemetri, 'Anten seçimi');
  meeting(3, 540, 60, motor, 'Sürüm planı');
  meeting(4, 900, 30, sensor, 'Kart revizyonu');

  // Çalışma günlüğü: önceki iş günleri. Bugününki boştur, ilk süreyi kullanıcı yazar.
  const past = (n: number): Day => {
    let d = today;
    for (let left = n; left > 0;) if (weekday((d = addDays(d, -1))) < 5) left--;
    return d;
  };
  const stamp = (n: number) => instant(past(n), 1110);
  const hours = (n: number, start: number, end: number, rest: number) =>
    add('workDays', { id: past(n), kind: 'work', start, end, rest, updatedAt: stamp(n) });
  /** `marked` GitLab’a girildiği söylenen süredir. */
  const work = (n: number, p: P, title: string, minutes: number | null, marked: number | null = null, iid = 0) =>
    add('workEntries', {
      id: ctx.id(), day: past(n), title, minutes, projectId: p.id, projectName: p.name, taskId: null, meetingId: null, meetingDay: null,
      link: iid ? { project: issue(iid).project, iid, url: issue(iid).url } : null, note: '',
      markedAt: marked === null ? null : stamp(n), markedMinutes: marked, source: null, pos: ++pos, createdAt: stamp(n), updatedAt: stamp(n),
    });
  hours(1, 510, 1110, 60);
  work(1, motor, 'Yük altında paket kaybı ölçümü', 240, null, 142);
  work(1, batarya, 'Akım probunun kalibrasyonu', 150, 150, 187);
  work(1, telemetri, 'Anten tedarikçisiyle görüşme', 60);
  hours(2, 510, 1080, 60);
  work(2, telemetri, 'Telemetri dalında hata ayıklama', 300, 300, 205);
  work(2, sensor, 'Şema düzeltmeleri', 210, 210, 212);
  add('workDays', { id: past(3), kind: 'leave', start: null, end: null, rest: null, updatedAt: stamp(3) });
  hours(4, 510, 1320, 120);
  work(4, batarya, 'Yük testi düzeneğinin kurulumu', 360, 360, 187);
  work(4, motor, 'CAN hattında hata sayacı denemesi', 330, 270, 142);
  work(5, batarya, 'Isıl test planı', null);
  return applyChanges(emptyState(), rows);
}
