// Seçilen tema ve yazı tipi. İkisi de sayfanın kökünde yazar, renkleri ve yazı ailesini app.css verir.
import type { Settings } from '../../core/settings.ts';

/** Yazının kapladığı yeri hesaplayanlar buna bakar: yazı tipi değişince ve dosyaları yüklenince artar. */
export const typeface = $state({ turn: 0 });
let asked = 0;
/** Ekranda yazan aile, yedekleriyle. */
export const family = () => getComputedStyle(document.querySelector('.iz')!).fontFamily;

export function wear({ theme, fontId }: Pick<Settings, 'theme' | 'fontId'>) {
  const { dataset } = document.documentElement;
  dataset.theme = theme;
  if (asked && dataset.font === fontId) return;
  dataset.font = fontId;
  typeface.turn++;
  const mine = ++asked;
  // “ğ” ile “ş” ayrı dosyadadır, ikisi de beklenir. Arka arkaya seçilirse yalnız sonuncunun yüklenmesi sayılır.
  void document.fonts.load(`400 14px ${family()}`, 'ağş').catch(() => []).then(() => { if (mine === asked) typeface.turn++; });
}
