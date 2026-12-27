// Chat ekranı ile ana süreç arasında geçenler. Bütün mesajlar pencereye gönderilmez: metin yalnız açılan kaynakta ve arama sonuçlarında gider.
import type { Day } from '../dates.ts';
import type { Id } from '../model.ts';
import type { Asked } from './ask.ts';
import type { Placed, Why } from './heads.ts';
import type { Part } from './search.ts';
import type { ChatPrefs, ChatQuery, Head, Person, Post, Room, TopicChoice } from './types.ts';
import type { ChatItem } from './view.ts';

/** `off` Rocket.Chat bağlı değil. `ready` bağlı, takip daha başlatılmadı. `lost` arşivin anahtarı bu bilgisayarda yok. */
export type ChatPhase = 'off' | 'ready' | 'lost' | 'on';
/** Rocket.Chat’e neden şimdi sorulmuyor: `busy` istek sınırı doldu, `error` sunucu hata verdi, `lost` sunucuya hiç ulaşılamadı. */
export type RestWhy = 'busy' | 'error' | 'lost';
export const RESTS: Record<RestWhy, string> = { busy: 'Rocket.Chat’in istek sınırı doldu', error: 'Rocket.Chat yanıt vermiyor', lost: 'Rocket.Chat’e ulaşılamadı' };
/** Yeniden sorulacak an ve neden beklendiği. */
export interface Waiting { until: number; why: RestWhy }
export interface ChatSyncView {
  busy: boolean;
  /** Son tamamlanan kontrol. */
  at: number | null;
  /** Hazır konuşma, toplam ve okunamayanlar. */
  ready: number; total: number; missing: number; missingDms: number;
  /** Uzun aradan sonra eksik günler tamamlanıyor. */
  behind: boolean;
  problem: string | null; rest: Waiting | null;
}
export const noSync: ChatSyncView = { busy: false, at: null, ready: 0, total: 0, missing: 0, missingDms: 0, behind: false, problem: null, rest: null };
/** Yapay zekânın çözümlemesi. `off` kapalı, `none` yapay zekâ bağlı değil, `ask` kullanıcının izni bekleniyor. */
export interface ChatMind { state: 'on' | 'off' | 'none' | 'ask'; waiting: number; busy: boolean; problem: string | null }
/** Kullanıcının istediği geçmiş taraması. */
export interface ChatPast {
  state: 'running' | 'done' | 'stopped' | 'failed';
  since: Day; until: Day;
  rooms: number; total: number;
  /** Erişilemeyen ve aranamayan konuşmalar. */
  skipped: number; saved: number; problem: string | null;
}
/** Kendiliğinden gelen haber. `rev` değiştiyse özet ve açık arama yeniden istenir. */
/** “Yenile”nin istek göndermediği durumlar. */
export type Held = 'recent' | 'rest' | null;
export interface ChatNews { rev: number; sync: ChatSyncView; mind: ChatMind; past: ChatPast | null }

export interface ChatRoom extends Room {
  alias: string | null;
  /** Kuralı olmasaydı konularının duracağı yer ve nedeni. */
  auto: { head: string; why: Why } | null;
  problem: string | null;
}
export interface ChatBox extends ChatNews {
  phase: ChatPhase; problem: string | null; demo: boolean;
  account: string; me: Person | null;
  /** Ekranın “şimdi”si. Örnekte hep saat on ikidir. */
  now: number;
  /** Özetin kapsadığı ilk gün ve o günden beri gelen mesaj sayısı. */
  since: Day; posts: number;
  items: ChatItem[];
  /** Özetteki konuların yeri: Özelleştir’deki değişikliğin kaç konuyu taşıyacağı bundan çıkar. */
  places: (Placed & { key: string })[];
  found: Head[]; prefs: ChatPrefs; rooms: ChatRoom[]; people: Person[];
  start: { at: number; floor: number } | null;
}

export interface ChatSource {
  room: ChatRoom; topic: string;
  posts: Post[];
  /** Yapay bağ kurulmadan, aynı konudan söz eden başka konuşmalar. */
  related: { key: string; room: string; topic: string; at: number; title: string; from: string }[];
  head: string; why: Why; auto: { head: string; why: Why };
  project: Id | null; choice: TopicChoice; version: string;
  /** Özetteki eylemleri. Özette yoksa boştur. */
  items: ChatItem[];
  /** Silinmiş ya da artık erişilemiyor. */
  problem: string | null;
}
/** Bulunan mesaj ya da kullanıcının daha önce projeye bağladığı ileti. */
export type ChatHit =
  | { kind: 'post'; post: Post; topic: string; head: string; project: Id | null; version: string; choice: TopicChoice }
  | { kind: 'saved'; id: Id; text: string; author: string; day: Day; projectId: Id; ref: string | null };
export interface ChatFound {
  total: number; hits: ChatHit[];
  /** Bütün koşullara uyan mesaj yoksa, kaldırılınca sonuç veren koşul. */
  clash: Part | null;
  /** Aynı raporun geçerli görünen sürümü ve gerekçesi. */
  best: { room: string; topic: string; post: string; file: string; from: string; at: number; why: string; later: boolean } | null;
  /** Arşivdeki en eski mesaj ve aranan dönemin bu bilgisayarda olmayan bölümü var mı? */
  oldest: number | null; gaps: boolean;
}
export interface ChatAnswer { asked: Asked; by: 'model' | 'rule'; problem: string | null }
export interface ChatArchiveView {
  at: number; floor: number; oldest: number | null; checked: number | null; posts: number; dms: number; bytes: number;
  behind: { room: string; name: string; problem: string | null }[];
  /** 14 gün sınırından önce, kullanıcının sorusuyla taranmış dönemler. */
  older: { name: string; since: Day; until: Day }[];
  cleared: { since: Day; until: Day; dm: boolean }[];
}
export interface ChatSpan { since: Day | null; until: Day | null; dm: boolean }
export const emptyBox: Pick<ChatBox, 'items' | 'places' | 'found' | 'rooms' | 'people'> = { items: [], places: [], found: [], rooms: [], people: [] };
export type { ChatQuery };
