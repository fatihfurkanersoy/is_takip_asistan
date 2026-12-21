import { addDays, instant, parseClock, type Day } from '../../src/core/dates.ts';
import { execute, type Command, type Context } from '../../src/core/commands.ts';
import { applyChanges, type State } from '../../src/core/model.ts';
import { demoState } from '../../src/core/demo.ts';

export const PZT = '2026-12-21';
export const gun = (n: number): Day => addDays(PZT, n);
export const an = (day: Day, saat = '09:50') => instant(day, parseClock(saat)!);

let sira = 0;
export const baglam = (day: Day = PZT, saat = '09:50'): Context => ({ today: day, now: an(day, saat), id: () => `t${++sira}` });
export const ornek = () => demoState(baglam());

/** Komutu uygular, yeni durumu ve sonucu döndürür. */
export function yap(state: State, command: Command, ctx: Context = baglam()) {
  const sonuc = execute(state, command, ctx);
  return { ...sonuc, state: applyChanges(state, sonuc.changes) };
}
export const sirala = (state: State, ...komutlar: Command[]) => komutlar.reduce((s, k) => yap(s, k).state, state);
export const bul = (state: State, title: string) => {
  const t = Object.values(state.tasks).find((x) => x.title === title);
  if (!t) throw Error('Örnekte yok: ' + title);
  return t;
};
export const projeId = (state: State, name: string) => Object.values(state.projects).find((p) => p.name === name)!.id;
