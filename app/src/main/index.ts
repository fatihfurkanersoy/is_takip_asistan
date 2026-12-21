import path from 'node:path';
import { app, BrowserWindow, dialog, Menu } from 'electron';
import { serveApi } from './api.ts';
import { devServer, folder, now, startWithDemo, testing } from './env.ts';
import { log } from './log.ts';
import { registerScheme, servePages } from './pages.ts';
import { Records } from './records.ts';
import { createMainWindow, lockNavigation, reveal } from './windows.ts';

app.setPath('userData', path.join(folder, 'sistem'));
app.setAppUserModelId('app.asistan');
app.commandLine.appendSwitch('lang', 'tr');
app.commandLine.appendSwitch('disable-background-networking');
if (testing) app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion');
process.on('uncaughtException', (error) => log('beklenmeyen', error));
process.on('unhandledRejection', (error) => log('beklenmeyen', error));

registerScheme();
if (app.requestSingleInstanceLock()) void app.whenReady().then(start);
else app.quit();

function start() {
  let records: Records;
  try {
    records = new Records(folder, now);
  } catch (error) {
    log('kayıtlar', error);
    dialog.showErrorBox('Asistan açılamadı', error instanceof Error ? error.message : String(error));
    return app.quit();
  }
  if (startWithDemo) records.setDemo(true);

  lockNavigation();
  servePages();
  serveApi(records);
  if (process.platform !== 'darwin' && !devServer) Menu.setApplicationMenu(null);

  let win: BrowserWindow | null = null;
  const open = () => {
    if (win && !win.isDestroyed()) return reveal(win);
    const created = (win = createMainWindow());
    created.once('ready-to-show', () => reveal(created));
  };
  open();
  app.on('second-instance', open);
  app.on('activate', open);
  app.on('window-all-closed', () => app.quit());
  app.on('will-quit', () => records.close());
}
