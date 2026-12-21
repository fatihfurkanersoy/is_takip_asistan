// Denemeler için OpenAI uyumlu küçük bir model sunucusu. Cevapları test belirler.
import http from 'node:http';
import type { AddressInfo } from 'node:net';

export interface SahteModel {
  url: string; modeller: string[];
  istekler: { yol: string; govde: { model: string; messages: { role: string; content: string }[]; [ad: string]: unknown } | null }[];
  /** Kullanıcı metnine verilecek ham cevap. */
  cevap: (metin: string) => string;
  /** Doluysa istek önce buraya sorulur. True dönerse yanıtı o vermiştir. */
  araya: ((govde: Record<string, unknown> | null, yanit: http.ServerResponse) => boolean) | null;
  kapat(): Promise<void>;
}

export async function sahteModel(): Promise<SahteModel> {
  const s: SahteModel = {
    url: '', modeller: ['kucuk:4b', 'metin-embed'], istekler: [], cevap: () => '{"cumle":"Sınır doğrulandı."}', araya: null,
    kapat: () => new Promise((r) => { sunucu.closeAllConnections(); sunucu.close(() => r()); }),
  };
  const sunucu = http.createServer(async (istek, yanit) => {
    let ham = '';
    for await (const parca of istek) ham += parca;
    const govde = ham ? JSON.parse(ham) : null;
    s.istekler.push({ yol: istek.url!, govde });
    if (s.araya?.(govde, yanit)) return;
    yanit.setHeader('content-type', 'application/json');
    if (istek.url === '/v1/models') return void yanit.end(JSON.stringify({ object: 'list', data: s.modeller.map((id) => ({ id, object: 'model', created: 0, owned_by: 'library' })) }));
    if (istek.url === '/v1/chat/completions') {
      const content = s.cevap(govde.messages.at(-1).content);
      return void yanit.end(JSON.stringify({ id: 'x', object: 'chat.completion', choices: [{ index: 0, finish_reason: 'stop', message: { role: 'assistant', content } }] }));
    }
    yanit.statusCode = 404;
    yanit.end('{}');
  });
  await new Promise<void>((r) => sunucu.listen(0, '127.0.0.1', r));
  s.url = `http://127.0.0.1:${(sunucu.address() as AddressInfo).port}/v1`;
  return s;
}
