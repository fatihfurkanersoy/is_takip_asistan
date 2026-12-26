// Çalışma yazarken, kayıtlı işe bakarken ve Hızlı ekle’de istenen öneri.
// Sonuç yalnız ekranda durur: kullanıcı onaylayıp kaydedene kadar hiçbir kayda yazılmaz, hiçbir form onu beklemez.
import { newId } from '../../core/ids.ts';
import { DONE_NAMES, normalText, type PoolIssue } from '../../core/match.ts';
import type { Id } from '../../core/model.ts';
import type { Advice, AdviceEnd, Ask } from '../../core/protocol.ts';
import { fold } from '../../core/text.ts';
import { a } from './app.svelte.ts';
import { api } from './bridge.ts';

/** Yapay zekâ açık mı? Kapalıyken düğmeleri de yerleri de görünmez. Sunucunun o an yanıt vermemesi kapalı olmak değildir. */
export const aiOn = () => a.settings.ai.on && !!a.settings.ai.model && !a.demo;
/** Yeni işin başlığı, etiketleri ve şablonu hazırlansın mı? Değilse form boş açılır. */
export const drafts = () => aiOn() && a.settings.ai.drafts && hasProject();
/** Yeni iş formu açılabilecek proje. Yapay zekâdan bağımsızdır. */
export const hasProject = () => a.settings.gitlab.on && !!a.settings.gitlab.project && !a.demo;

/** İnceleme panelinden açılan form. Tarayıcıdan dönünce onunla oluşturulan issue bulunursa `issue` dolar; bağı kullanıcı kurar. */
class OpenedIssue {
  /** Aynı issue’ya bağlanacak kayıtlar. Form açılırken seçili olanlardır. */
  ids = $state.raw<Id[]>([]);
  issue = $state.raw<PoolIssue | null>(null);
  constructor() {
    window.asistan.on((event) => {
      if (event.type === 'opened' && this.ids.length) this.issue = event.issue;
      else if (event.type === 'reload') this.wait([]);
    });
  }
  wait(ids: Id[]) {
    this.ids = ids;
    this.issue = null;
  }
}
export const opened = new OpenedIssue();

export class Adviser {
  /** Ekranda duran öneri. */
  advice = $state.raw<Advice | null>(null);
  /** Taslağın başlığına elle yazılan. Taslak kapanıp açılınca da durur, yeni öneri onun yerine geçmez. */
  typed = $state<string | null>(null);
  /** Elle yazılanın yanında duran yeni öneri. */
  other = $state<string | null>(null);
  /** Aynı işe girebilecek öbür günlük kayıtları. Taslak yeniden istenirken kullanıcının seçimi durur. */
  mates = $state.raw<Id[]>([]);
  /** Kullanıcının istediği inceleme sürüyor. Yazarken sorulan beklenirken ekranda hiçbir şey değişmez. */
  busy = $state(false);
  /** Kullanıcının istediği incelemede süre doldu: eldeki bilgi görünüyor, modelin yanıtı gelince yerine geçer. */
  late = $state(false);
  // Ana pencere ile küçük pencere birbirinin isteğini geçersiz kılmasın.
  readonly #form = newId();
  /** Her istekte ve bırakmada artar. Eskisinden gelen yanıt gösterilmez. */
  #turn = 0;
  #waiting = false;
  /** Bağlantı ya da öneri ayarı değişince ekrandaki öneri de geçersizdir. */
  readonly ground = $derived.by(() => {
    const { ai, gitlab } = a.settings;
    return JSON.stringify([aiOn(), ai.url, ai.model, ai.typing, ai.fill, ai.drafts, ai.wording, gitlab.on, gitlab.url, gitlab.project]);
  });

