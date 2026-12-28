// Üç parçayı derler: arayüz (Svelte), ana süreç ve korumalı köprü (preload).
import path from 'node:path';
import { build, type InlineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';

export const kok = path.resolve(import.meta.dirname, '..');
const ortak = { configFile: false, logLevel: 'warn' } as const satisfies InlineConfig;

export const arayuz = (): InlineConfig => ({
  ...ortak,
  root: path.join(kok, 'src/ui'),
  base: './',
  plugins: [svelte({ configFile: path.join(kok, 'svelte.config.js') })],
  build: {
    outDir: path.join(kok, 'out/ui'),
    emptyOutDir: true,
    target: 'chrome150',
    assetsInlineLimit: 0,
    modulePreload: { polyfill: false },
    // Uyarının sınırı ağdan inen sayfalar içindir, bu dosyalar bilgisayardan okunur. Ekranları ayrı dosyalara bölmek açılışı hızlandırmadı (Docs/Teknoloji.md). Sınır kalkmaz: beklenmedik bir büyüme yine görünür.
    chunkSizeWarningLimit: 700,
    rolldownOptions: { input: ['index', 'quick', 'reminder'].map((ad) => path.join(kok, 'src/ui', ad + '.html')) },
  },
});

export const anaSurec = (): InlineConfig => ({
  ...ortak,
  root: kok,
  ssr: { noExternal: true },
  build: {
    ssr: 'src/main/index.ts',
    outDir: path.join(kok, 'out/main'),
    emptyOutDir: true,
    target: 'node24',
    minify: false,
    rolldownOptions: { external: ['electron'], output: { format: 'es', entryFileNames: 'index.js' } },
  },
});

export const kopru = (): InlineConfig => ({
  ...ortak,
  root: kok,
  ssr: { noExternal: true },
  build: {
    ssr: 'src/preload/index.ts',
    outDir: path.join(kok, 'out/preload'),
    emptyOutDir: true,
    target: 'node24',
    minify: false,
    rolldownOptions: { external: ['electron'], output: { format: 'cjs', entryFileNames: 'index.cjs' } },
  },
});

export async function derle() {
  await Promise.all([build(arayuz()), build(anaSurec()), build(kopru())]);
}

if (import.meta.main) {
  const basla = performance.now();
  await derle();
  console.log(`Derlendi (${Math.round(performance.now() - basla)} ms)`);
}
