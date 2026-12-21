import { cubicOut } from 'svelte/easing';
import { prefersReducedMotion } from 'svelte/motion';
import { crossfade, fade } from 'svelte/transition';

/** Hareket istemeyen kullanıcıda bütün süreler sıfırdır. */
export const ms = (n: number) => (prefersReducedMotion.current ? 0 : n);

/** Satır bir gruptan ötekine geçerken yerinden yerine kayar. */
export const [send, receive] = crossfade({
  duration: () => ms(230),
  easing: cubicOut,
  fallback: (node) => fade(node, { duration: ms(150) }),
});
