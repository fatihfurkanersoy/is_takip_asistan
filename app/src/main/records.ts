// Açık olan kayıtlar: kullanıcının kendi verisi ya da ondan ayrı duran örnek veri.
import fs from 'node:fs';
import path from 'node:path';
import { dayAt } from '../core/dates.ts';
import { demoState } from '../core/demo.ts';
import { newId } from '../core/ids.ts';
import { diffStates, type Change } from '../core/model.ts';
import { patchSettings, readSettings, type Settings, type SettingsPatch } from '../core/settings.ts';
import { Store } from './store.ts';

export class Records {
  readonly own: Store;
  settings: Settings;
  onChange: (changes: Change[]) => void = () => {};
  onSettings: (settings: Settings) => void = () => {};
  #demo: Store | null = null;
  #folder: string;
  #now: () => number;

  constructor(folder: string, now: () => number) {
    this.#folder = folder;
    this.#now = now;
    this.own = Store.open(folder, { now });
    this.own.onChange((changes) => this.store === this.own && this.onChange(changes));
    this.settings = readSettings(this.own.getMeta('settings'));
  }
  get store() {
    return this.#demo ?? this.own;
  }
  get demo() {
    return this.#demo !== null;
  }
  setDemo(on: boolean) {
    const folder = path.join(this.#folder, 'ornek');
    this.#demo?.close();
    this.#demo = null;
    fs.rmSync(folder, { recursive: true, force: true });
    if (!on) return;
    const now = this.#now(), store = Store.open(folder, { now: this.#now });
    store.external(diffStates(store.state, demoState({ now, today: dayAt(now), id: () => newId(now) })));
    store.onChange((changes) => this.onChange(changes));
    this.#demo = store;
  }
  saveSettings(patch: SettingsPatch) {
    this.settings = patchSettings(this.settings, patch);
    this.own.setMeta('settings', this.settings);
    this.onSettings(this.settings);
    return this.settings;
  }
  /** Yedekteki kayıtlara ve ayarlara döner. Şimdiki hâl önce ayrıca yedeklenir. */
  restore(file: string) {
    this.setDemo(false);
    this.own.restoreFrom(file);
    this.settings = readSettings(this.own.getMeta('settings'));
  }
  close() {
    this.setDemo(false);
    this.own.close();
  }
}
