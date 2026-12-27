// Chat ekranındaki kısa yazılar: zaman, etiket ve düğme adları.
import { clock, dayAt, diffDays, fmtNear, minutesAt } from '../../core/dates.ts';
import type { ActionKind } from '../../core/chat/types.ts';
import { labelOf, whenText, type ChatItem, type LinkState } from '../../core/chat/view.ts';
import type { IconName } from '../design/cizim.ts';
import { desk } from './chat.svelte.ts';

/** “10:42”, “Dün 16:20”, “5 Eki 2026 14:00”. */
export function momentOf(at: number) {
  const day = dayAt(at), past = diffDays(day, desk.today), time = clock(minutesAt(at));
  return past === 0 ? time : past === 1 ? `Dün ${time}` : `${fmtNear(day, desk.today)} ${time}`;
}
export const VERBS: Record<ActionKind, { take: string; taken: string; icon: IconName; name: string }> = {
  meeting: { take: 'Takvime ekle', taken: 'Takvimde', icon: 'calendar', name: 'Toplantı' },
  task: { take: 'Planım’a al', taken: 'Planım’da', icon: 'plus', name: 'Görev' },
  note: { take: 'Notlara al', taken: 'Proje notunda', icon: 'edit', name: 'Bilgi' },
};
/** Düğmenin yapacağı iş. Saati kesinleşmemiş ya da iptal edilmiş toplantı takvime önerilmez. */
export const kindOf = (i: Pick<ChatItem, 'kind' | 'state'>): ActionKind => (i.state === 'off' || i.state === 'done' || (i.kind === 'meeting' && i.state !== 'sure') ? 'note' : i.kind);
export function iconOf(i: ChatItem): IconName {
  if (i.state === 'off') return 'x';
  if (i.state === 'done') return 'check';
  if (i.state === 'unsure') return 'clock';
  if (i.kind === 'meeting') return 'calendar';
  if (i.kind === 'task') return i.when ? 'flag' : 'target';
  return i.when ? 'pin' : i.badge ? 'clip' : 'chat';
}
/** Tablodaki işin yanındaki kısa bilgi. Onaylanan iş yerini, bekleyen iş zamanını yazar. */
export function metaOf(i: ChatItem, link: LinkState, kind: ActionKind | null) {
  if (link === 'kept' && kind) return VERBS[kind].taken;
  if (link === 'changed') return 'Kaynakta değişti';
  if (link === 'off') return 'Kaynakta iptal edildi';
  return (i.followed ? 'Takipte' : null) ?? labelOf(i, desk.now);
}
/** Üst karttaki neden: neden şimdi önde? */
export function reasonOf(i: ChatItem, link: LinkState) {
  if (link === 'changed') return 'Kaynakta değişti';
  if (link === 'off') return 'Toplantı iptal edildi';
  if (i.kind === 'meeting') return 'Saat kesinleşti';
  const label = labelOf(i, desk.now);
  return label && /(dünden|gündür)$/i.test(label) ? `${label} açık` : (label ?? 'Yanıt bekliyor');
}
export const titleOf = (i: ChatItem) => (i.kind === 'meeting' && i.when && i.state === 'sure' ? `${whenText(i.when, desk.now).replace(' · ', ' ')} · ${i.title}` : i.title);
export function sizeOf(n: number | null) {
  return n === null ? '' : n < 1024 ? `${n} bayt` : n < 1024 ** 2 ? `${Math.round(n / 1024)} KB` : `${(n / 1024 ** 2).toLocaleString('tr-TR', { maximumFractionDigits: 1 })} MB`;
}
