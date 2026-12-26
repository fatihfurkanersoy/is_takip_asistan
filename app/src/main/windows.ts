import fs from 'node:fs';
import path from 'node:path';
import { app, BrowserWindow, screen, type BrowserWindowConstructorOptions, type Display, type Rectangle, type WebPreferences } from 'electron';
import { autoTextSize, type Theme } from '../core/settings.ts';
import { asset, fakeScreen, system, testing } from './env.ts';
import { pageUrl } from './pages.ts';

const BOUNDS_FILE = path.join(system, 'pencere.json');
/** Üst çubuk 55 pikseldir. Alt çizgisi görünür kalsın diye düğmeler bir piksel kısa. */
const MAST = 54;
const OUTSIDE = { x: -4000, y: -4000 };
/** Sayfa çizilmeden önce görünen zemin ile üst çubuğun rengi. tasarim.css’teki --ground, --surface, --mast ve --sub ile aynıdır. */
export const SHADES = {
  light: { page: '#eff2f7', small: '#ffffff', mast: '#fdfdff', symbol: '#47576f' },
  dark: { page: '#0e1117', small: '#171c25', mast: '#12161e', symbol: '#b1bdcd' },
} as const satisfies Record<Theme, object>;

/** Bütün pencerelerin ortak ve değiştirilmeyen güvenlik ayarları. */
export function createWindow(page: string, options: BrowserWindowConstructorOptions, preferences: WebPreferences = {}) {
  const win = new BrowserWindow({
    show: false,
    title: 'Asistan',
    ...(!app.isPackaged && { icon: asset(process.platform === 'win32' ? 'simge.ico' : 'simge.png') }),
    ...options,
    ...(testing && { ...OUTSIDE, skipTaskbar: true }),
    webPreferences: {
      ...preferences,
      preload: path.join(import.meta.dirname, '../preload/index.cjs'),
      contextIsolation: true, sandbox: true, nodeIntegration: false, webviewTag: false, spellcheck: false,
      backgroundThrottling: !testing,
    },
  });
  if (testing) win.webContents.setAudioMuted(true);
  void win.loadURL(pageUrl(page));
  return win;
}

/** Yeni pencere açmayı ve başka adrese gitmeyi kapatır. Dış bağlantılar yalnız api.openLink ile açılır. */
export function lockNavigation() {
  app.on('web-contents-created', (_, contents) => {
    contents.setWindowOpenHandler(() => ({ action: 'deny' }));
    contents.on('will-navigate', (event) => event.preventDefault());
    contents.on('will-attach-webview', (event) => event.preventDefault());
  });
}

/** Ekrana uyan yazı boyutu, yüzde. */
export function textSizeOn({ size }: Display) {
  const [width, height] = fakeScreen ?? [size.width, size.height];
  return autoTextSize(width!, height!);
}

interface Saved { bounds: Rectangle | null; maximized: boolean }
function readSaved(): Saved {
  try {
    const { bounds, maximized } = JSON.parse(fs.readFileSync(BOUNDS_FILE, 'utf8')) as Saved;
    const { x, y, width, height } = bounds!;
    if (![x, y, width, height].every(Number.isInteger)) throw Error('okunamadı');
    // Ekran değiştiyse pencere görünmeyen bir yerde açılmasın.
    const area = screen.getDisplayMatching(bounds!).workArea;
    const visible = x < area.x + area.width - 80 && x + width > area.x + 80 && y >= area.y - 10 && y < area.y + area.height - 40;
    return { bounds: visible ? bounds : null, maximized: maximized === true };
  } catch {
    return { bounds: null, maximized: false };
  }
}

interface Frame {
  theme: Theme;
  /** Verilen ekrandaki yazı büyüklüğü, kat olarak. */
  scaleOn(display: Display): number;
  /** Ctrl +, Ctrl −, Ctrl 0 ve Ctrl ile fare tekerleği. */
  onStep(step: 1 | -1 | 0): void;
}
const mast = (scale: number, theme: Theme) => ({ color: SHADES[theme].mast, symbolColor: SHADES[theme].symbol, height: Math.round(MAST * scale) });

export function createMainWindow({ theme, scaleOn, onStep }: Frame) {
  const { bounds, maximized } = readSaved(), display = bounds ? screen.getDisplayMatching(bounds) : screen.getPrimaryDisplay();
  const { workArea: area } = display, scale = scaleOn(display);
  // Yazı büyüyünce düzen sıkışmasın diye ilk ölçü de büyür.
  const grow = (n: number, most: number) => Math.min(Math.round(n * scale), most);
  const place = bounds ?? { width: grow(1240, area.width), height: grow(925, area.height) };
  const win = createWindow('index.html', {
    ...place, minWidth: grow(420, area.width), minHeight: grow(480, area.height),
    backgroundColor: SHADES[theme].page, titleBarStyle: 'hidden', titleBarOverlay: mast(scale, theme),
  }, { zoomFactor: scale });
  if (maximized) win.maximize();
  const remember = () => {
    if (testing || win.isMinimized()) return;
    try {
      fs.writeFileSync(BOUNDS_FILE, JSON.stringify({ bounds: win.getNormalBounds(), maximized: win.isMaximized() } satisfies Saved));
    } catch {
      // Konum hatırlanamazsa pencere bir sonraki sefer varsayılan yerinde açılır.
    }
  };
  win.on('close', remember);
  win.on('hide', remember);

  const { webContents } = win;
  webContents.on('zoom-changed', (_, direction) => onStep(direction === 'in' ? 1 : -1));
  webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown' || !(input.control || input.meta) || input.alt) return;
    const step = ({ '+': 1, '=': 1, '-': -1, 0: 0 } as const)[input.key];
    if (step === undefined) return;
    event.preventDefault();
    onStep(step);
  });
  return win;
}
/** Ana pencerenin düğmeleri üst çubukla aynı yükseklikte ve renkte kalır, yazı büyüyünce pencere düzeni bozacak kadar daralamaz. */
export function fitFrame(win: BrowserWindow, scale: number, theme: Theme) {
  const { workArea: area } = screen.getDisplayMatching(win.getBounds());
  if (!testing) win.setMinimumSize(Math.min(Math.round(420 * scale), area.width), Math.min(Math.round(480 * scale), area.height));
  if (process.platform !== 'darwin') win.setTitleBarOverlay(mast(scale, theme));
}
export function reveal(win: BrowserWindow) {
  if (testing) return win.showInactive();
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
}
/** Küçük pencerenin içini tam bu ölçüye getirir. Windows çerçevesiz pencereye de birkaç piksel pay ekler, o pay düşülür. */
export function place(win: BrowserWindow, bounds: Rectangle) {
  const { x, y, width, height } = testing ? { ...bounds, ...OUTSIDE } : bounds, outer = win.getBounds(), inner = win.getContentBounds();
  win.setBounds({ x: x + outer.x - inner.x, y: y + outer.y - inner.y, width: width + outer.width - inner.width, height: height + outer.height - inner.height });
}
