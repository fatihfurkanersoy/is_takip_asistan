import fs from 'node:fs';
import path from 'node:path';
import { app, BrowserWindow, screen, type BrowserWindowConstructorOptions, type Display, type Rectangle, type WebPreferences } from 'electron';
import { autoTextSize } from '../core/settings.ts';
import { asset, fakeScreen, folder, testing } from './env.ts';
import { pageUrl } from './pages.ts';

const BOUNDS_FILE = path.join(folder, 'pencere.json');
/** Tasarımdaki üst çubuk 67 pikseldir. Alt çizgisi görünür kalsın diye düğmeler bir piksel kısa. */
const MAST = 66;
const OUTSIDE = { x: -4000, y: -4000 };

/** Bütün pencerelerin ortak ve değiştirilmeyen güvenlik ayarları. */
export function createWindow(page: string, options: BrowserWindowConstructorOptions, preferences: WebPreferences = {}) {
  const win = new BrowserWindow({
    show: false,
    backgroundColor: '#0e1117',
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

interface Saved { bounds: Rectangle | null; maximized: boolean; scaled: boolean }
function readSaved(): Saved {
  try {
    const { bounds, maximized, scaled } = JSON.parse(fs.readFileSync(BOUNDS_FILE, 'utf8')) as Saved;
    const { x, y, width, height } = bounds!;
    if (![x, y, width, height].every(Number.isInteger)) throw Error('okunamadı');
    // Ekran değiştiyse pencere görünmeyen bir yerde açılmasın.
    const area = screen.getDisplayMatching(bounds!).workArea;
    const visible = x < area.x + area.width - 80 && x + width > area.x + 80 && y >= area.y - 10 && y < area.y + area.height - 40;
    return { bounds: visible ? bounds : null, maximized: maximized === true, scaled: scaled === true };
  } catch {
    return { bounds: null, maximized: false, scaled: false };
  }
}

interface Zooming {
  /** Verilen ekrandaki yazı büyüklüğü, kat olarak. */
  scaleOn(display: Display): number;
  /** Ctrl +, Ctrl −, Ctrl 0 ve Ctrl ile fare tekerleği. */
  onStep(step: 1 | -1 | 0): void;
}
const mast = (scale: number) => ({ color: '#12161e', symbolColor: '#b1bdcd', height: Math.round(MAST * scale) });

export function createMainWindow({ scaleOn, onStep }: Zooming) {
  const { bounds, maximized, scaled } = readSaved(), display = bounds ? screen.getDisplayMatching(bounds) : screen.getPrimaryDisplay();
  const { workArea: area } = display, scale = scaleOn(display);
  // Yazı büyüyünce düzen sıkışmasın diye ilk ölçü de büyür. 1.1.0’ın kaydettiği pencereye bir kez aynısı yapılır.
  const grow = (n: number, most: number) => Math.min(Math.round(n * scale), most);
  const place = !bounds ? { width: grow(1240, area.width), height: grow(925, area.height) } : scaled ? bounds : {
    x: Math.max(area.x, Math.min(bounds.x, area.x + area.width - grow(bounds.width, area.width))),
    y: Math.max(area.y, Math.min(bounds.y, area.y + area.height - grow(bounds.height, area.height))),
    width: grow(bounds.width, area.width), height: grow(bounds.height, area.height),
  };
  const win = createWindow('index.html', { ...place, minWidth: grow(420, area.width), minHeight: grow(480, area.height), titleBarStyle: 'hidden', titleBarOverlay: mast(scale) }, { zoomFactor: scale });
  if (maximized) win.maximize();
  const remember = () => {
    if (testing || win.isMinimized()) return;
    try {
      fs.writeFileSync(BOUNDS_FILE, JSON.stringify({ bounds: win.getNormalBounds(), maximized: win.isMaximized(), scaled: true } satisfies Saved));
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
/** Yazı büyüyünce ana pencerenin düğmeleri üst çubukla aynı yükseklikte kalır, pencere düzeni bozacak kadar daralamaz. */
export function fitFrame(win: BrowserWindow, scale: number) {
  const { workArea: area } = screen.getDisplayMatching(win.getBounds());
  if (!testing) win.setMinimumSize(Math.min(Math.round(420 * scale), area.width), Math.min(Math.round(480 * scale), area.height));
  if (process.platform !== 'darwin') win.setTitleBarOverlay(mast(scale));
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
