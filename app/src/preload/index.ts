import { contextBridge, ipcRenderer } from 'electron';
import type { Bridge } from '../core/protocol.ts';

const bridge: Bridge = {
  call: (method, ...args) => ipcRenderer.invoke('asistan', method, args),
  on: (listener) => void ipcRenderer.on('asistan', (_, event) => listener(event)),
};
contextBridge.exposeInMainWorld('asistan', bridge);
