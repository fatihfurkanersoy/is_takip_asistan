/** Zamana göre sıralanan, cihazlar arasında çakışmayan kısa kimlik. */
export function newId(now = Date.now()) {
  const random = crypto.getRandomValues(new Uint8Array(8));
  return now.toString(36).padStart(9, '0') + Array.from(random, (b) => (b % 36).toString(36)).join('');
}
