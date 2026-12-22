// Nottan çıkan görev adayları. Model yavaşsa panel kapatılabilir, liste notun yanında bekler.
import type { Day } from '../../core/dates.ts';
import type { Id } from '../../core/model.ts';
import { noteLines, type NoteTask } from '../../core/notes.ts';
import { a } from './app.svelte.ts';
import { api } from './bridge.ts';

export interface Picks { busy: boolean; tasks: NoteTask[]; on: boolean[] }

class NotePicks {
  #all = $state<Record<Id, Picks>>({});
  /** Şu an ekranda duran not. */
  shown: Id | null = null;

  of(id: Id | undefined) {
    return this.#all[id ?? ''];
  }
  drop(id: Id) {
    delete this.#all[id];
  }
  #show(id: Id, tasks: NoteTask[], on: (t: NoteTask) => boolean) {
    if (tasks.length) this.#all[id] = { busy: false, tasks, on: tasks.map(on) };
    else {
      this.drop(id);
      a.say('Bu notta yapılacak bir iş bulunamadı.');
    }
  }
  /** Adaylar notun kendi satırlarıdır, hangisinin iş olduğunu kullanıcı bilir. */
  lines(id: Id) {
    const note = a.state.notes[id];
    if (note) this.#show(id, noteLines(a.state, note), () => false);
  }
  /** İşleri model çıkarır. Başkasının yapacağı yazan iş seçili gelmez. */
  async ask(id: Id) {
    if (this.of(id)?.busy) return;
    this.#all[id] = { busy: true, tasks: [], on: [] };
    try {
      const tasks = await api.noteTasks(id);
      this.#show(id, tasks, (t) => !t.who);
      if (tasks.length && this.shown !== id) a.say(`Nottan ${tasks.length} iş çıktı, seçmek için notu aç.`);
    } catch (error) {
      this.drop(id);
      a.say((error as Error).message, { warn: true });
    }
  }
  async add(id: Id, place: { sectionId: Id | null; week: Day | null | undefined }) {
    const { tasks, on } = this.of(id)!, chosen = tasks.filter((_, i) => on[i]).map(({ title, due }) => ({ title, due }));
    if (await a.run({ type: 'note.tasks', id, tasks: chosen, ...place })) this.drop(id);
  }
}
export const picks = new NotePicks();
