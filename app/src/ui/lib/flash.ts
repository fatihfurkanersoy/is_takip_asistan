import type { Attachment } from 'svelte/attachments';
import type { Id } from '../../core/model.ts';
import { a } from './app.svelte.ts';

/** Aramadan gelinen satırı görünür alana getirir. */
export const flash = (id: Id): Attachment<HTMLElement> => (node) => {
  if (a.flash === id) requestAnimationFrame(() => node.scrollIntoView({ block: 'center' }));
};
