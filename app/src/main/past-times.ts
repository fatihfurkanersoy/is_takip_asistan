// GitLab’a yazılmış son iki ayın sürelerini önizletir, onaylananları günlüğe alır. Kendiliğinden okumaz, GitLab’a yazmaz.
// Okunan süreler yalnız bellekte durur. Günlüğe giden satırlar arayüzden değil, buradaki okumadan kurulur.
import { Refusal } from '../core/commands.ts';
import { addDays, dayAt, type Day } from '../core/dates.ts';
import type { RunResult } from '../core/protocol.ts';
import { gatherTimes, importsOf, timesSpan, timesTable, type TimePick, type TimesReading } from '../core/timelogs.ts';
import type { GitLab } from './gitlab.ts';
import type { Records } from './records.ts';

const DEMO = 'Örnek veriler gezilirken geçmiş süreler alınmaz.', MOVED = 'Bağlantı ya da kayıtlar bu arada değişti. Süreleri yeniden oku.';
/** Sayfa bu süre içinde yeniden açılırsa sunucuya gidilmez. */
const FRESH = 5 * 60_000;

export interface PastTimesOptions { records: Records; client: () => Promise<GitLab | null>; now: () => number }

export class PastTimes {
  #o: PastTimesOptions;
  #held: { reading: TimesReading; at: number; today: Day } | null = null;
  /** Bağlantı, hesap ya da kayıtlar değişince artar: önceki okumanın sonucu gösterilmez, yazılmaz. */
  #epoch = 0;

  constructor(o: PastTimesOptions) {
    this.#o = o;
    o.records.onRestore(() => this.reset());
  }
  reset() {
    this.#held = null;
    this.#epoch++;
  }
  /** Son iki ayın, yalnız oturumdaki kullanıcıya ve bağlı projeye ait süreleri. Sunucunun sürümü bunu vermiyorsa null. */
  async read(again: boolean): Promise<TimesReading | null> {
    const { records, client, now } = this.#o, today = dayAt(now());
    if (records.demo) throw new Refusal(DEMO);
    if (!again && this.#held && this.#held.today === today && now() - this.#held.at < FRESH) return this.#held.reading;
    this.#held = null;
    const epoch = this.#epoch, { url: server, project } = records.settings.gitlab, git = await client();
    if (!git) throw new Refusal('Önce GitLab’a bağlan.');
    const user = (await git.me())?.username;
    if (!user) throw new Refusal('GitLab bu anahtarın kime ait olduğunu söylemedi. Süreler hesap bilinmeden alınmaz.');
    const [from, to] = timesSpan(today);
    // Sunucunun günü bu bilgisayarınkinden farklı başlayabilir: bir gün geniş istenir, fazlası toplanırken ayıklanır.
    const answer = await git.times(project, user, addDays(from, -1), addDays(to, 1));
    if (epoch !== this.#epoch) throw new Refusal(MOVED);
    const reading = answer && gatherTimes(answer, { server, project, user, from, to });
    this.#held = reading && { reading, at: now(), today };
    return reading;
  }
  /** Seçilenleri tek işlemde yazar. Satırlar günlüğün şimdiki hâliyle yeniden karşılaştırılır. */
  take(picks: TimePick[]): RunResult {
    const { records: { demo, own } } = this.#o, reading = this.#held?.reading;
    if (demo) throw new Refusal(DEMO);
    if (!reading) throw new Refusal(MOVED);
    const rows = importsOf(timesTable(own.state, reading), reading.site, picks);
    if (!rows) throw new Refusal('Günlük bu arada değişti. Listeye yeniden bak.');
    return own.run({ type: 'work.import', rows });
  }
}
