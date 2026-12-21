// Arayüz dosyalarını asistan://app/ adresinden sunar. Ağdan hiçbir şey yüklenmez.
import fs from 'node:fs/promises';
import path from 'node:path';
import { protocol, session } from 'electron';
import { devServer } from './env.ts';

const ORIGIN = 'asistan://app/';
const ROOT = path.join(import.meta.dirname, '../ui');
const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.wav': 'audio/wav',
};
const POLICY = [
  "default-src 'none'", "script-src 'self'", "style-src 'self'", "style-src-attr 'unsafe-inline'", "img-src 'self' data:",
  "font-src 'self'", "media-src 'self'", "base-uri 'none'", "form-action 'none'", "frame-ancestors 'none'",
].join('; ');

const base = devServer ?? ORIGIN;
export const pageUrl = (name = 'index.html') => new URL(name, base).href;
export const isOurs = (url: string | undefined) => !!url?.startsWith(base);

/** app hazır olmadan önce çağrılmalı. */
export function registerScheme() {
  protocol.registerSchemesAsPrivileged([{ scheme: 'asistan', privileges: { standard: true, secure: true } }]);
}

export function servePages() {
  protocol.handle('asistan', async (request) => {
    const file = path.normalize(path.join(ROOT, decodeURIComponent(new URL(request.url).pathname)));
    if (!file.startsWith(ROOT + path.sep)) return new Response(null, { status: 403 });
    try {
      return new Response(await fs.readFile(file), {
        headers: {
          'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream',
          'content-security-policy': POLICY, 'x-content-type-options': 'nosniff',
        },
      });
    } catch {
      return new Response(null, { status: 404 });
    }
  });
  const { defaultSession } = session;
  defaultSession.setPermissionRequestHandler((_, __, done) => done(false));
  defaultSession.setPermissionCheckHandler(() => false);
  if (!devServer) {
    const network = { urls: ['http://*/*', 'https://*/*', 'ws://*/*', 'wss://*/*'] };
    defaultSession.webRequest.onBeforeRequest(network, (_, done) => done({ cancel: true }));
  }
}
