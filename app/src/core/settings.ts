import { noPrompts, PROMPT_MAX, type SavedPrompts } from './ai-prompts.ts';
import { LIMITS } from './assist-limits.ts';
import type { Norm } from './work-stats.ts';

export interface Settings {
  // Görünüm
  theme: Theme;
  fontId: FontId;
  /** Yazı boyutu, yüzde. Sıfır “Otomatik”tir, ekranla birlikte büyür. */
  textSize: number;
  accent: string;
  drawing: boolean;
  recent: boolean;
  /** Planım’da kaydırmadan görünen iş sayısı. Sıfır ekrana sığdırır, −1 hepsini gösterir. */
  rows: number;
  // Kapatılabilen bölümler. Takvim çekirdektir, kapatılmaz.
  waits: boolean;
  chat: boolean;
  /** Günün toplantıları görev listesinde de “toplantıya katılım” diye bekler. */
  meetings: boolean;
  /** GitLab ve yapay zekâ önerileri. Kapalıyken silinmez, yalnız gizlenir. */
  offers: boolean;
  /** Planım’daki “Issues” kartında yalnız `@` ile anıldığım işler de görünsün. GitLab sekmesinin seçimi ayrıdır. */
  tagged: boolean;
  /** Günlükteki fazla mesai hesabı için normal çalışma düzeni. Kullanıcı süre yazana kadar hesaplanmaz. */
  norm: Norm;
  // Hatırlatma ve pencere
  lead: number;
  remind: 'card' | 'system';
  sound: boolean;
  tray: boolean;
  autostart: boolean;
  /** Her yerden hızlı ekleme kısayolu. Boşsa kapalı. */
  hotkey: string;
  // İsteğe bağlı bağlantılar. Kimlik bilgisi burada tutulmaz.
  /** `send`: Çalışma Günlüğü’nde tiklenen satırın süresi GitLab’a yazılır. Kapalıyken kutu yalnız “girdim” demektir. */
  gitlab: { on: boolean; url: string; project: string; send: boolean };
  /** `name`, Rocket.Chat’teki kullanıcı adı. Ayarlar’da hangi hesapla bağlanıldığını gösterir. */
  rocket: { on: boolean; url: string; name: string };
  ai: AiSettings;
  mirror: { on: boolean; folder: string };
}
/** Eski kurulum ve yedeklerde yalnız ilk altısı vardır, eksik alanın yerine varsayılan geçer. Düzenlenmemiş yönerge boştur. */
export interface AiSettings extends SavedPrompts {
  on: boolean; url: string; model: string; status: boolean; tasks: boolean; day: boolean;
  /** Çalışma ekle’de yazarken öneri. Kapalıyken de kullanıcı isteyince inceleme çalışır. */
  typing: boolean;
  /** Hızlı ekle’de yazmayı bırakınca uygun işi bulup alanları doldurma. Günlüğün önerisinden bağımsızdır. */
  fill: boolean;
  /** Güçlü bir iş bulunamayınca yeni işin başlığı ve etiketleri. */
  drafts: boolean;
  /** Günlük metni için yazım düzeltmesi. */
  wording: boolean;
  /** Onaylanan seçimlerden kısa tercihler öğrenilsin mi? */
  remember: boolean;
  /** Bir istekte en çok kaç tercih kullanılır, kaç gün kullanılmayan unutulur. Sıfır gün hiç unutmaz. */
  examples: number; forget: number;
  /** Modelin bağlam kapasitesi, token. Sıfırsa sunucunun söylediği kullanılır, o da söylemiyorsa bilinmiyor demektir. */
  capacity: number;
  shorten: boolean;
  /** Kısaltmanın başladığı doluluk, yüzde. */
  shortenAt: number;
}
/** İç içe bölümlerde yalnız değişen alan gönderilebilir. */
export type SettingsPatch = { [K in keyof Settings]?: Settings[K] extends object ? Partial<Settings[K]> : Settings[K] };

export const THEMES = ['light', 'dark'] as const;
export type Theme = (typeof THEMES)[number];
/** `current`, 1.9.0’a kadarki zincirdir: bilgisayarda kurulu Inter, yoksa Windows’un yazı tipi. Öbürleri programla gelir. */
export const FONTS = ['dm-sans', 'inter', 'manrope', 'source-sans-3', 'current'] as const;
export type FontId = (typeof FONTS)[number];

/** İlki tasarımın çelik mavisi. Diğerleri 1.0.0’da da seçilebiliyordu, seçmiş olanın ayarı bozulmaz. */
export const ACCENTS = ['#7e9fd0', '#71ebc4', '#84baff', '#b99afe', '#f6c477', '#ed9ac4', '#8fd97f'] as const;
export const HOTKEYS = ['Control+Alt+H', 'Control+Shift+Space', 'Alt+Shift+A'] as const;

export const TEXT_SIZES = [90, 100, 110, 125, 140, 155, 170, 185, 200, 225, 250] as const;

/** Ekrana uyan yazı boyutu. Tasarım 1536×864 ekranda okunaklıdır, ekran büyüdükçe aynı oranda büyür. */
export const autoTextSize = (width: number, height: number) =>
  Math.round(Math.min(2, Math.max(1, Math.min(width / 1536, height / 864))) * 20) * 5;
export const nextTextSize = (now: number, step: 1 | -1): number =>
  (step > 0 ? TEXT_SIZES.find((x) => x > now) : TEXT_SIZES.findLast((x) => x < now)) ?? TEXT_SIZES.at(step > 0 ? -1 : 0)!;

