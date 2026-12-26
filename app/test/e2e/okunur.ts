// Ekrandaki her yazının, arkasında gerçekten görünen zeminle kontrastı. Yarı saydam ve geçişli zeminler de hesaba katılır.
import type { Page } from 'playwright-core';

export interface Soluk { yazi: string; yer: string; oran: number }
/** Kontrastı `en` değerinin altında kalan yazılar. Saydamlıkla soldurulan yazı, göründüğü soluklukla ölçülür. Kapalı düğmeler sayılmaz. */
export const solukYazilar = (p: Page, en = 4.5, kok = '.iz'): Promise<Soluk[]> => p.evaluate(([en, kok]) => {
  const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
  c.canvas.width = c.canvas.height = 1;
  type Renk = [number, number, number, number];
  const bilinen = new Map<string, Renk>();
  const oku = (yazili: string): Renk => {
    const eski = bilinen.get(yazili);
    if (eski) return eski;
    c.clearRect(0, 0, 1, 1);
    c.fillStyle = yazili;
    c.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = c.getImageData(0, 0, 1, 1).data as unknown as Renk, renk: Renk = [r, g, b, a / 255];
    bilinen.set(yazili, renk);
    return renk;
  };
  const ustune = (ust: Renk, alt: Renk): Renk => [0, 1, 2].map((i) => ust[i]! * ust[3] + alt[i]! * (1 - ust[3])).concat(1) as Renk;
  const isik = (x: Renk) => [0.2126, 0.7152, 0.0722].reduce((t, k, i) => { const v = x[i]! / 255; return t + k * (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); }, 0);
  const oran = (x: Renk, y: Renk) => { const [a, b] = [isik(x), isik(y)].sort((m, n) => n - m) as [number, number]; return (a + 0.05) / (b + 0.05); };
  /** Yazının arkasındaki olası zeminler: geçişli zeminde her durak ayrı bakılır. */
  const zeminler = (x: Element | null, alttaki?: Renk[]): Renk[] => {
    if (!x) return [oku(getComputedStyle(document.documentElement).backgroundColor)];
    // Çizelgenin çubuğunda zemin, yazının önünde duran ayrı bir öğededir.
    const dolgu = x.matches('.gl-in') ? x.parentElement!.querySelector(':scope > .gl-fill') : null;
    if (dolgu) return zeminler(dolgu, zeminler(x.parentElement));
    const { backgroundColor, backgroundImage } = getComputedStyle(x), duz = oku(backgroundColor);
    const duraklar = [...backgroundImage.matchAll(/(?:oklch|oklab|color|rgba?|hsla?)\([^()]*\)/g)].map((m) => oku(m[0]));
    if (duz[3] === 1 && !duraklar.length) return [duz];
    const alt = (alttaki ?? zeminler(x.parentElement)).map((z) => (duz[3] ? ustune(duz, z) : z));
    return duraklar.length ? alt.flatMap((z) => [...new Map(duraklar.map((d) => [d.join(), ustune(d, z)])).values()]).slice(0, 24) : alt;
  };
  const sonuc = new Map<string, Soluk>();
  const gez = document.createTreeWalker(document.querySelector(kok)!, NodeFilter.SHOW_TEXT);
  for (let n = gez.nextNode(); n; n = gez.nextNode()) {
    const e = n.parentElement!, yazi = n.textContent!.trim();
    if (!yazi || !e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) || e.closest(':disabled, .sr, .gl-sr, svg, style, .marks, option')) continue;
    let opak = 1;
    for (let x: Element | null = e; x; x = x.parentElement) opak *= Number(getComputedStyle(x).opacity);
    if (opak < 0.05) continue;
    const [r, g, b, a] = oku(getComputedStyle(e).color), renk: Renk = [r, g, b, a * opak], deger = Math.min(...zeminler(e).map((z) => oran(ustune(renk, z), z)));
    const yer = [e.closest('button, a, label, li, h1, h2, h3'), e].map((x) => x && `${x.tagName.toLowerCase()}.${x.getAttribute('class') ?? ''}`).join(' > ');
    if (deger < en && !sonuc.has(yer)) sonuc.set(yer, { yazi: yazi.slice(0, 40), yer, oran: Math.round(deger * 100) / 100 });
  }
  return [...sonuc.values()];
}, [en, kok] as const);
