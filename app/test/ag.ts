// Yoldaki istekleri bilen ağ. Elle ilerleyen saat, yanıtlar gelip işlenmeden ileri gitmez: yavaş bilgisayarda deneme uzar, sonucu değişmez.
import type { IncomingMessage, ServerResponse } from 'node:http';
import { setImmediate as tur } from 'node:timers/promises';
import type { Fetch } from '../src/main/outside.ts';

const NO = 'x-istek', tutulan = new Map<unknown, ServerResponse>();
let sira = 0;
/** Sahte sunucu bu isteği şimdilik yanıtlamıyor. */
export const tutuldu = (istek: IncomingMessage, yanit: ServerResponse) => void tutulan.set(istek.headers[NO], yanit);
const yanitlanacak = (no: string) => { const yanit = tutulan.get(no); return !yanit || yanit.writableEnded; };

export function denemeAgi() {
  const yolda = new Set<string>();
  /** Gövde de okunmuş olarak döner, uygulama onu ayrıca beklemez. */
  const fetch: Fetch = async (url, init) => {
    const no = String(++sira);
    yolda.add(no);
    try {
      const yanit = await globalThis.fetch(url, { ...init, headers: { ...(init.headers as Record<string, string>), [NO]: no } }), metin = await yanit.text();
      return Object.assign(yanit, { text: async () => metin });
    } finally {
      yolda.delete(no);
    }
  };
  /** Sunucunun bilerek tuttukları dışında yolda istek kalmayana kadar bekler. */
  const durul = async () => {
    const son = Date.now() + 20_000;
    do {
      if (Date.now() > son) throw Error('İstek yirmi saniyedir yanıtlanmadı.');
      await tur();
    } while ([...yolda].some(yanitlanacak));
  };
  return { fetch, durul, yolda };
}
