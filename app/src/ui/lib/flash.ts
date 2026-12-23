import type { Attachment } from 'svelte/attachments';
import type { Id } from '../../core/model.ts';
import { a } from './app.svelte.ts';

/** Aramadan ya da günlükten gelinen satırı görünür alana getirir. */
export const flash = (id: Id, block: ScrollLogicalPosition = 'center'): Attachment<HTMLElement> => (node) => {
  if (a.flash === id) requestAnimationFrame(() => node.scrollIntoView({ block }));
};
