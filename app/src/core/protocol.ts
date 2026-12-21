// Arayüz ile ana süreç arasında geçen bilgiler.
import type { Change, Id } from './model.ts';

export interface UndoLabel { text: string; about: string }
export interface UndoInfo { undo: UndoLabel | null; redo: UndoLabel | null }
export interface RunResult { changes: Change[]; notice: string | null; created: Id | null; undo: UndoInfo }
export interface HistoryEntry { id: number; at: number; kind: 'do' | 'undo' | 'redo' | 'restore'; text: string; about: string }
