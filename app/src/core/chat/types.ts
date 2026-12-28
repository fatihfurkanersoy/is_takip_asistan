// Rocket.Chat iş takibinin ortak tipleri. Sunucudan okunan mesaj, ondan çıkarılan konu ve kullanıcının seçimi ayrı durur.
// Kullanıcının onayladığı görev, not ve toplantı burada değil, kendi kayıtlarındadır (model.ts, `chatLinks`).
import type { Day } from '../dates.ts';
import type { Id } from '../model.ts';

export type RoomKind = 'channel' | 'group' | 'dm';
export interface Person { id: string; name: string; username: string }
export interface Room {
  id: string; kind: RoomKind;
  /** Kanalın sunucudaki adı, özel konuşmada kişinin adı. Başında # yoktur. */
  name: string;
  /** Özel konuşmadaki öbür kişiler. */
  people: string[];
}
export interface PostFile {
  id: string | null; name: string; type: string; size: number | null;
  /** Sunucudaki yolu. Sorgu bölümü atılır, imzalı adres saklanmaz. */
  path: string | null;
}
/** Arşivdeki tek mesaj ya da yorum. Dosyanın içeriği saklanmaz. */
export interface Post {
  id: string; room: string;
  /** Sunucunun saatiyle gönderim ve son değişiklik. */
  at: number; edited: number;
  /** Yanıtlanan ana mesaj. */
  root: string | null;
  from: string; text: string;
  /** Etiketlenen kişilerin kimliği. Genel etiketler `all` ve `here`dir. */
  mentions: string[];
  files: PostFile[];
  /** Açıkça alıntılanan mesajlar. */
  quotes: string[];
  /** Uçtan uca şifreli, açılamadı. */
  locked?: true;
}

/** Mesajda yazan zaman. Dayanağı olan mesajla birlikte gider. */
export interface When { day: Day; start: number | null; end: number | null }
export type ActionKind = 'task' | 'meeting' | 'note';
/** Tablonun sütunları: benden beklenen, toplantı ve tarihler, gelişmeler. */
export type Column = 'mine' | 'dates' | 'news';
/** `unsure` saati netleşmedi. `off` iptal edildi. `done` kapandı. */
export type ActionState = 'open' | 'sure' | 'unsure' | 'off' | 'done';
export interface Action {
  /** Konunun içinde sabittir: “meeting-1”. Tarih, başlık ya da durum değişince değişmez. */
  id: string; kind: ActionKind; column: Column; state: ActionState;
  title: string; badge: string | null; summary: string;
  /** Görevde son gün, toplantıda kesinleşen saat, bilgide geçen tarih. */
  when: When | null;
  place: string | null;
  /** Benden yanıt ya da iş bekleniyor. */
  waits: boolean;
  /** Katılımımı bildirmem de istendi. Takvime eklemek bunu yanıtlamaz. */
  rsvp: boolean;
  /** İstendiği ya da söylendiği an. Yanıtımdan sonra yeniden istendiyse o andır. */
  at: number;
  /** Dayanak mesajları. Boş olamaz. */
  sources: string[];
}
/** Bir konuşmadan çıkanlar. Mesajlar değişince yeniden hesaplanır. */
export interface Reading {
  actions: Action[];
  /** Hangi mesajlara bakıldı? Mesaj eklenince, değişince ya da silinince değişir. */
  version: string;
  /** Yeniden öne çıkarmaya değer durum: yeni istek, tarih, dosya sürümü. Teşekkür ve emoji bunu değiştirmez. */
  sign: string;
  /** Benimle ilgisi: doğrudan etiket, özel mesaj ya da kendi üstlendiğim iş. */
  mine: boolean;
  /** `p:kimlik` metinde adı geçen Asistan projesi, `n:ad` yapay zekânın önerdiği başlık. */
  subject: string | null;
  by: 'rule' | 'ai';
}
export interface Topic extends Reading {
  /** Konuşmanın ilk mesajının kimliği. Ana mesaj arşivde olmasa da bilinir. */
  id: string; room: string;
  first: number; last: number; count: number;
  tags: { me: boolean; all: boolean; dm: boolean };
}
/** Kullanıcının konu hakkındaki seçimi. Mesaj aramada kalır. */
export interface TopicChoice {
  /** `kept`: yalnız kaynak olarak saklandı. Görev, toplantı ya da süre oluşmaz, işaret arşivle birlikte durur. */
  state?: 'followed' | 'skipped' | 'solved' | 'kept';
  at?: number;
  /** Seçim anındaki `sign`. Konu ilerlerse yeniden öne çıkar. */
  sign?: string;
  /** “Yalnız bu konuyu taşı”. */
  head?: string;
  project?: Id | 'none';
}

