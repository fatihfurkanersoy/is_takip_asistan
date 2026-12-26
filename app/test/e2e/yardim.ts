// Gerçek uygulamayı görünmeyen bir pencerede açar. Her açılış kendi geçici veri klasörünü kullanır.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import electronYolu from 'electron';
import { _electron, type ElectronApplication, type Locator, type Page } from 'playwright-core';
import type { Command } from '../../src/core/commands.ts';
import type { State } from '../../src/core/model.ts';
import type { Api, Boot, Bridge, Reply, RunResult, TeamBox } from '../../src/core/protocol.ts';
import { olana } from '../bekle.ts';
import { CARSAMBA, kur } from '../core/calisma-ornek.ts';

export const kok = path.resolve(import.meta.dirname, '../..');
export const cikti = path.join(import.meta.dirname, 'cikti');
fs.mkdirSync(cikti, { recursive: true });

export interface Acilis {
  ornek?: boolean; saat?: string; klasor?: string; en?: number; boy?: number; arguman?: string[]; ortam?: Record<string, string>;
  program?: string;
  /** İlk kurulum açılsın. Verilmezse klasör daha önce kullanılmış gibi açılır ve Planım gelir. */
  ilk?: boolean;
}
export interface Uygulama { app: ElectronApplication; p: Page; klasor: string; hatalar: string[]; kapat(): Promise<void> }

/** Paketlenmiş sürüm denenecekse onun program dosyası (npm run test:paket). */
const PROGRAM = process.env.ASISTAN_PROGRAM && path.resolve(process.env.ASISTAN_PROGRAM);

/** Hatırlatma vakti gelmişse kart ana pencereden önce açılabilir, bu yüzden ilk pencereye güvenilmez. */
async function anaPencere(app: ElectronApplication) {
  for (let i = 0; i < 200; i++) {
    const p = app.windows().find((w) => w.url().endsWith('index.html'));
    if (p) return p;
    await new Promise((r) => setTimeout(r, 50));
  }
  throw Error('Ana pencere açılmadı.');
}