/** Kayıtta olmayan alanın yerine geçer. Eski kurulumun görünümü ve hesapları güncellemeyle değişmesin diye önceki sürümlerin değerleridir, yazı tipi dışında (K71). */
export const defaultSettings: Settings = {
  theme: 'dark', fontId: 'dm-sans', textSize: 0, accent: ACCENTS[0], drawing: true, recent: true, rows: 0,
  waits: true, chat: true, meetings: true, offers: true, tagged: true, norm: { minutes: 0, days: '012345', saturday: 300 },
  lead: 10, remind: 'card', sound: true, tray: true, autostart: false, hotkey: HOTKEYS[0],
  gitlab: { on: false, url: '', project: '', send: true },
  rocket: { on: false, url: '', name: '' },
  ai: {
    on: false, url: 'http://localhost:11434/v1', model: '', status: true, tasks: false, day: true,
    typing: true, fill: true, drafts: true, wording: true, remember: true, examples: LIMITS.examples, forget: LIMITS.forgetDays, capacity: 0, shorten: true, shortenAt: 80,
    prompts: noPrompts(), promptStarts: noPrompts(), promptEnds: noPrompts(),
  },
  mirror: { on: false, folder: '' },
};

/** Kayıt dosyası ilk kez oluşunca bir kez yazılır. Güncelleme, yarım kalan kurulum ve yedekten dönüş bunları kullanmaz. */
export const firstSettings: SettingsPatch = { theme: 'light', fontId: 'dm-sans', textSize: 110, norm: { minutes: 525, days: '012345', saturday: 300 } };

const isObject = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const RULES: Partial<Record<keyof Settings, (v: never) => boolean>> = {
  theme: (v: Theme) => THEMES.includes(v),
  fontId: (v: FontId) => FONTS.includes(v),
  textSize: (v: number) => v === 0 || TEXT_SIZES.some((x) => x === v),
  rows: (v: number) => v === 0 || v === -1 || (Number.isInteger(v) && v >= 3 && v <= 50),
  accent: (v: string) => /^#[0-9a-f]{6}$/i.test(v),
  lead: (v: number) => Number.isInteger(v) && v >= 0 && v <= 120,
  remind: (v: string) => v === 'card' || v === 'system',
};
const between = (from: number, to: number) => (v: number) => Number.isInteger(v) && v >= from && v <= to;
export const CAPACITY = { least: 2048, most: 10_000_000 } as const;
/** İç içe bölümlerin kuralları. */
const INNER: Record<string, Record<string, (v: never) => boolean>> = {
  norm: { minutes: between(0, 1440), days: (v: string) => /^[0-6]{0,7}$/.test(v), saturday: between(1, 1440) },
  ai: { examples: between(0, LIMITS.examples), forget: between(0, 365), capacity: (v: number) => v === 0 || between(CAPACITY.least, CAPACITY.most)(v), shortenAt: between(50, 95) },
  ...Object.fromEntries((['prompts', 'promptStarts', 'promptEnds'] as const).map((k) => [k, Object.fromEntries(Object.keys(noPrompts()).map((id) => [id, (v: string) => v.length <= PROMPT_MAX]))])),
};

function merge<T extends object>(base: T, saved: unknown, rules: Record<string, ((v: never) => boolean) | undefined> = {}): T {
  if (!isObject(saved)) return structuredClone(base);
  const out: Record<string, unknown> = {};
  for (const [key, fallback] of Object.entries(base)) {
    const value = saved[key];
    if (isObject(fallback)) out[key] = merge(fallback, value, INNER[key]);
    else out[key] = typeof value === typeof fallback && (rules[key]?.(value as never) ?? true) ? value : fallback;
  }
  return out as T;
}
/** 1.0.0’ın varsayılan yeşili. O sürüm bütün ayarları birlikte yazdığı için seçilmemişken de kayıtta durur. */
const OLD_ACCENT = '#71ebc4';
/** 1.6.1’e kadar cumartesinin kendi süresi yoktu, varsayılan düzen hafta içiydi. Buna dokunmamış olana cumartesi de eklenir, günlerini seçmiş olanınki durur. */
const OLD_DAYS = '01234';
/** 1.8.0’a kadar etiketlenen işler Planım’da kapalı gelirdi. Bütün ayarlar birlikte yazıldığı için o “kapalı”nın seçilip seçilmediği bilinmez, bir kez açılır. */
const TAGGED_FORMAT = 3;
/** 1.10.0’a kadar güncelleyenin yazı tipi değişmiyordu. DM Sans onlarda da bir kez seçilir, sonra seçilen durur (K71). */
const FONT_FORMAT = 4;
export function readSettings(saved: unknown): Settings {
  const s = merge(defaultSettings, saved, RULES);
  if (!isObject(saved)) return s;
  if (!(Number(saved.format) >= TAGGED_FORMAT)) s.tagged = defaultSettings.tagged;
  if (!(Number(saved.format) >= FONT_FORMAT)) s.fontId = defaultSettings.fontId;
  if (!saved.format && s.accent === OLD_ACCENT) s.accent = defaultSettings.accent;
  if (isObject(saved.norm) && !('saturday' in saved.norm) && s.norm.days === OLD_DAYS) s.norm.days = defaultSettings.norm.days;
  return s;
}
/** Kayda yazılan hâl. Biçim numarası, kullanıcının seçtiğini eski sürümün varsayılanından ayırır: 2 vurgu rengini, 3 etiketlenen işleri, 4 yazı tipini. */
export const storedSettings = (settings: Settings) => ({ format: FONT_FORMAT, ...settings });
export const patchSettings = (current: Settings, patch: SettingsPatch): Settings => merge(current, patch, RULES);
