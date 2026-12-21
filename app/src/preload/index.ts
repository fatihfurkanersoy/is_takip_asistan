import { contextBridge } from 'electron';
contextBridge.exposeInMainWorld('asistan', { surum: 1 });
