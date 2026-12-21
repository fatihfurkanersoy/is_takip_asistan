import { app, BrowserWindow, ipcMain, shell } from 'electron';
import { Refusal } from '../core/commands.ts';
import type { Api, Push, Reply } from '../core/protocol.ts';
import { folder, shift } from './env.ts';
import { log } from './log.ts';
import { isOurs } from './pages.ts';
import type { Records } from './records.ts';

export function broadcast(event: Push) {
  for (const win of BrowserWindow.getAllWindows()) win.webContents.send('asistan', event);
}

export function serveApi(records: Records) {
  let message = records.own.recovered;
  records.onChange = (changes) => broadcast({ type: 'changes', rev: records.store.rev, changes, undo: records.store.undoInfo });

  const api: Api = {
    boot() {
      const { store, settings, demo } = records, once = message;
      message = null;
      return {
        rev: store.rev, state: store.state, undo: store.undoInfo, settings, shift, demo, version: app.getVersion(), folder, message: once,
      };
    },
    run: (command) => records.store.run(command),
    undo: () => records.store.undo(),
    redo: () => records.store.redo(),
    rewind: (entry) => records.store.rewind(entry),
    history: (query) => records.store.history(query),
    settings(patch) {
      const settings = records.saveSettings(patch);
      broadcast({ type: 'settings', settings });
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
  };

  ipcMain.handle('asistan', async (event, method: keyof Api, args: unknown[]): Promise<Reply> => {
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
