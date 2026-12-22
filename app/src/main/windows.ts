import fs from 'node:fs';
import path from 'node:path';
import { app, BrowserWindow, screen, type BrowserWindowConstructorOptions, type Rectangle, type WebPreferences } from 'electron';
import { asset, folder, testing } from './env.ts';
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

interface Saved { bounds: Rectangle | null; maximized: boolean; zoom: number }
function readSaved(): Saved {
  try {
    const { bounds, maximized, zoom = 0 } = JSON.parse(fs.readFileSync(BOUNDS_FILE, 'utf8')) as Saved;
    const { x, y, width, height } = bounds!;
    if (![x, y, width, height].every(Number.isInteger) || !Number.isFinite(zoom)) throw Error('okunamadı');
    // Ekran değiştiyse pencere görünmeyen bir yerde açılmasın.
    const area = screen.getDisplayMatching(bounds!).workArea;
    const visible = x < area.x + area.width - 80 && x + width > area.x + 80 && y >= area.y - 10 && y < area.y + area.height - 40;
    return { bounds: visible ? bounds : null, maximized: maximized === true, zoom: Math.max(-2, Math.min(4, zoom)) };
  } catch {
    return { bounds: null, maximized: false, zoom: 0 };
  }
}

export function createMainWindow() {
  const area = screen.getPrimaryDisplay().workAreaSize, saved = readSaved(), overlay = { color: '#12161e', symbolColor: '#b1bdcd' };
  let { zoom } = saved;
  const win = createWindow('index.html', {
    width: Math.min(1240, area.width), height: Math.min(925, area.height), ...saved.bounds,
    minWidth: 420, minHeight: 480,
    titleBarStyle: 'hidden',
    titleBarOverlay: { ...overlay, height: MAST },
  });
  if (saved.maximized) win.maximize();
  const remember = () => {
    if (testing || win.isMinimized()) return;
    try {
      fs.writeFileSync(BOUNDS_FILE, JSON.stringify({ bounds: win.getNormalBounds(), maximized: win.isMaximized(), zoom } satisfies Saved));
    } catch {
      // Konum hatırlanamazsa pencere bir sonraki sefer varsayılan yerinde açılır.
    }
  };
  win.on('close', remember);
  win.on('hide', remember);

  /** Ctrl + ve Ctrl - ile yazılar büyür. Pencere düğmeleri üst çubukla aynı yükseklikte kalır. */
  const { webContents } = win;
  const applyZoom = () => {
    webContents.setZoomLevel(zoom);
    if (process.platform !== 'darwin') win.setTitleBarOverlay({ ...overlay, height: Math.round(MAST * webContents.getZoomFactor()) });
  };
  const changeZoom = (step: number) => {
    zoom = step ? Math.max(-2, Math.min(4, zoom + step)) : 0;
    applyZoom();
  };
  webContents.on('did-finish-load', applyZoom);
  webContents.on('zoom-changed', (_, direction) => changeZoom(direction === 'in' ? 0.5 : -0.5));
  webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown' || !(input.control || input.meta) || input.alt) return;
    const step = ({ '+': 0.5, '=': 0.5, '-': -0.5, 0: 0 } as Record<string, number>)[input.key];
    if (step === undefined) return;
    event.preventDefault();
    changeZoom(step);
  });
  return win;
}
export function reveal(win: BrowserWindow) {
  if (testing) return win.showInactive();
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
}
/** Küçük pencereyi içeriği kadar büyütür. Denemede pencere ekranın dışında kalır. */
export const place = (win: BrowserWindow, bounds: Rectangle) => win.setBounds(testing ? { ...bounds, ...OUTSIDE } : bounds);
