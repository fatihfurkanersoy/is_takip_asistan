// Günlükteki önerinin denemeleri: sahte GitLab’a ve sahte modele bağlı gerçek pencere.
// Gerçek bir sunucuya hiç gidilmez, tarayıcı açılmaz, kullanıcının panosuna dokunulmaz.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type http from 'node:http';
import path from 'node:path';
import type { Locator, Page } from 'playwright-core';
import type { Api, Reply } from '../../src/core/protocol.ts';
import type { OrnekIs } from '../ekip-ornek.ts';
import { ANAHTAR, ekibiKur, sahteGitLab } from '../sahte-gitlab.ts';
import { sahteModel } from '../sahte-model.ts';
import { oneriIsleri } from '../oneri-ornek.ts';
import { ac, cikti, dugme, gunun, kayitlar, komut, temiz, type Acilis, type Uygulama } from './yardim.ts';

export { olana } from '../bekle.ts';
export const git = await sahteGitLab(), model = await sahteModel();
export const BUGUN = '2026-12-23', DUN = '2026-12-22';
/** Modelin vereceği yanıt. Verilmeyen parça için önerisi yoktur. */
export const yanit = (ek: { eslesme?: 'guclu' | 'belirsiz' | 'yok'; is?: number; baslik?: string; s1?: string; s2?: string; s3?: string; metin?: string } = {}) =>
  JSON.stringify({ eslesme: 'yok', is: null, baslik: null, s1: null, s2: null, s3: null, metin: null, ...ek });
export const TASLAK = { baslik: 'KTR | Yedek pil ölçer kartı tasarımı', s1: 'S1::Donanım', s3: 'S3::Analog' };

interface Secim extends Acilis {
  gitlab?: boolean; ai?: boolean;
  /** GitLab sekmesi bir kez açılmış, ekibin işleri okunmuş olsun. */
  ekipli?: boolean;
  /** Sunucudaki işler. Verilmezse önerinin deneme projesi. */
  isler?: OrnekIs[];
}
/** Modele ve GitLab’a giden istekler. Bağlanırken yapılanlar ve bağlantının “tamam” denemesi sayılmaz. */
export const sorular = () => model.istekler.filter((x) => x.yol.endsWith('/chat/completions') && !x.govde!.messages.at(-1)!.content.includes('“tamam”'));
export const okumalar = () => git.istekler;

/** Ana sürecin bir işlevini arayüzün yaptığı gibi çağırır. */
export async function cagir<T = unknown>(p: Page, ad: keyof Api, ...x: unknown[]): Promise<T> {
  return p.evaluate(async ([n, y]) => {
    const r = await (window as unknown as { asistan: { call: (...z: unknown[]) => Promise<Reply<unknown>> } }).asistan.call(n as string, ...(y as unknown[]));
    if (!r.ok) throw Error(r.message);
    return r.value;
  }, [ad, x] as const) as Promise<T>;
}

