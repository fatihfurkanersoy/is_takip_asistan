// Geliştirme: arayüz anında yenilenir, ana süreç değişince uygulama yeniden başlar.
import { spawn, type ChildProcess } from 'node:child_process';
import { build, createServer, type InlineConfig } from 'vite';
import electron from 'electron';
import { anaSurec, arayuz, kok, kopru } from './derle.ts';

const sunucu = await createServer({ ...arayuz(), server: { port: 5178, strictPort: true } });
await sunucu.listen();
const adres = sunucu.resolvedUrls!.local[0]!;

let surec: ChildProcess | undefined;
let bekle: NodeJS.Timeout | undefined;
function baslat() {
  clearTimeout(bekle);
  bekle = setTimeout(() => {
    surec?.removeAllListeners('exit');
    surec?.kill();
    surec = spawn(electron as unknown as string, [kok, ...process.argv.slice(2)], {
      stdio: 'inherit',
      env: { ...process.env, ASISTAN_ARAYUZ: adres },
    });
    surec.on('exit', () => sunucu.close().then(() => process.exit()));
  }, 150);
}

const izle = async (ayar: InlineConfig) => {
  const izleyici = await build({ ...ayar, build: { ...ayar.build, watch: {} } });
  if ('on' in izleyici) izleyici.on('event', (olay) => { if (olay.code === 'END') baslat(); });
};
await Promise.all([izle(anaSurec()), izle(kopru())]);
