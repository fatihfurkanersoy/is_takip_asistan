// Çalışma günlüğünün Obsidian’a yapıştırılacak düz Markdown hâli. Önizleme, pano ve dosya hep buradan çıkar.
// Haftaların ve projelerin kendiliğinden yazılan kopyasından (markdown.ts) bağımsızdır, yalnız kullanıcı isteyince üretilir.
import { addDays, clock, dayName, fmtDotted, fmtSpan, monthName, weekOf, yearOf, type Day } from './dates.ts';
import type { State, WorkEntry } from './model.ts';
import { clean } from './text.ts';
import { gapOf, gapText, markOf, type Mark } from './time-view.ts';
import { dayWork, entriesByDay, netOf, recordedDays, shortSpan, type DayWork } from './work.ts';

export interface WorkExport {
  text: string;
  /** Aralıktaki kayıtlı günlerin ve işlerin sayısı. Metin kısaltılmış olsa da tamamını sayar. */
  days: number; works: number;
}
/** Başlıkta yazılı işaretler biçime, bağlantıya ya da ikinci bir göreve dönüşmez. Düz yazıdaki “PRJ_12” ve “#31” olduğu gibi kalır. */
const MARKS = /[\\`*<]|\[(?=[ x]\]|\[)|\](?=\()|(?<![\p{L}\p{N}])_|_(?![\p{L}\p{N}])|~(?=~)|=(?==)|%(?=%)/giu;
const plain = (text: string) => clean(text).replace(MARKS, '\\$&');

/** Günün başlığında yazan mesai: saatler, net süre ve mola. Girilmemiş mesaiye saat uydurulmaz, yerine ne olduğu yazar. */
function shift({ hours, entries }: DayWork): string[] {
  if (hours?.kind === 'leave') return ['İZİNLİ'];
  if (hours?.kind === 'holiday') return ['TATİL'];
  if (!hours || (hours.start === null && hours.end === null)) return [entries.length ? 'Mesai girilmedi' : 'BOŞ'];
  const { start, end, rest } = hours, net = netOf(hours), time = (n: number | null) => (n === null ? '…' : clock(n)), span = `${time(start)}–${time(end)}`;
  return net === null ? [span, `${start === null ? 'Giriş' : 'Çıkış'} girilmedi`] : [span, `Net ${shortSpan(net)}`, rest ? `Mola ${shortSpan(rest)}` : 'Mola yok'];
}
/** İşaretli kutu, süre GitLab’da doğrulandı demektir. Kullanıcının kendi işareti yanında yazar, farkı olan ya da sonucu beklenen satır açık kutuyla ve nedeniyle yazılır. */
function line(s: State, e: WorkEntry, mark: Mark): string {
  const gap = gapOf(e, s.timeLogs), was = e.markedMinutes === null ? 'süresizdi' : fmtSpan(e.markedMinutes);
  const why = mark === 'pending' ? 'GitLab’ın yanıtı bekleniyor' : gap ? gapText(e, gap, s.timeLogs, '') : mark === 'hand' ? 'elle işaretlendi' : mark === 'changed' ? `GitLab kontrolü gerekli, önceki işaret ${was}` : '';
  return [
    `- [${mark === 'done' || mark === 'hand' ? 'x' : ' '}] (${e.minutes === null ? 'Süre girilmedi' : fmtSpan(e.minutes)}) ${plain(e.title)}${why && ` · ${why}`}`,
    ...(e.note ? [`  - ${plain(e.note)}`] : []),
  ].join('\n');
}

/** Aylar, haftalar, günler ve işleri. Yeniden eskiye, iki uç da dahil. `most` verilirse yalnız ilk günler yazılır. `mark` satırın kutusunu söyler. */
export function workMarkdown(s: State, from: Day, to: Day, most = Infinity, mark: (e: WorkEntry) => Mark = (e) => markOf(e, s.timeLogs)): WorkExport {
  const byDay = entriesByDay(s, from, to), days = recordedDays(s).filter((day) => day >= from && day <= to).map((day) => dayWork(s, day, byDay));
  const blocks: string[] = [];
  let month = '', week = '';
  for (const w of days.slice(0, most)) {
    const { day } = w, monday = weekOf(day);
    // Hafta iki aya yayılıyorsa başlığı iki ayda da yazılır, günleri kendi ayındadır.
    if (day.slice(0, 7) !== month) {
      blocks.push(`# ${monthName(day).toLocaleUpperCase('tr-TR')} ${yearOf(day)}`);
      month = day.slice(0, 7);
      week = '';
    }
    if (monday !== week) blocks.push(`## ${fmtDotted((week = monday))} – ${fmtDotted(addDays(monday, 6))}`);
    blocks.push(`### ${[dayName(day), fmtDotted(day), ...shift(w)].join(' · ')}`);
    if (w.entries.length) blocks.push(w.entries.map((e) => line(s, e, mark(e))).join('\n'));
  }
  return { text: blocks.length ? `${blocks.join('\n\n')}\n` : '', days: days.length, works: days.reduce((sum, w) => sum + w.entries.length, 0) };
}
export const workFileName = (from: Day, to: Day) => `calisma-${from === to ? from : `${from}_${to}`}.md`;