/** Bağlı, boş bir uygulama açar. Projeler: KTR kullanıcının, Pompa sürücüsü ekibin ürünü. */
export async function kurulu({ gitlab = true, ai = true, ekipli = true, isler = oneriIsleri(), ...acilis }: Secim = {}): Promise<Uygulama & { ktr: string }> {
  ekibiKur(git, isler);
  model.sifirla();
  model.cevap = () => yanit();
  const u = await ac({ ornek: false, saat: `${BUGUN}T18:00:05`, ...acilis });
  try {
    return { ...u, ktr: await bagla(u, { gitlab, ai, ekipli }) };
  } catch (hata) {
    // Kurulum yarıda kalırsa pencere açık kalıp denemeleri bekletmesin.
    await u.kapat();
    throw hata;
  }
}
async function bagla({ app, p }: Uygulama, { gitlab, ai, ekipli }: Secim): Promise<string> {
  await app.evaluate(({ shell, clipboard }) => {
    const g = globalThis as { acilan?: string[]; pano?: string[] }, acilan: string[] = (g.acilan = []), pano: string[] = (g.pano = []);
    shell.openExternal = async (url) => void acilan.push(url);
    clipboard.writeText = (async (x: string) => void pano.push(x)) as never;
    clipboard.readText = (async () => pano.at(-1) ?? '') as never;
  });
  const ktr = await komut(p, { type: 'project.add', name: 'KTR', color: '#ff7b61', icon: 'chip' });
  if (gitlab) await cagir(p, 'connectGitLab', `${git.url}/ekip/isler`, ANAHTAR);
  if (ai) await cagir(p, 'connectAi', model.url, '', 'kucuk:4b');
  if (gitlab && ekipli) {
    await dugme(p, 'GitLab').click();
    await p.locator('.gl-read').getByText('Son okuma').waitFor();
  }
  git.istekler.length = model.istekler.length = 0;
  return ktr;
}
/** Tarayıcıda açılan adresler ve panoya yazılanlar. */
export const acilanlar = (u: Uygulama) => u.app.evaluate(() => (globalThis as { acilan?: string[] }).acilan!);
export const pano = (u: Uygulama) => u.app.evaluate(() => (globalThis as { pano?: string[] }).pano!);
/** Başka programa geçip döner. Deneme penceresi öne gelmediği için haberi elle verilir. */
export const cikipDon = (u: Uygulama) => u.app.evaluate(async ({ app }) => {
  app.emit('browser-window-blur');
  await new Promise((r) => setTimeout(r, 30));
  app.emit('browser-window-focus');
});
export const bekle = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** Model susar. `birak` duran istekleri verilen yanıtla bitirir, sonrakiler yine bekler. */
export function sustur() {
  const duran: http.ServerResponse[] = [];
  model.araya = (_, y, yol) => yol.endsWith('/chat/completions') && !!duran.push(y);
  const birak = (icerik: string) => { for (const y of duran.splice(0)) y.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ choices: [{ message: { content: icerik } }] })); };
  return { sayi: () => duran.length, birak };
}
/** Model hata verir. */
export const bozul = (kod: number, basliklar: http.OutgoingHttpHeaders = {}) => {
  model.araya = (_, y, yol) => yol.endsWith('/chat/completions') && !!y.writeHead(kod, { 'content-type': 'application/json', ...basliklar }).end('{"error":"olmadı"}');
};
/** Günün kayıtları: ad, dakika, bağlı iş, GitLab kutusu. */
export const defter = async (p: Page, gun = BUGUN) => gunun(await kayitlar(p), gun).map((e) => [e.title, e.minutes, e.link?.iid ?? null, e.markedAt !== null]);

export async function dene(ad: string, is: (u: Uygulama & { ktr: string }) => Promise<void>, secim: Secim = {}) {
  await test(ad, async () => {
    const u = await kurulu(secim);
    try {
      await is(u);
      await temiz(u);
      assert.deepEqual(git.istekler.filter((x) => x.yontem !== 'GET'), [], 'GitLab’a yazan istek yok');
    } catch (hata) {
      await cek(u.p, 'oneri-takilan').catch(() => {});
      throw hata;
    } finally {
      await u.kapat();
    }
  });
}
export const cek = (p: Page, ad: string) => p.screenshot({ path: path.join(cikti, `${ad}.png`) });

/** Günlüğü açar, verilen günde yeni çalışma formunu getirir. */
export async function ekle(p: Page, gun = BUGUN) {
  if (!(await p.locator('.worklog').isVisible())) await dugme(p, 'Çalışma Günlüğü').click();
  await kart(p, gun).locator('.addwork').click();
  return form(p);
}
export const kart = (p: Page, gun = BUGUN) => p.locator(`[data-day="${gun}"]`);
export const form = (p: Page) => p.locator('.workadd');
export const serit = (p: Page) => form(p).locator('.advice');
/** Şeritte görünen öneri, düğmesi olmadan. Yoksa boştur. */
export const oneri = async (p: Page) => (await serit(p).locator('b,.advicename').allInnerTexts()).join(' ').replace(/\s+/g, ' ').trim();
/** Bir öğe ile arkasının karşıtlığı. Yarı saydam zeminler altındakiyle birleştirilir. */
export const karsitlik = (l: Locator) => l.evaluate((e) => {
  const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!, zincir: string[] = [];
  for (let x: Element | null = e; x; x = x.parentElement) zincir.unshift(getComputedStyle(x).backgroundColor);
  const oku = (...renkler: string[]) => {
    for (const renk of renkler) { c.fillStyle = renk; c.fillRect(0, 0, 1, 1); }
    const [r, g, b] = [...c.getImageData(0, 0, 1, 1).data].map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r! + 0.7152 * g! + 0.0722 * b! + 0.05;
  };
  const zemin = oku(...zincir), yazi = oku(...zincir, getComputedStyle(e).color);
  return Math.max(zemin, yazi) / Math.min(zemin, yazi);
});
export const ad = (p: Page) => form(p).getByRole('textbox', { name: 'Yapılan iş' });
export const sure = (p: Page) => form(p).getByRole('textbox', { name: 'Süre' });
