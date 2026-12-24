import { COLORS, ICONS, type ProjectIcon } from './model.ts';

/** Rengin OKLab’deki yeri. İki noktanın uzaklığı gözün gördüğü farka yakındır. */
function lab(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)) as [number, number, number];
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}
/** İki rengin göze görünen farkı. Siyah ile beyaz arası 100’dür. */
export function distance(a: string, b: string) {
  const p = lab(a), q = lab(b);
  return Math.hypot(...p.map((x, i) => x - q[i]!)) * 100;
}

/** Bundan yakın iki ton yan yana aynı renk gibi görünür. */
const CLOSE = 10;
/** Yeni projeye önerilen renk: benzeri en az kullanılan, eşitse listede önce gelen. */
export function freshColor(used: readonly string[]): string {
  const alike = (color: string) => used.filter((u) => distance(color, u) < CLOSE).length;
  return COLORS.reduce<string>((best, color) => (alike(color) < alike(best) ? color : best), COLORS[0]);
}
/** Yeni projeye önerilen simge: listede daha kullanılmamış ilki, hepsi kullanılıyorsa sıradaki. */
export const freshIcon = (used: readonly ProjectIcon[]): ProjectIcon => ICONS.find((x) => !used.includes(x)) ?? ICONS[used.length % ICONS.length]!;
