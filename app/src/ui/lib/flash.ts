import { prefersReducedMotion } from 'svelte/motion';
import type { Attachment } from 'svelte/attachments';
import type { Id } from '../../core/model.ts';
import { a } from './app.svelte.ts';

/** Aramadan ya da günlükten gelinen satırı görünür alana getirir. Zaten ekranda olan satıra kayarak gidilir. */
export const flash = (id: Id, block: ScrollLogicalPosition = 'center'): Attachment<HTMLElement> => {
  let there = false;
  return (node) => {
    const behavior = there && !prefersReducedMotion.current ? 'smooth' : 'auto';
    there = true;
    if (a.flash === id) requestAnimationFrame(() => node.scrollIntoView({ block, behavior }));
  };
};
