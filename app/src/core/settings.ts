import type { Norm } from './work-stats.ts';

export interface Settings {
  // Görünüm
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
  /** Planım’ın sağındaki günlük özeti. */
  daylog: boolean;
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
  gitlab: { on: boolean; url: string; project: string };
  /** `name`, Rocket.Chat’teki kullanıcı adı. Ayarlar’da hangi hesapla bağlanıldığını gösterir. */
  rocket: { on: boolean; url: string; name: string };
  ai: { on: boolean; url: string; model: string; status: boolean; tasks: boolean; day: boolean };
  mirror: { on: boolean; folder: string };
}
/** İç içe bölümlerde yalnız değişen alan gönderilebilir. */
export type SettingsPatch = { [K in keyof Settings]?: Settings[K] extends object ? Partial<Settings[K]> : Settings[K] };

/** İlki tasarımın çelik mavisi. Diğerleri 1.0.0’da da seçilebiliyordu, seçmiş olanın ayarı bozulmaz. */
export const ACCENTS = ['#7e9fd0', '#71ebc4', '#84baff', '#b99afe', '#f6c477', '#ed9ac4', '#8fd97f'] as const;
export const HOTKEYS = ['Control+Alt+H', 'Control+Shift+Space', 'Alt+Shift+A'] as const;

export const TEXT_SIZES = [90, 100, 110, 125, 140, 155, 170, 185, 200, 225, 250] as const;

/** Ekrana uyan yazı boyutu. Tasarım 1536×864 ekranda okunaklıdır, ekran büyüdükçe aynı oranda büyür. */
export const autoTextSize = (width: number, height: number) =>
  Math.round(Math.min(2, Math.max(1, Math.min(width / 1536, height / 864))) * 20) * 5;
export const nextTextSize = (now: number, step: 1 | -1): number =>
  (step > 0 ? TEXT_SIZES.find((x) => x > now) : TEXT_SIZES.findLast((x) => x < now)) ?? TEXT_SIZES.at(step > 0 ? -1 : 0)!;

export const defaultSettings: Settings = {
  textSize: 0, accent: ACCENTS[0], drawing: true, recent: true, rows: 0,
  waits: true, chat: true, meetings: true, offers: true, daylog: true, norm: { minutes: 0, days: '01234' },
  lead: 10, remind: 'card', sound: true, tray: true, autostart: false, hotkey: HOTKEYS[0],
  gitlab: { on: false, url: '', project: '' },
  rocket: { on: false, url: '', name: '' },
  ai: { on: false, url: 'http://localhost:11434/v1', model: '', status: true, tasks: false, day: true },
  mirror: { on: false, folder: '' },
};

const isObject = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const RULES: Partial<Record<keyof Settings, (v: never) => boolean>> = {
  textSize: (v: number) => v === 0 || TEXT_SIZES.some((x) => x === v),
  rows: (v: number) => v === 0 || v === -1 || (Number.isInteger(v) && v >= 3 && v <= 50),
  accent: (v: string) => /^#[0-9a-f]{6}$/i.test(v),
  lead: (v: number) => Number.isInteger(v) && v >= 0 && v <= 120,
  remind: (v: string) => v === 'card' || v === 'system',
};
/** İç içe bölümlerin kuralları. */
const INNER: Partial<Record<keyof Settings, Record<string, (v: never) => boolean>>> = {
  norm: { minutes: (v: number) => Number.isInteger(v) && v >= 0 && v <= 1440, days: (v: string) => /^[0-6]{0,7}$/.test(v) },
};

function merge<T extends object>(base: T, saved: unknown, rules: Record<string, ((v: never) => boolean) | undefined> = {}): T {
  if (!isObject(saved)) return structuredClone(base);
  const out: Record<string, unknown> = {};
  for (const [key, fallback] of Object.entries(base)) {
    const value = saved[key];
    if (isObject(fallback)) out[key] = merge(fallback, value, INNER[key as keyof Settings]);
    else out[key] = typeof value === typeof fallback && (rules[key]?.(value as never) ?? true) ? value : fallback;
  }
  return out as T;
}
/** 1.0.0’ın varsayılan yeşili. O sürüm bütün ayarları birlikte yazdığı için seçilmemişken de kayıtta durur. */
const OLD_ACCENT = '#71ebc4';
export function readSettings(saved: unknown): Settings {
  const s = merge(defaultSettings, saved, RULES);
  return isObject(saved) && !saved.format && s.accent === OLD_ACCENT ? { ...s, accent: defaultSettings.accent } : s;
}
/** Kayda yazılan hâl. Biçim numarası, bundan sonra seçilen yeşili 1.0.0’dan kalandan ayırır. */
export const storedSettings = (settings: Settings) => ({ format: 2, ...settings });
export const patchSettings = (current: Settings, patch: SettingsPatch): Settings => merge(current, patch, RULES);
