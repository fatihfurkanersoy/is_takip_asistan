export interface Settings {
  // Görünüm
  accent: string;
  drawing: boolean;
  recent: boolean;
  // Kapatılabilen bölümler. Takvim çekirdektir, kapatılmaz.
  waits: boolean;
  chat: boolean;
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
  ai: { on: boolean; url: string; model: string; status: boolean; tasks: boolean; day: boolean };
  mirror: { on: boolean; folder: string };
}
/** İç içe bölümlerde yalnız değişen alan gönderilebilir. */
export type SettingsPatch = { [K in keyof Settings]?: Settings[K] extends object ? Partial<Settings[K]> : Settings[K] };

export const ACCENTS = ['#71ebc4', '#84baff', '#b99afe', '#f6c477', '#ed9ac4', '#8fd97f'] as const;
export const HOTKEYS = ['Control+Alt+H', 'Control+Shift+Space', 'Alt+Shift+A'] as const;

export const defaultSettings: Settings = {
  accent: ACCENTS[0], drawing: true, recent: true,
  waits: true, chat: true,
  lead: 10, remind: 'card', sound: true, tray: true, autostart: false, hotkey: HOTKEYS[0],
  gitlab: { on: false, url: '', project: '' },
  ai: { on: false, url: 'http://localhost:11434/v1', model: '', status: true, tasks: false, day: true },
  mirror: { on: false, folder: '' },
};

const isObject = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const RULES: Partial<Record<keyof Settings, (v: never) => boolean>> = {
  accent: (v: string) => /^#[0-9a-f]{6}$/i.test(v),
  lead: (v: number) => Number.isInteger(v) && v >= 0 && v <= 120,
  remind: (v: string) => v === 'card' || v === 'system',
};

function merge<T extends object>(base: T, saved: unknown, rules: Record<string, ((v: never) => boolean) | undefined> = {}): T {
  if (!isObject(saved)) return structuredClone(base);
  const out: Record<string, unknown> = {};
  for (const [key, fallback] of Object.entries(base)) {
    const value = saved[key];
    if (isObject(fallback)) out[key] = merge(fallback, value);
    else out[key] = typeof value === typeof fallback && (rules[key]?.(value as never) ?? true) ? value : fallback;
  }
  return out as T;
}
export const readSettings = (saved: unknown): Settings => merge(defaultSettings, saved, RULES);
export const patchSettings = (current: Settings, patch: SettingsPatch): Settings => merge(current, patch, RULES);
