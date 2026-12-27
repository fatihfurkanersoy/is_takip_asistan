// Açık olan kayıtlar: kullanıcının kendi verisi ya da ondan ayrı duran örnek veri.
import { dayAt } from '../core/dates.ts';
import { demoState } from '../core/demo.ts';
import { newId } from '../core/ids.ts';
import { diffStates, type Change } from '../core/model.ts';
import { SETUP_STEPS, type SetupStep } from '../core/protocol.ts';
import { firstSettings, patchSettings, readSettings, storedSettings, type Settings, type SettingsPatch } from '../core/settings.ts';
import { MEMORY, Store, type StoreOptions } from './store.ts';

/** İlk kurulumda kalınan adım. Yalnız kayıt dosyası ilk kez oluşunca yazılır, bitince silinir. */
const SETUP = 'setup';

export class Records {
  readonly own: Store;
  settings: Settings;
  onChange: (changes: Change[]) => void = () => {};
  onSettings: (settings: Settings) => void = () => {};
  #demo: Store | null = null;
  #restored: (() => void)[] = [];
  #now: () => number;
  #log: StoreOptions['log'];

  constructor(folder: string, now: () => number, { updating, log }: Pick<StoreOptions, 'updating' | 'log'> = {}) {
    this.#now = now;
    this.#log = log;
    this.own = Store.open(folder, { now, updating, log });
    this.own.onChange((changes) => this.store === this.own && this.onChange(changes));
    this.settings = readSettings(this.own.getMeta('settings'));
    if (!this.own.fresh) return;
    this.saveSettings(firstSettings);
    this.keepSetup(SETUP_STEPS[0]);
  }
  get store() {
    return this.#demo ?? this.own;
  }
  get demo() {
    return this.#demo !== null;
  }
  /** Bağlı GitLab projesi. Örnek veriler gezilirken yoktur, gerçek işler karışmaz. */
  get home(): { url: string; project: string } | null {
    const { on, url, project } = this.settings.gitlab;
    return on && url && project && !this.demo ? { url, project } : null;
  }
  /** Örnek veriler yalnız bellekte durur, kullanıcının klasörüne dokunmaz. */
  setDemo(on: boolean) {
    this.#demo?.close();
    this.#demo = null;
    if (!on) return;
    const now = this.#now(), store = Store.open(MEMORY, { now: this.#now, log: this.#log });
    store.external(diffStates(store.state, demoState({ now, today: dayAt(now), id: () => newId(now) })));
    store.onChange((changes) => this.onChange(changes));
    this.#demo = store;
  }
  /** Örnek veriler gezilirken kurulum görünmez, kendi kayıtlarına dönünce kaldığı adımdan sürer. */
  get setup(): SetupStep | null {
    const step = this.demo ? null : this.own.getMeta(SETUP);
    return SETUP_STEPS.find((x) => x === step) ?? null;
  }
  keepSetup(step: SetupStep | null) {
    this.own.setMeta(SETUP, SETUP_STEPS.find((x) => x === step));
  }
  saveSettings(patch: SettingsPatch) {
    this.settings = patchSettings(this.settings, patch);
    this.own.setMeta('settings', storedSettings(this.settings));
    this.onSettings(this.settings);
    return this.settings;
  }
  /**
   * Yedeğe dönülür dönülmez çağrılır. Dinleyen, önceki kayıtlardan bellekte kalanı bırakır, onlar için yolda olan yanıtı da
   * kullanmaz. Kayda bir şey yazmaz: öbür dinleyenler daha sırasını beklerken eski bilgi yeni kayıtlara karışırdı.
   */
  onRestore(listener: () => void) {
    this.#restored.push(listener);
  }
  /** Yedekteki kayıtlara ve ayarlara döner. Şimdiki hâl önce ayrıca yedeklenir. */
  restore(file: string) {
    // Dönüş reddedilirse örnek veriler açık kalır, ekrandaki işlem kullanıcının kayıtlarına yazılmaz.
    this.own.restoreFrom(file);
    // Yedeğe dönen ilk kez kurmuyor, yedek kurulum sürerken alınmış olsa da.
    this.keepSetup(null);
    this.setDemo(false);
    this.settings = readSettings(this.own.getMeta('settings'));
    for (const listener of this.#restored) {
      try {
        listener();
      } catch (error) {
        this.#log?.('yedekten dönüş', error);
      }
    }
  }
  close() {
    this.setDemo(false);
    this.own.close();
  }
}
