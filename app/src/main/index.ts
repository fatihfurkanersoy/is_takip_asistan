import path from 'node:path';
import { app, dialog, Menu } from 'electron';
import { serveApi } from './api.ts';
import { Desktop } from './desktop.ts';
import { devServer, folder, now, QUICK, startWithDemo, testing } from './env.ts';
import { Links } from './links.ts';
import { log } from './log.ts';
import { registerScheme, servePages } from './pages.ts';
import { Records } from './records.ts';
import { lockNavigation } from './windows.ts';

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
  if (process.platform !== 'darwin' && !devServer) Menu.setApplicationMenu(null);

  const links = new Links(records), desktop = new Desktop(records, links);
  serveApi(records, desktop, links);
  desktop.start();
  app.on('second-instance', (_, args) => (args.includes(QUICK) ? desktop.quick() : desktop.open()));
  app.on('activate', () => desktop.open());
  app.on('will-quit', () => {
    links.stop();
    records.close();
  });
  if (process.argv.includes(QUICK)) desktop.quick();
}