/** Chat’teki konu başlığı. Asistan’daki projeden bağımsızdır, istenirse ona bağlanır. */
export interface Head {
  id: string; name: string; color: string; icon: string;
  projectId: Id | null;
  /** Nereden geldi: Asistan projesi, kullanıcı ya da içerik ve yapay zekâ. */
  origin: 'project' | 'user' | 'found';
}
export interface RoomRule {
  /** Chat’te göster. Yazmıyorsa konuya göre. */
  head?: string;
  /** Asistan’a aktarırken. Yazmıyorsa konuya göre, `none` projesiz. */
  project?: Id | 'none';
  /** Yalnız bu bilgisayarda görünen ad. */
  alias?: string;
  /** Öne çıkarılmaz, aramada kalır. */
  quiet?: true;
  /** Kanalın amacı, analizde bağlam olarak gider. */
  purpose?: string;
}
export interface SavedSearch { id: Id; name: string; query: ChatQuery }

export type Pace = 'standard' | 'slow' | 'paused';
export interface ChatPrefs {
  pace: Pace;
  dms: boolean; photos: boolean;
  /** Konuşmalar ve özel mesajlar modele gidebilir mi? İkisi de ancak `aiFor` şimdiki sunucuysa geçerlidir. */
  ai: boolean; aiDms: boolean;
  /** Kullanıcının seçimi hangi sunucuyu görerek yaptığı (`targetOf`). Boşsa daha sorulmadı, sunucu değişince yeniden sorulur. */
  aiFor: string | null;
  /** Öncelikli konu sayısı, sık satırlar, proje sırası, haftanın teslimleri ve bilgi amaçlı gelişmeler. */
  cards: 1 | 2; dense: boolean; order: 'urgent' | 'name'; week: boolean; news: boolean;
  /** Önemli kişiler (kimlik), sözcükler ve yanıtsız kalınca öne çıkacağı gün. */
  people: string[]; words: string[]; waitDays: number;
  /** Tarih verilmeden geçmiş taranınca bakılacak ay. */
  past: 1 | 3 | 6;
  offers: boolean; length: number; changes: boolean;
  /** Zilin susacağı saatler, dakika. */
  hush: [from: number, to: number] | null;
  rooms: Record<string, RoomRule>;
  /** Kullanıcının oluşturduğu ya da yeniden adlandırdığı başlıklar. */
  heads: { id: string; name: string }[];
  saved: SavedSearch[];
}

export type Quick = 'me' | 'all' | 'dm';
/** Arama koşulları. Farklı alanlar birlikte, aynı alandaki değerler ayrı ayrı yeter. Hepsi aynı mesajda aranır. */
export interface ChatQuery {
  /** Her sözcüğü geçmeli, tırnak içi birebir aranır. */
  text: string;
  /** Her kümeden en az biri geçmeli: “fren ya da batarya”. */
  any: string[][];
  /** Hiçbiri geçmemeli: “batarya hariç”. */
  not: string[];
  quick: Quick | null;
  from: string[];
  /** Konuştuğum kişi: özel konuşmanın iki yönü. */
  with: string[];
  /** Etiketlenen kişi, `all` ya da `here`. */
  tagged: string[];
  rooms: string[]; heads: string[]; projects: Id[];
  /** Yazdıkları ve konuşulanları gösterilmeyecek kişiler ve kanallar. */
  notFrom: string[]; notRooms: string[];
  since: Day | null; until: Day | null;
  /** Ek türü: uzantı, `image` ya da `any`. */
  file: string | null;
  /** Yalnız kaynak olarak saklanan konuşmalar. */
  kept: boolean;
}
export const noQuery: ChatQuery = { text: '', any: [], not: [], quick: null, from: [], with: [], tagged: [], rooms: [], heads: [], projects: [], notFrom: [], notRooms: [], since: null, until: null, file: null, kept: false };
