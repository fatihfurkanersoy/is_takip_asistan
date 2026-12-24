// Denemeler için OpenAI uyumlu küçük bir model sunucusu. Cevapları test belirler.
import http from 'node:http';
import type { AddressInfo } from 'node:net';

export interface SahteModel {
  /** Sunucunun kendisi ve OpenAI uyumlu kökün tam adresi. */
  sunucu: string; readonly url: string;
  /** Kökün yolu. Şirket sunucularında “/llll/v1” gibi uzun olabilir. */
  kok: string;
  /** Doluysa her istekte bu erişim anahtarı aranır. */
  anahtar: string | null;
  /** Null ise sunucu model listesi vermez. */
  modeller: string[] | null;
  istekler: { yontem: string; yol: string; yetki: string | undefined; govde: { model: string; messages: { role: string; content: string }[]; [ad: string]: unknown } | null }[];
  /** Kullanıcı metnine verilecek ham cevap. */
  cevap: (metin: string) => string;
  /** Doluysa her yanıtta tüketim ölçümü, listede de modelin bağlam sınırı yazar. */
  tuketim: { prompt_tokens: number; completion_tokens: number } | null; sinir: number | null;
  /** Aynı anda açık kalan en çok istek. */
  enCok: number;
  /** Doluysa istek önce buraya sorulur. True dönerse yanıtı o vermiştir. */
  araya: ((govde: Record<string, unknown> | null, yanit: http.ServerResponse, yol: string) => boolean) | null;
  sifirla(): void;
  kapat(): Promise<void>;
}

const bastan = () => ({
  kok: '/v1', anahtar: null, modeller: ['kucuk:4b', 'metin-embed'], istekler: [], cevap: () => '{"cumle":"Sınır doğrulandı."}', araya: null,
  tuketim: null, sinir: null, enCok: 0,
}) satisfies Partial<SahteModel>;

export async function sahteModel(): Promise<SahteModel> {
  const s: SahteModel = {
    sunucu: '', get url() { return this.sunucu + this.kok; }, ...bastan(),
    sifirla: () => void Object.assign(s, bastan()),
    kapat: () => new Promise((r) => { sunucu.closeAllConnections(); sunucu.close(() => r()); }),
  };
  let acik = 0;
  const sunucu = http.createServer(async (istek, yanit) => {
    s.enCok = Math.max(s.enCok, ++acik);
    yanit.on('close', () => acik--);
    let ham = '';
    for await (const parca of istek) ham += parca;
    const govde = ham ? JSON.parse(ham) : null, yetki = istek.headers.authorization;
    s.istekler.push({ yontem: istek.method!, yol: istek.url!, yetki, govde });
    if (s.araya?.(govde, yanit, istek.url!)) return;
    const gonder = (veri: unknown, kod = 200) => {
      yanit.writeHead(kod, { 'content-type': 'application/json' });
      yanit.end(JSON.stringify(veri));
    };
    if (!istek.url!.startsWith(s.kok + '/')) return gonder({ error: 'yol yok' }, 404);
    if (s.anahtar && yetki !== `Bearer ${s.anahtar}`) return gonder({ error: { message: 'Invalid API key' } }, 401);
    if (istek.url === `${s.kok}/models` && s.modeller) {
      return gonder({ object: 'list', data: s.modeller.map((id) => ({ id, object: 'model', created: 0, owned_by: 'library', ...(s.sinir && { max_model_len: s.sinir }) })) });
    }
    if (istek.url === `${s.kok}/chat/completions` && govde) {
      const content = s.cevap(govde.messages.at(-1).content);
      return gonder({ id: 'x', object: 'chat.completion', choices: [{ index: 0, finish_reason: 'stop', message: { role: 'assistant', content } }], ...(s.tuketim && { usage: s.tuketim }) });
    }
    gonder({ error: 'yol yok' }, 404);
  });
  await new Promise<void>((r) => sunucu.listen(0, '127.0.0.1', r));
  s.sunucu = `http://127.0.0.1:${(sunucu.address() as AddressInfo).port}`;
  return s;
}
