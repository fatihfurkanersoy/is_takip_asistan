import fs from 'node:fs';
import path from 'node:path';
import { app, BrowserWindow, screen, type BrowserWindowConstructorOptions, type Rectangle } from 'electron';
import { folder, testing } from './env.ts';
import { pageUrl } from './pages.ts';

const BOUNDS_FILE = path.join(folder, 'pencere.json');
/** Tasarımdaki üst çubuk 67 pikseldir. Alt çizgisi görünür kalsın diye düğmeler bir piksel kısa. */
const MAST = 66;

/** Bütün pencerelerin ortak ve değiştirilmeyen güvenlik ayarları. */
export function createWindow(page: string, options: BrowserWindowConstructorOptions) {
  const win = new BrowserWindow({
    show: false,
    backgroundColor: '#0c1015',
    title: 'Asistan',
    ...options,
    ...(testing && { x: -4000, y: -4000, skipTaskbar: true }),
    webPreferences: {
      preload: path.join(import.meta.dirname, '../preload/index.cjs'),
      contextIsolation: true, sandbox: true, nodeIntegration: false, webviewTag: false, spellcheck: false,
      backgroundThrottling: !testing,
    },
  });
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

interface Saved { bounds: Rectangle; maximized: boolean }
function savedBounds(): Saved | null {
  try {
    const saved = JSON.parse(fs.readFileSync(BOUNDS_FILE, 'utf8')) as Saved;
    const { x, y, width, height } = saved.bounds;
    if (![x, y, width, height].every(Number.isInteger)) return null;
    // Ekran değiştiyse pencere görünmeyen bir yerde açılmasın.
    const area = screen.getDisplayMatching(saved.bounds).workArea;
    const visible = x < area.x + area.width - 80 && x + width > area.x + 80 && y >= area.y - 10 && y < area.y + area.height - 40;
    return visible ? saved : null;
  } catch {
    return null;
  }
}

export function createMainWindow() {
  const area = screen.getPrimaryDisplay().workAreaSize, saved = savedBounds();
  const win = createWindow('index.html', {
    width: Math.min(1240, area.width), height: Math.min(925, area.height), ...saved?.bounds,
    minWidth: 420, minHeight: 480,
    titleBarStyle: 'hidden',
    titleBarOverlay: { color: '#10151b', symbolColor: '#abb4bf', height: MAST },
  });
  if (saved?.maximized) win.maximize();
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
  return win;
}
export function reveal(win: BrowserWindow) {
  if (testing) return win.showInactive();
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
}
