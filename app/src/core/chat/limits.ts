// Rocket.Chat’e giden isteklerin ve Chat eşitlemesinin bütün sayıları. Şirketin sunucusunda ölçülene kadar öneridir (B13).
import type { Pace } from './types.ts';

const SECOND = 1000, MINUTE = 60 * SECOND, HOUR = 60 * MINUTE, DAY = 24 * HOUR;
export const CHAT = {
  /** İki isteğin başlangıcı arasında en az. Aynı anda tek istek gider. */
  gap: SECOND,
  window: MINUTE,
  /** Kayan dakikada en çok ve bunun geçmiş taramasına ayrılanı. Kalanı güncel değişikliklerin ve kullanıcınındır. */
  most: 20, scan: 15,
  /** Sunucu ne zaman yeniden sorulacağını söylemediyse arka arkaya hatalarda beklenen süre. */
  rests: [MINUTE, 2 * MINUTE, 5 * MINUTE, 10 * MINUTE, 15 * MINUTE],
  /** Beklemeden sonra bu kadar istek sorunsuz geçince hız bir basamak normale döner. */
  calm: 10,
  timeout: 20 * SECOND,
  page: 50,
  /** İlk kurulumun sınırı. Sonrasında hiçbir mesaj yaşı yüzünden silinmez. */
  first: 14 * DAY,
  overlap: 2 * MINUTE,
  /** Bundan uzun ara, değişim akışından önce oda geçmişinden sayfa sayfa tamamlanır. */
  long: DAY,
  /** Chat ekranda, başka ekran açık, tepside. */
  every: { standard: [MINUTE, 2 * MINUTE, 5 * MINUTE], slow: [5 * MINUTE, 10 * MINUTE, 15 * MINUTE] } satisfies Record<Exclude<Pace, 'paused'>, number[]>,
  /** Girişte ve “Yenile”de son kontrolden bu kadar geçmediyse istek gitmez. */
  enter: MINUTE,
  members: 15 * MINUTE, all: DAY,
  /** Sırayla yapılan kontrol: her oda en geç bu sürede bir, dakikada en çok bir istek. */
  round: HOUR, turn: MINUTE,
  watch: 5 * MINUTE, soon: DAY,
  /** Yanıtın ve büyütülen fotoğrafın en büyük boyu. */
  body: 40 * 1024 * 1024, photo: 15 * 1024 * 1024,
  /** Pencere bu kadar gizli kalınca aramanın bellekteki kopyası bırakılır. */
  unload: 5 * MINUTE,
  /** Analiz: son mesajdan sonra beklenen, yazışma sürerken en çok beklenen. */
  settle: 20 * SECOND, hurry: 2 * MINUTE,
} as const;