export async function ac(a: Acilis = {}): Promise<Uygulama> {
  const klasor = a.klasor ?? fs.mkdtempSync(path.join(os.tmpdir(), 'asistan-e2e-'));
  const program = a.program ?? PROGRAM;
  if (!a.ilk) fs.mkdirSync(path.join(klasor, 'yedekler'), { recursive: true });
  const app = await _electron.launch({
    executablePath: program ?? (electronYolu as unknown as string),
    args: [...(program ? [] : [kok]), ...(a.ornek === false ? [] : ['--ornek']), ...(a.arguman ?? [])],
    env: {
      ...(process.env as Record<string, string>), ASISTAN_TEST: '1', ASISTAN_KLASOR: klasor,
      ASISTAN_SAAT: a.saat ?? '2026-12-21T09:50:05', ...a.ortam,
    },
  });
  try {
    return await hazirla(app, a, klasor);
  } catch (error) {
    // Açılış yarıda kalırsa program açık kalıp testleri bekletmesin.
    await app.evaluate(({ app }) => app.exit()).catch(() => {});
    throw error;
  }
}
async function hazirla(app: ElectronApplication, a: Acilis, klasor: string): Promise<Uygulama> {
  const p = await anaPencere(app), hatalar: string[] = [];
  p.on('pageerror', (e) => hatalar.push(String(e)));
  p.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') hatalar.push(m.text()); });
  p.setDefaultTimeout(4000);
  await p.emulateMedia({ reducedMotion: 'reduce' });
  await p.waitForSelector('.iz .mast');
  // Pencere ilk çizimden sonra görünür olur, ondan önce kapatılamaz.
  await app.evaluate(async ({ BrowserWindow }) => {
    const win = BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().endsWith('index.html'))!;
    for (let i = 0; i < 100 && !win.isVisible(); i++) await new Promise((r) => setTimeout(r, 20));
  });
  await boyut(app, a.en ?? 1240, a.boy ?? 925);
  return {
    app, p, klasor, hatalar,
    async kapat() {
      await app.evaluate(({ app }) => app.exit()).catch(() => {});
      await app.close().catch(() => {});
      if (!a.klasor) fs.rmSync(klasor, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    },
  };
}
/** Ana pencereden ayrı açılan pencere: hatırlatma kartı ya da her yerden Hızlı ekle. */
export async function pencere(u: Uygulama, sayfa: string) {
  for (let i = 0; i < 160; i++) {
    const p = u.app.windows().find((w) => w.url().endsWith(sayfa));
    if (p) {
      p.setDefaultTimeout(4000);
      p.on('pageerror', (e) => u.hatalar.push(String(e)));
      return p;
    }
    await new Promise((r) => setTimeout(r, 50));
  }
  throw Error(sayfa + ' penceresi açılmadı');
}
/** Başka programdayken `Ctrl Alt H` ile açılan küçük pencere. */
export async function kucukPencere(u: Uygulama) {
  await u.app.evaluate(({ app }) => app.emit('second-instance', {}, ['asistan', '--hizli']));
  return pencere(u, 'quick.html');
}
/** Sayfanın iç ölçüsünü tam olarak verilen piksele getirir. */
export async function boyut(app: ElectronApplication, en: number, boy: number) {
  await app.evaluate(async ({ BrowserWindow }, [w, h]) => {
    const win = BrowserWindow.getAllWindows().find((x) => x.webContents.getURL().endsWith('index.html'))!, ic = () => win.webContents.executeJavaScript('[innerWidth, innerHeight]') as Promise<number[]>;
    win.setMinimumSize(300, 300);
    for (let i = 0; i < 4; i++) {
      const [iw, ih] = await ic(), { width, height } = win.getBounds();
      if (iw === w && ih === h) return;
      win.setBounds({ width: width + w! - iw!, height: height + h! - ih! });
      // Sayfa yeni ölçüyü görmeden yeniden ölçülürse aynı fark iki kez uygulanır.
      for (let j = 0; j < 80; j++) {
        await new Promise((r) => setTimeout(r, 20));
        const [a, b] = await ic();
        if (a !== iw || b !== ih) break;
      }
    }
  }, [en, boy]);
}
/** Yazı büyüklüğü, yüzde. Windows’un kendi ölçeği sayılmaz. */
const buyukluk = async (u: Uygulama, p: Page) => {
  const ekran = await u.app.evaluate(({ screen, BrowserWindow }) => screen.getDisplayMatching(BrowserWindow.getAllWindows()[0]!.getBounds()).scaleFactor);
  return Math.round((await p.evaluate(() => devicePixelRatio)) / ekran * 100);
};
/** Seçilen boyut pencereye biraz sonra yansır. */
export async function buyudu(u: Uygulama, p: Page, beklenen: number) {
  for (let i = 0; i < 60 && (await buyukluk(u, p)) !== beklenen; i++) await p.waitForTimeout(50);
  assert.equal(await buyukluk(u, p), beklenen);
}
/** Playwright’ın tuşları ana sürece uğramaz, bu yüzden Electron’un kendisiyle basılır. */
export const ctrl = (u: Uygulama, keyCode: string) => u.app.evaluate(({ BrowserWindow }, tus) => {
  const win = BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().endsWith('index.html'))!;
  win.webContents.sendInputEvent({ type: 'keyDown', keyCode: tus, modifiers: ['control'] });
}, keyCode);
/** Uzun listenin boyu çizimden bir kare sonra oturur. Pencere ölçüsü o kareden önce değişmiş görünür. */
export const otur = (p: Page) => p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r)))));

