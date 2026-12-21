import path from 'node:path';
import { app, BrowserWindow, dialog, ipcMain, shell } from 'electron';
import { Refusal } from '../core/commands.ts';
import { dayAt } from '../core/dates.ts';
import type { Api, Push, Reply } from '../core/protocol.ts';
import type { Desktop } from './desktop.ts';
import { folder, now, shift } from './env.ts';
import { log } from './log.ts';
import { isOurs } from './pages.ts';
import type { Records } from './records.ts';
import { inspectBackup } from './store.ts';

export function broadcast(event: Push) {
  for (const win of BrowserWindow.getAllWindows()) win.webContents.send('asistan', event);
}
const FILTERS = [{ name: 'Asistan yedeği', extensions: ['db'] }];

export function serveApi(records: Records, desktop: Desktop) {
  let message = records.own.recovered;
  let picked: string | null = null;
  records.onChange = (changes) => broadcast({ type: 'changes', rev: records.store.rev, changes, undo: records.store.undoInfo });

  const apiFor = (win: BrowserWindow | null): Api => ({
    boot() {
      const { store, settings, demo } = records, once = message;
      message = null;
      return {
        rev: store.rev, state: store.state, undo: store.undoInfo, settings, status: desktop.status, place: desktop.takePlace(win),
        shift, demo, version: app.getVersion(), folder, message: once,
      };
    },
    run: (command) => records.store.run(command),
    undo: () => records.store.undo(),
    redo: () => records.store.redo(),
    rewind: (entry) => records.store.rewind(entry),
    history: (query) => records.store.history(query),
    settings(patch) {
      const before = records.settings, settings = records.saveSettings(patch);
      broadcast({ type: 'settings', settings });
      desktop.apply(before);
      return settings;
    },
    demo(on) {
      records.setDemo(on);
      broadcast({ type: 'reload' });
    },
    openLink(url) {
      const target = URL.parse(url);
      if (!target || !['https:', 'http:'].includes(target.protocol)) throw new Refusal('Bu bağlantı açılamıyor.');
      void shell.openExternal(target.href);
    },

    async backup() {
      const { canceled, filePath } = await dialog.showSaveDialog(win!, {
        title: 'Yedeği nereye kaydedelim?', filters: FILTERS, defaultPath: path.join(app.getPath('documents'), `Asistan yedeği ${dayAt(now())}.db`),
      });
      if (canceled || !filePath) return null;
      records.own.backupTo(filePath);
      return path.basename(filePath);
    },
    async pickBackup() {
      const { canceled, filePaths } = await dialog.showOpenDialog(win!, {
        title: 'Yedek dosyasını seç', filters: FILTERS, defaultPath: path.join(folder, 'yedekler'), properties: ['openFile'],
      });
      picked = null;
      if (canceled || !filePaths[0]) return null;
      const info = inspectBackup(filePaths[0]);
      picked = filePaths[0];
      return { name: path.basename(picked), ...info };
    },
    restore() {
      if (!picked) throw new Refusal('Önce bir yedek seç.');
      const before = records.settings;
      records.restore(picked);
      picked = null;
      desktop.apply(before);
      broadcast({ type: 'reload' });
    },
    async openFolder() {
      const failed = await shell.openPath(folder);
      if (failed) throw new Refusal('Klasör açılamadı.');
    },

    cards: () => desktop.cards,
    card: (key, action) => desktop.answer(key, action),
    tryReminder: () => desktop.sample(),
    fit: (height) => desktop.fit(win, height),
  });

  ipcMain.handle('asistan', async (event, method: keyof Api, args: unknown[]): Promise<Reply> => {
    const api = apiFor(BrowserWindow.fromWebContents(event.sender));
    if (!isOurs(event.senderFrame?.url) || !Object.hasOwn(api, method)) return { ok: false, message: 'Bu istek kabul edilmedi.' };
    try {
      return { ok: true, value: await (api[method] as (...args: unknown[]) => unknown)(...args) };
    } catch (error) {
      if (error instanceof Refusal) return { ok: false, message: error.message };
      log(method, error);
      return { ok: false, message: 'Bir sorun oluştu, değişiklik kaydedilmedi.' };
    }
  });
}
