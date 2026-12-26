// Üst çubuktaki zilin bildirimleri. Bekleyen GitLab farkları buraya düşmez, onlar Çalışma Günlüğü’ndeki üçgendedir (K69).
import { newId } from '../core/ids.ts';
import type { BellItem, BellView } from '../core/protocol.ts';
import type { Records } from './records.ts';

const BELL = 'bell', MOST = 50, DAYS = 30 * 86_400_000;

export class Bell {
  onView: () => void = () => {};
  #records: Records;
  #now: () => number;

  constructor(records: Records, now: () => number) {
    this.#records = records;
    this.#now = now;
  }
  /** Örnek veriler gezilirken kullanıcının bildirimleri görünmez. */
  get view(): BellView {
    const { items, seen } = this.#kept;
    return this.#records.demo ? { items: [], seen } : { items: items.filter((x) => this.#now() - x.at < DAYS), seen };
  }
  get #kept(): BellView {
    return this.#records.own.getMeta<BellView>(BELL) ?? { items: [], seen: 0 };
  }
  #keep(patch: Partial<BellView>) {
    this.#records.own.setMeta(BELL, { ...this.#kept, ...patch });
    this.onView();
  }
  ring(news: Pick<BellItem, 'text' | 'about' | 'go'>) {
    const at = this.#now();
    this.#keep({ items: [{ id: newId(at), at, ...news }, ...this.#kept.items].slice(0, MOST) });
  }
  see() {
    if (this.view.items.some((x) => x.at > this.#kept.seen)) this.#keep({ seen: this.#now() });
  }
  clear() {
    this.#keep({ items: [], seen: this.#now() });
  }
}
