// Yoldaki istekleri bilen ağ. Elle ilerleyen saat, yanıtlar gelip işlenmeden ileri gitmez: yavaş bilgisayarda deneme uzar, sonucu değişmez.
import type { IncomingMessage, ServerResponse } from 'node:http';
import { setImmediate as tur } from 'node:timers/promises';
import type { Fetch } from '../src/main/outside.ts';

const NO = 'x-istek', tutulan = new Map<unknown, ServerResponse>();
let sira = 0;
const bitti = (yanit: ServerResponse) => yanit.writableEnded || yanit.destroyed;
/** Sahte sunucu bu isteği şimdilik yanıtlamıyor. Yanıtı bitince ya da bağlantısı kopunca unutulur. */
export function tutuldu(istek: IncomingMessage, yanit: ServerResponse) {
  const no = istek.headers[NO];
  // Numarası olmayan istek bu ağdan geçmemiştir, onu bekleyen de yoktur.
  if (!no || bitti(yanit)) return;
  tutulan.set(no, yanit);
  yanit.once('close', () => tutulan.delete(no));
}
/** Sunucunun şu anda tuttuğu isteklerin sayısı. */
export const tutulanlar = () => tutulan.size;
const yanitlanacak = (no: string) => { const yanit = tutulan.get(no); return !yanit || bitti(yanit); };

export function denemeAgi() {
  const yolda = new Set<string>();
  /** Gövde de okunmuş olarak döner, uygulama onu ayrıca beklemez. */
  const fetch: Fetch = async (url, init) => {
    const no = String(++sira);
    yolda.add(no);
    try {
      const yanit = await globalThis.fetch(url, { ...init, headers: { ...(init.headers as Record<string, string>), [NO]: no } }), veri = await yanit.arrayBuffer(), metin = new TextDecoder().decode(veri);
      return Object.defineProperty(Object.assign(yanit, { text: async () => metin, json: async () => JSON.parse(metin) as unknown, arrayBuffer: async () => veri }), 'body', { value: null });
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