  async #send(question: Omit<Ask, 'form'>) {
    const turn = ++this.#turn, { asked } = question;
    this.busy = asked;
    this.late = false;
    this.#waiting = true;
    const found = await api.advise({ ...question, form: this.#form }).catch(() => null);
    if (turn !== this.#turn) return undefined;
    this.busy = false;
    this.#waiting = found?.by === 'late';
    if (this.#waiting) void this.#follow(turn, asked);
    return found;
  }
  /** Süresi dolan isteğin yanıtı. Metin değiştiyse, form kapandıysa ya da kaydedildiyse gelmez. */
  async #follow(turn: number, asked: boolean) {
    this.late = asked;
    const found = await api.laterAdvice(this.#form).catch(() => null);
    if (turn !== this.#turn) return;
    this.#waiting = this.late = false;
    if (found && (asked || says(found))) this.#show(found);
  }
  #show(found: Advice) {
    this.advice = found;
    this.mates = found.mates;
  }
  async ask(question: Omit<Ask, 'form'>) {
    this.#clear();
    if (!question.with) this.mates = [];
    const found = await this.#send(question);
    // Yazarken gösterilecek bir şey yoksa yer boş kalır. İstenen inceleme ise nedenini söyler.
    if (found !== undefined) this.advice = question.asked || says(found) ? found : null;
    if (found && !question.with) this.mates = found.mates;
  }
  /** Sözcükten sonra boşluk bırakıldı, devamı gelecek: yanıt daha gelmediyse biraz daha beklenir. Ekrandaki öneri durur. */
  hold(question: Omit<Ask, 'form'>) {
    if (this.#waiting && !this.advice) void this.ask(question);
  }
  /** Açık taslağın yerine başkası istenir. Gelmezse ya da başlığı eksikse eskisi kalır ve nedeni döner. */
  async again(question: Omit<Ask, 'form'>): Promise<string | null> {
    const before = this.advice?.draft, found = await this.#send(question);
    if (found === undefined) return null;
    if (!found?.draft || found.problem || found.draft.partial) return found?.problem ?? (before?.partial ? 'Yine başlık önerilemedi.' : 'Başka bir başlık önerilemedi.');
    const { title } = found.draft, typed = this.typed?.trim();
    if (!typed || typed === before?.title) this.typed = null;
    this.other = this.typed !== null && typed !== title ? title : null;
    this.advice = found;
    return null;
  }
  /** Beklemeyi bırakır, ekrandaki öneri kalır. `stop` süren isteği de keser. */
  cancel(stop = true) {
    this.#turn++;
    if (this.#waiting) void api.cancelAdvice(this.#form, stop).catch(() => {});
    this.#waiting = this.busy = this.late = false;
  }
  /** Bekleyeni de ekrandakini de bırakır. */
  drop(stop = false) {
    this.cancel(stop);
    this.#clear();
    this.mates = [];
  }
  #clear() {
    this.advice = this.typed = this.other = null;
  }
}

/** Öneride gösterilecek bir şey var mı? */
const says = (x: Advice | null) => !!x && (!!x.issue || x.near.length > 0 || !!x.draft || !!x.text);
/** Tek iş çıkmadıysa nedeni. Uyan iş olmaması, işlerin henüz okunmamış olması ve modelin yanıt vermemesi ayrı ayrı söylenir. */
export function whyOf({ problem, near, read, by }: Advice): string {
  const here = near.length > 1 ? 'Birden çok iş yakın görünüyor. Hangisi olduğunu sen seç.' : near.length ? 'Yakın bir iş var ama aynı iş olduğu kesin değil.'
    : read === 'none' ? 'GitLab işleri henüz okunmadı.' : read === 'part' ? 'Okunan işlerde güçlü bir eşleşme yok. Projenin bütün işleri henüz okunmadı.' : 'Projenin işlerinde güçlü bir eşleşme yok.';
  return problem ? `${problem} ${near.length ? here : 'Elle arayabilirsin.'}` : by === 'late' ? `${here} Model henüz yanıt vermedi.` : here;
}

/** Kullanıcının öneriyle ne yaptığını bildirir. Bağlanan ve uygulanan, kayıtta gerçekten duruyorsa sayılır. */
export const settle = (id: Id | null, end: AdviceEnd, record: Id | null = null) => void api.settleAdvice(id, end, record).catch(() => {});

/** Kapatılan öneriler. Aynı metin bu oturumda başka bir formda da yeniden önerilmez. */
const hushed = new Set<string>(), HUSHED = 200;
const keyOf = (text: string) => fold(normalText(text));
export function hush(text: string) {
  hushed.add(keyOf(text));
  if (hushed.size > HUSHED) hushed.delete(hushed.values().next().value!);
}
export const isHushed = (text: string) => hushed.has(keyOf(text));

/** İşin adı. Yalnız numarası bilinen işte projesinin adı yazar. */
export const titleOf = (i: PoolIssue) => i.title || i.link.project;
/** Atananlar, “@ahmet +1” gibi. */
export const peopleOf = ({ people: [first, ...rest] }: PoolIssue) => (first ? `@${first.username}${rest.length ? ` +${rest.length}` : ''}` : '');
/** İş kullanıcının değilse kimin olduğu. */
export const whoOf = (i: PoolIssue) => (i.tie === 'assigned' ? '' : peopleOf(i));
/** İşin yanında yazan kısa bilgi: açık değilse durumu, açıksa ve kullanıcının değilse kimin olduğu. */
export const sideOf = (i: PoolIssue) => (i.done ? DONE_NAMES[i.done] : whoOf(i));
/** Bağlı projenin boş iş formu. Yazılan çalışma adrese girmez. */
export const openBlankForm = () => void api.openIssueForm('', null, true, null).catch((error: Error) => a.say(error.message, { warn: true }));
