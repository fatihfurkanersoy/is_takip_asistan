// Çalışma yazarken, kayıtlı işe bakarken ve Hızlı ekle’de istenen öneri.
// Sonuç yalnız ekranda durur: kullanıcı onaylayıp kaydedene kadar hiçbir kayda yazılmaz, hiçbir form onu beklemez.
import { newId } from '../../core/ids.ts';
import { normalText, type PoolIssue } from '../../core/match.ts';
import type { Id } from '../../core/model.ts';
import type { Advice, AdviceEnd, Ask } from '../../core/protocol.ts';
import { fold } from '../../core/text.ts';
import { a } from './app.svelte.ts';
import { api } from './bridge.ts';

/** Yapay zekâ açık mı? Kapalıyken düğmeleri de yerleri de görünmez. Sunucunun o an yanıt vermemesi kapalı olmak değildir. */
export const aiOn = () => a.settings.ai.on && !!a.settings.ai.model && !a.demo;
/** Yeni iş formu açılabilecek proje. Yapay zekâdan bağımsızdır. */
export const hasProject = () => a.settings.gitlab.on && !!a.settings.gitlab.project && !a.demo;

export class Adviser {
  /** Ekranda duran öneri. */
  advice = $state.raw<Advice | null>(null);
  /** Taslağın başlığına elle yazılan. Taslak kapanıp açılınca da durur, yeni öneri onun yerine geçmez. */
  typed = $state<string | null>(null);
  /** Elle yazılanın yanında duran yeni öneri. */
  other = $state<string | null>(null);
  /** Kullanıcının istediği inceleme sürüyor. Yazarken sorulan beklenirken ekranda hiçbir şey değişmez. */
  busy = $state(false);
  // Ana pencere ile küçük pencere birbirinin isteğini geçersiz kılmasın.
  readonly #form = newId();
  /** Her istekte ve bırakmada artar. Eskisinden gelen yanıt gösterilmez. */
  #turn = 0;
  #waiting = false;
  /** Bağlantı ya da öneri ayarı değişince ekrandaki öneri de geçersizdir. */
  readonly ground = $derived.by(() => {
    const { ai, gitlab } = a.settings;
    return JSON.stringify([aiOn(), ai.url, ai.model, ai.typing, ai.drafts, ai.wording, gitlab.on, gitlab.url, gitlab.project]);
  });

  async #send(question: Omit<Ask, 'form'>) {
    const turn = ++this.#turn;
    this.busy = question.asked;
    this.#waiting = true;
    const found = await api.advise({ ...question, form: this.#form }).catch(() => null);
    if (turn !== this.#turn) return undefined;
    this.#waiting = this.busy = false;
    return found;
  }
  async ask(question: Omit<Ask, 'form'>) {
    this.#clear();
    const found = await this.#send(question);
    if (found !== undefined) this.advice = found;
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
    this.#waiting = this.busy = false;
  }
  /** Bekleyeni de ekrandakini de bırakır. */
  drop(stop = false) {
    this.cancel(stop);
    this.#clear();
  }
  #clear() {
    this.advice = this.typed = this.other = null;
  }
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
/** Bağlı projenin boş iş formu. Yazılan çalışma adrese girmez. */
export const openBlankForm = () => void api.openIssueForm('', null, true).catch((error: Error) => a.say(error.message, { warn: true }));
