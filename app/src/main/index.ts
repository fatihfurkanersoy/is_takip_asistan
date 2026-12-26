import { app, BrowserWindow, dialog, Menu } from 'electron';
import { serveApi } from './api.ts';
import { Desktop } from './desktop.ts';
import { devServer, folder, now, QUICK, startWithDemo, system, testing } from './env.ts';
import { Links } from './links.ts';
import { log } from './log.ts';
import { registerScheme, servePages } from './pages.ts';
import { Records } from './records.ts';
import { finish, isUpdate, sweep } from './update.ts';
import { lockNavigation } from './windows.ts';

app.setPath('userData', system);
app.setAppUserModelId('app.asistan');
app.commandLine.appendSwitch('lang', 'tr');
app.commandLine.appendSwitch('disable-background-networking');
if (testing) app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion');
process.on('uncaughtException', (error) => log('beklenmeyen', error));
process.on('unhandledRejection', (error) => log('beklenmeyen', error));

registerScheme();
if (app.requestSingleInstanceLock()) {
  const updating = isUpdate(system, app.getVersion());
  if (updating) sweep(system);
  void app.whenReady().then(() => start(updating));
} else app.quit();

function start(updating: boolean) {
  let records: Records;
  try {
    records = new Records(folder, now, { updating, log });
    if (updating) finish(system, app.getVersion());
  } catch (error) {
    log('kayıtlar', error);
    dialog.showErrorBox('Asistan açılamadı', error instanceof Error ? error.message : String(error));
    return app.quit();
  }
  if (startWithDemo) records.setDemo(true);

  lockNavigation();
  servePages(() => records.settings);
  if (process.platform !== 'darwin' && !devServer) Menu.setApplicationMenu(null);

  const links = new Links(records), desktop = new Desktop(records, links);
  serveApi(records, desktop, links);
  desktop.start();
  app.on('second-instance', (_, args) => (args.includes(QUICK) ? desktop.quick() : desktop.open()));
  app.on('activate', () => desktop.open());
  // Kendi pencereleri arasında geçiş uygulamadan çıkmak sayılmaz. Yalnız yeni iş formundan dönüş işine yarar.
  app.on('browser-window-blur', () => setImmediate(() => { if (!BrowserWindow.getFocusedWindow()) links.pool.blur(); }));
  app.on('browser-window-focus', () => {
    links.pool.focus();
    void links.keepFresh();
  });
  app.on('will-quit', () => {
    links.stop();
    records.close();
  });
  if (process.argv.includes(QUICK)) desktop.quick();
}
