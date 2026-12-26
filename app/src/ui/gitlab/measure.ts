// Yazının kaplayacağı yer. Çubuk, yazısının içine sığıp sığmadığını çizilmeden önce bilmelidir.
import { family, typeface } from '../lib/look.svelte.ts';

const canvas = document.createElement('canvas').getContext('2d')!;
let written = '', turn = -1;
const known = new Map<string, number>();

/** `font` ağırlık ve boydur: “700 16.5px”. Yazı tipi ekrandakiyle aynıdır, değişince ölçen yer de baştan hesaplanır. */
export function widthOf(text: string, font: string) {
  if (turn !== typeface.turn) {
    turn = typeface.turn;
    written = family();
    known.clear();
  }
  const key = `${font} ${text}`, held = known.get(key);
  if (held !== undefined) return held;
  canvas.font = `${font} ${written}`;
  const width = Math.ceil(canvas.measureText(text).width);
  if (known.size > 4000) known.clear();
  known.set(key, width);
  return width;
}
