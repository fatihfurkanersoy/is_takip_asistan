import path from 'node:path';
import { app, BrowserWindow } from 'electron';
await app.whenReady();
const win = new BrowserWindow({ webPreferences: { preload: path.join(import.meta.dirname, '../preload/index.cjs'), sandbox: true, contextIsolation: true } });
await win.loadFile(path.join(import.meta.dirname, '../ui/index.html'));
