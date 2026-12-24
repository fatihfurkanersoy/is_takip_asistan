// GitLab’daki geçmiş sürelerin önizlemesi. Günlükle karşılaştırma kayıtlar değiştikçe yenilenir, günlüğe yalnız seçilenler gider.
import { timesTable, type TimeRow, type TimesReading } from '../../core/timelogs.ts';
import { a } from './app.svelte.ts';
import { api } from './bridge.ts';

const markOf = (r: TimeRow) => `${r.kind} ${r.key}`;
const placeOf = (r: TimesReading) => `${r.site} ${r.project} ${r.user}`;

class PastTimes {
  reading = $state.raw<TimesReading | null>(null);
  busy = $state(false);
  problem = $state('');
  /** GitLab’ın sürümü süreleri vermiyor. */
  missing = $state(false);
  /** Kullanıcının dokunduğu kutular. Satırın türü değişirse önceki seçim ona geçmez. */
  #picks = $state.raw<Record<string, boolean>>({});
  #place = '';
  #turn = 0;

  table = $derived(this.reading ? timesTable(a.state, this.reading) : null);
  chosen = $derived((this.table?.rows ?? []).filter((r) => this.isOn(r)));

  isOn(r: TimeRow) {
    return r.kind !== 'long' && (this.#picks[markOf(r)] ?? r.on);
  }
  pick(rows: TimeRow[], on: boolean) {
    this.#picks = { ...this.#picks, ...Object.fromEntries(rows.map((r) => [markOf(r), on])) };
  }
  /** Ekran açılınca ve istenince. Ana süreç az önce okuduysa sunucuya yeniden gitmez. */
  async read(again = false) {
    const turn = ++this.#turn;
    Object.assign(this, { reading: null, problem: '', missing: false, busy: true });
    try {
      const reading = await api.pastTimes(again);
      if (turn !== this.#turn) return;
      const place = reading ? placeOf(reading) : '';
      // Başka hesabın ya da projenin satırları için yapılmış seçim bunlara geçmez.
      if (place !== this.#place) this.#picks = {};
      this.#place = place;
      this.reading = reading;
      this.missing = !reading;
    } catch (error) {
      if (turn === this.#turn) this.problem = (error as Error).message;
    }
    if (turn === this.#turn) this.busy = false;
  }
  take() {
    return a.takeTimes(this.chosen.map(({ key, kind, minutes }) => ({ key, kind, minutes })));
  }
}
export const pastTimes = new PastTimes();
