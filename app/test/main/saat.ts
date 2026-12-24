// Elle ilerleyen saat. Süresi gelen işler sırayla çalışır, gerçek saniyeler beklenmez.
import { setTimeout as bekle } from 'node:timers/promises';
import type { Clock } from '../../src/main/clock.ts';

export interface ElSaati extends Clock {
  simdi: number;
  /** Saati ilerletir. Süresi gelen her işten sonra yerel sunucuların yanıtına yer bırakılır. */
  ilerle(ms: number): Promise<void>;
  /** Süresi dolmamış beklemeler. */
  readonly bekleyen: number;
}
/** `durul`, yanıtlanmakta olan isteklerin bitmesini bekler. */
export function elSaati(baslangic: number, durul: () => Promise<void> = async () => { await bekle(3); }): ElSaati {
  const isler = new Map<number, { an: number; is: () => void }>();
  let simdi = baslangic, sira = 0;
  const siradaki = (son: number) => [...isler].filter(([, x]) => x.an <= son).sort((a, b) => a[1].an - b[1].an || a[0] - b[0])[0];
  return {
    get simdi() { return simdi; },
    set simdi(an) { simdi = an; },
    now: () => simdi,
    after(ms, is) {
      const no = ++sira;
      isler.set(no, { an: simdi + ms, is });
      return () => void isler.delete(no);
    },
    async ilerle(ms) {
      const son = simdi + ms;
      await durul();
      for (let x = siradaki(son); x; x = siradaki(son)) {
        isler.delete(x[0]);
        simdi = Math.max(simdi, x[1].an);
        x[1].is();
        await durul();
      }
      simdi = son;
    },
    get bekleyen() { return isler.size; },
  };
}
