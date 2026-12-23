// Yazının kaplayacağı yer. Çubuk, yazısının içine sığıp sığmadığını çizilmeden önce bilmelidir.
const canvas = document.createElement('canvas').getContext('2d')!;
let family = '';
const known = new Map<string, number>();

/** `font` ağırlık ve boydur: “700 16.5px”. Yazı tipi ekrandakiyle aynıdır. */
export function widthOf(text: string, font: string) {
  const key = `${font} ${text}`, held = known.get(key);
  if (held !== undefined) return held;
  family ||= getComputedStyle(document.querySelector('.iz')!).fontFamily;
  canvas.font = `${font} ${family}`;
  const width = Math.ceil(canvas.measureText(text).width);
  if (known.size > 4000) known.clear();
  known.set(key, width);
  return width;
}
