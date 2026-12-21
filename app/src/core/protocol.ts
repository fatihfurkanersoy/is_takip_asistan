// Arayüz ile ana süreç arasında geçen bilgiler.
import type { Command } from './commands.ts';
import type { Change, Id, State } from './model.ts';
import type { Settings, SettingsPatch } from './settings.ts';

export interface UndoLabel { text: string; about: string }
export interface UndoInfo { undo: UndoLabel | null; redo: UndoLabel | null }
export interface RunResult { rev: number; changes: Change[]; notice: string | null; created: Id | null; undo: UndoInfo }
export interface HistoryEntry { id: number; at: number; kind: 'do' | 'undo' | 'redo' | 'restore'; text: string; about: string }

export interface Boot {
  rev: number; state: State; undo: UndoInfo; settings: Settings;
  /** Deneme sırasında saate eklenen fark. Normalde sıfırdır. */
  shift: number;
  demo: boolean; version: string; folder: string;
  /** Açılışta bir kez gösterilecek açıklama, örneğin yedekten kurtarma. */
  message: string | null;
}

/** Ana sürecin arayüze açtığı işlemlerin tamamı. */
export interface Api {
  boot(): Boot;
  run(command: Command): RunResult;
  undo(): RunResult;
  redo(): RunResult;
  rewind(entry: number): RunResult;
  history(query: { before?: number; limit?: number }): HistoryEntry[];
  settings(patch: SettingsPatch): Settings;
  demo(on: boolean): void;
  openLink(url: string): void;
}
export type Remote = { [K in keyof Api]: (...args: Parameters<Api[K]>) => Promise<Awaited<ReturnType<Api[K]>>> };
export type Reply<T = unknown> = { ok: true; value: T } | { ok: false; message: string };

/** Ana süreçten arayüze kendiliğinden gelen haberler. */
export type Push =
  | { type: 'changes'; rev: number; changes: Change[]; undo: UndoInfo }
  | { type: 'settings'; settings: Settings }
  | { type: 'reload' };

/** Köprünün (preload) arayüze verdiği tek nesne. */
export interface Bridge {
  call(method: string, ...args: unknown[]): Promise<Reply>;
  on(listener: (event: Push) => void): void;
}
