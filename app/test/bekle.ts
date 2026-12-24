// Bir olayı bekleyen denemeler: sabit bir süre uyunmaz, gelmeyen olay adıyla söylenir.
import assert from 'node:assert/strict';
import { setTimeout as bekle } from 'node:timers/promises';

/** Koşul gerçekleşene kadar `ara` ile bakar. Süre dolarsa deneme `neden` ile düşer. */
export async function olana(kosul: () => boolean | Promise<boolean>, neden: string, ms = 4000, ara = 25) {
  for (const son = Date.now() + ms; !(await kosul()); await bekle(ara)) if (Date.now() > son) assert.fail(neden);
}
/** Penceresiz denemeler için: adımlar kısa, yavaş bilgisayara tanınan süre uzundur. */
export const gelene = (kosul: () => boolean, neden: string) => olana(kosul, neden, 20_000, 2);
