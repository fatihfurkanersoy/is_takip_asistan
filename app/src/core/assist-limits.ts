// Öneri düzeninin sayıları. Hepsi başlangıç değeridir, kurumun gerçek sınırları değildir. Değişecekse yalnız burada değişir.
const SECOND = 1000, MINUTE = 60 * SECOND, DAY = 24 * 60 * MINUTE;

export const LIMITS = {
  // Model sunucusu
  /** Son tuştan sonra beklenen en uzun sessizlik. Eşleştirme dışındaki her yerde de bu kadar beklenir. Modelin yanıt süresi buna dahil değildir. */
  quiet: 500,
  /** Eşleştirmede son sözcük tamamsa en kısa, yarımsa en uzun sessizlik beklenir, sözcük arasında ise `quiet`. Belli değilse yazma hızına uyar: tuşların ortalama aralığının katı. Hız bilinmiyorken `beat`; `beatMost`tan uzun ara tempo sayılmaz, `beatSlow`dan yavaş yazanda biten ve bitmiş görünen sözcük dışında her yerde `quiet` kadar beklenir. */
  quietLeast: 200, quietMost: 340, quietRatio: 1.5, beat: 150, beatSlow: 340, beatMost: SECOND,
  /** Son sözcük bitmişse eldeki bilgiye modelin bekleyişi dolmadan da bakılır, tek açık eşleşme o anda görünür. Bekleyiş tuşların ortalama aralığının katıdır, iki sınırın arasında kalır. */
  glance: { ratio: 1.25, least: 110, most: 180 },
  /** Hızlı ekle’nin alanlarını kendiliğinden ancak bu süre içinde bulunan iş doldurur. Daha geç gelen öneri olarak kalır: kullanıcı o sırada kaydediyor olabilir. */
  fillWait: SECOND,
  /** Son tuştan ya da tıklamadan yerel sonuca en çok bu kadar geçer, ikincisi yalnız günlükteki incelemede. Yanıt daha önce gelirse beklenmez. Kuyruk, okuma ve yavaş model bunu uzatmaz. */
  matchWait: 2 * SECOND, reviewWait: 3 * SECOND,
  /** Otomatik istekler arasındaki en kısa ara ve kayan bir dakikada en çok kaç otomatik istek. Son yanıtı `swift`ten kısa süren sunucu hızlıdır. */
  pace: { fast: { gap: 250, most: 30 }, slow: { gap: 5 * SECOND, most: 6 } }, window: MINUTE, swift: 500,
  /** Dakikanın hakkından bu kadarı kullanılınca sözcük bitince de biraz daha beklenir. Kalan hak ara metinlere değil, yazılanın son hâline gitsin. */
  sparing: 2 / 3,
  /** Model için en uzun bekleme: yazarken ve kullanıcı özellikle isteyince. Süresi dolan eşleştirmenin yanıtı arkada bu kadar beklenir. */
  autoWait: 8 * SECOND, askedWait: 60 * SECOND,
  /** Üst üste geçici hatada yazarken sorulanların bekleyişi. Sonuncusu en uzunudur. Kullanıcının istediği hiç beklemez. */
  rests: [10 * SECOND, 30 * SECOND, MINUTE],
  /** Chat’in arka plan soruları arasında bırakılan ara. */
  idleGap: SECOND,
  cache: 50, cacheFor: 10 * MINUTE,
  /** Tek istekte modele giden en çok iş ve grup başına en çok etiket. */
  candidates: 15, labels: 40,
  /** İncelenen kayıtla birlikte modele giden en çok günlük kaydı ve istek sığmıyorsa kalan. */
  mates: 20, fewMates: 8,
  /** Yanıta ayrılan token. */
  answer: 900,
  /** Modelin kapasitesi bilinmiyorken istek ile yanıt birlikte bunu aşmaz. Ölçüm değildir, ekranda gösterilmez. */
  smallest: 8192,

  // GitLab
  /** Proje bilgisi bundan eskiyse ancak kullanıcının açık isteğiyle yenilenir. */
  stale: 15 * MINUTE,
  /** Kullanıcı bir işi adıyla ararken bilgi bundan eskiyse son değişen işlerin tek sayfası okunur: az önce açılan iş de bulunsun. */
  searchStale: MINUTE,
  /**
   * Projenin işleri bir kez tam okunur ve saklanır, sonra yalnız değişenler istenir. Son görülen değişikliğin `overlap` kadar öncesinden başlanır: okurken değişen iş kaçmasın.
   * Silinen iş, adı değişen etiket ve yeni üye ancak tam okumada anlaşılır. O, program açıksa gecenin bu saatlerinde yapılır. Gece yapılamadıysa ve üstünden bir gün geçtiyse gündüzün bu saatlerinde.
   */
  overlap: 10 * MINUTE, night: [4, 6], day: [8, 21], wholeEvery: DAY,
  /** Ekip okumasında istekler tek tek gider, aralarında bu kadar durulur. Gündüz kullanıcı bekliyor olabilir, gece kimse beklemez. */
  pause: 250, nightPause: 5 * SECOND,
  /** Havuzun okumaları arasındaki en kısa ara, son değişenlerin tek sayfası ve özellikle istenen aramanın sayfası. */
  readGap: MINUTE, readPage: 50, searchPage: 20,
  /** Aynı arama bu süre içinde kendiliğinden yinelenmez. */
  searchFor: MINUTE,
  /** Arka planda okunan açık iş listesi en çok bu kadar sayfadır, sayfada 100 iş vardır. Son kapananlar tek sayfadır. */
  listPages: 5, closedPage: 100,
  /** Kullanıcı ek okumayı en çok bu kadar bekler, sonra eldeki bilgiyle sürer. Eşleştirmenin üst sınırından okumaya düşen pay daha kısadır. */
  readWait: 4 * SECOND, readShare: 800,
  /** Yeni iş formundan dönüşün sayıldığı süre. */
  returnFor: 10 * MINUTE,
  /** İnceleme panelinden açılan formun issue’su, her dönüşte en son açılan bu kadar iş arasında aranır. İlk iki bakış arasındaki ara her seferinde ikiye katlanır, en çok `readGap` olur. */
  newest: 20, watchGap: 5 * SECOND,
  /** Etiketler ve şablonlar saklanır, bu kadar süre yeniden sorulmaz. Sorulunca da yalnız değişen şablonun içi okunur. En çok bu kadar şablon alınır. */
  formFor: DAY, templates: 40,
  /** Şablon anlaşılmadıysa aynı S1 ve S2’yi taşıyan bu kadar eski issue’nun açıklamasına bakılır. */
  alike: 10,

  // Süre eşitlemesi
  /** Hep güncel tutulan son günler, onların kendiliğinden okunma aralığı ve okunamayınca yeniden deneme. Bu kadar önce kontrol edilmiş dönem güncel sayılır. */
  timesDays: 14, timesEvery: 30 * MINUTE, timesRetry: 5 * MINUTE,
  /** Seçilen dönem en çok bu kadar günlük parçalarla okunur. */
  timesPiece: 31,
  /** Bütün geçmiş gecenin bu saatlerinde, dakikada en çok bir parça okunarak geriye doğru taranır. Boş çıkan parçanın bir sonraki iki katı uzundur, en çok bu kadar gün. */
  timesNight: [2, 7.5], timesNightMost: 372,
  /** Art arda gönderimlerde bu kadar önce okunmuş gün yeniden okunmaz. */
  timesFresh: 15 * SECOND,
  /** Yanıtı gelmeyen gönderim sunucuda sürüyor olabilir. Kaydın yazılmadığına ancak bu kadar sonra başlayan bir okumayla karar verilir. */
  timesSettle: 45 * SECOND,

  // Hafıza ve geçmiş
  /** Hesap ve proje başına en çok tercih, bir istekte en çok örnek, kullanılmayanın unutulduğu gün. */
  memory: 100, examples: 5, forgetDays: 90,
  logFor: 30 * DAY, logRows: 1000,
} as const;
export const DAY_MS = DAY;
