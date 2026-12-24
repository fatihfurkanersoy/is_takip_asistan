// Öneri düzeninin sayıları. Hepsi başlangıç değeridir, kurumun gerçek sınırları değildir. Değişecekse yalnız burada değişir.
const SECOND = 1000, MINUTE = 60 * SECOND, DAY = 24 * 60 * MINUTE;

export const LIMITS = {
  // Model sunucusu
  /** Son anlamlı tuştan sonra beklenen sessizlik. Modelin yanıt süresi buna dahil değildir. */
  quiet: 500,
  /** Otomatik istekler arasındaki en kısa ara ve kayan bir dakikada en çok kaç otomatik istek. */
  gap: 5 * SECOND, window: MINUTE, perWindow: 6,
  /** Yanıt için en uzun bekleme: yazarken ve kullanıcı özellikle isteyince. */
  autoWait: 8 * SECOND, askedWait: 60 * SECOND,
  /** Üst üste geçici hatada bekleme. Sonuncusu en uzunudur. */
  rests: [MINUTE, 2 * MINUTE, 5 * MINUTE],
  cache: 50, cacheFor: 10 * MINUTE,
  /** Tek istekte modele giden en çok iş ve grup başına en çok etiket. */
  candidates: 15, labels: 40,
  /** Yanıta ayrılan token. */
  answer: 900,
  /** Modelin kapasitesi bilinmiyorken istek ile yanıt birlikte bunu aşmaz. Ölçüm değildir, ekranda gösterilmez. */
  smallest: 8192,

  // GitLab
  /** Proje bilgisi bundan eskiyse ancak kullanıcının açık isteğiyle yenilenir. */
  stale: 15 * MINUTE,
  /** Günlüğün ek okumaları arasındaki en kısa ara ve tek sayfada okunan en çok iş. */
  readGap: MINUTE, readPage: 50,
  /** Kullanıcı ek okumayı en çok bu kadar bekler, sonra eldeki bilgiyle sürer. */
  readWait: 4 * SECOND,
  /** Yeni iş formundan dönüşün sayıldığı süre. */
  returnFor: 10 * MINUTE,

  // Hafıza ve geçmiş
  /** Hesap ve proje başına en çok tercih, bir istekte en çok örnek, kullanılmayanın unutulduğu gün. */
  memory: 100, examples: 5, forgetDays: 90,
  logFor: 30 * DAY, logRows: 1000,
} as const;
export const DAY_MS = DAY;