export const dugme = (p: Page | Locator, ad: string | RegExp) => p.getByRole('button', { name: ad, exact: typeof ad === 'string' });
type Grup = 'late' | 'day' | 'pool' | 'waiting' | 'done';
export const grup = (p: Page, id: Grup) => p.locator(`[data-group="${id}"]`);
/** Gruptaki görev satırları. Öneriler ve toplantıya katılım satırları görev değildir. */
export const satirlar = (p: Page, id: Grup) => grup(p, id).locator('.line:not(.offer,.meet)');
export const satir = (p: Page, ad: string) => p.locator('.weekwork .line', { hasText: ad });
export const sayi = async (p: Page) => [await satirlar(p, 'day').count(), await satirlar(p, 'pool').count()];
/** Arayüzün komutlarını doğrudan gönderir. Oluşan kaydın kimliğini döndürür. */
export const komut = (p: Page, c: Command) => p.evaluate(async (x) => {
  const r = await (window as unknown as { asistan: Bridge }).asistan.call('run', x) as Reply<RunResult>;
  if (!r.ok) throw Error(r.message);
  return r.value.created!;
}, c);
/** Ana süreçteki kayıtlar: ekranda görünen değil, gerçekten yazılan. */
export const kayitlar = (p: Page): Promise<State> => p.evaluate(async () => {
  const r = await (window as unknown as { asistan: Bridge }).asistan.call('boot') as Reply<Boot>;
  if (!r.ok) throw Error(r.message);
  return r.value.state;
});
/** Ana sürecin bir işlevini arayüzün yaptığı gibi çağırır. */
export async function cagir<T = unknown>(p: Page, ad: keyof Api, ...x: unknown[]): Promise<T> {
  return p.evaluate(async ([n, y]) => {
    const r = await (window as unknown as { asistan: { call: (...z: unknown[]) => Promise<Reply<unknown>> } }).asistan.call(n as string, ...(y as unknown[]));
    if (!r.ok) throw Error(r.message);
    return r.value;
  }, [ad, x] as const) as Promise<T>;
}
/** GitLab bağlanınca ekibin işleri Planım ile Takvim için arkada okunur. Bitmesi beklenir ki sonra sayılan istekler denemenin kendisinin olsun. */
export async function arkadaOkundu(p: Page, git: { istekler: unknown[] }) {
  await olana(async () => { const { status, team } = await cagir<TeamBox>(p, 'openTeam', false); return !status.reading && !!(team || status.problem); }, 'arkadaki ekip okuması bitti', 8000);
  for (let n = -1; n !== git.istekler.length;) {
    n = git.istekler.length;
    await new Promise((r) => setTimeout(r, 80));
  }
}
/** Tarayıcı açılmaz, pano değişmez. Açılacak adresler ve yazılacak metinler burada birikir. */
export const disariyiTut = ({ app }: Uygulama) => app.evaluate(({ shell, clipboard }) => {
  const g = globalThis as { acilan?: string[]; pano?: string[] }, acilan: string[] = (g.acilan = []), pano: string[] = (g.pano = []);
  shell.openExternal = async (url) => void acilan.push(url);
  clipboard.writeText = (async (x: string) => void pano.push(x)) as never;
  clipboard.readText = (async () => pano.at(-1) ?? '') as never;
});
/** Tarayıcıda açılan adresler ve panoya yazılanlar. */
export const acilanlar = (u: Uygulama) => u.app.evaluate(() => (globalThis as { acilan?: string[] }).acilan!);
export const pano = (u: Uygulama) => u.app.evaluate(() => (globalThis as { pano?: string[] }).pano!);
/** Günün satırları, ekrandaki sırasıyla. */
export const gunun = (s: State, gun: string) => Object.values(s.workEntries).filter((e) => e.day === gun).sort((x, y) => x.pos - y.pos);
/** Çalışma günlüğünün temsili on günüyle açar: 14 – 23 Aralık. */
export async function gunlukAc(a: Acilis = {}, secim?: { ilki?: boolean }): Promise<Uygulama> {
  const u = await ac({ ornek: false, saat: `${CARSAMBA}T18:00:05`, ...a }), adimlar = kur(secim);
  for (let adim = adimlar.next(); !adim.done;) adim = adimlar.next(await komut(u.p, adim.value));
  return u;
}
/** Pencerede yakalanmamış hata ya da uyarı yok. Son tıklamadan sonra geç gelen hata da beklenir. */
export async function temiz({ p, hatalar }: Uygulama) {
  await p.evaluate(() => new Promise((r) => setTimeout(r, 60)));
  assert.deepEqual(hatalar, []);
}
/** Halka süre formunu açar, “Sadece bitir” görevi günlüğe yazmadan tamamlar. */
export async function bitir(p: Page, ad: string) {
  await dugme(p, `Tamamla, ${ad}`).click();
  await dugme(p, 'Sadece bitir').click();
  await p.locator('.logform').waitFor({ state: 'detached' });
}
