import { addDays, dayAt } from '../core/dates.ts';
import type { State } from '../core/model.ts';
import { dueReminders, type Reminder } from '../core/reminders.ts';

/** Uygulama kapanıp açılsa da hatırlanması gerekenler. */
export interface ReminderMemory { sent: string[]; later: [key: string, at: number][] }
interface Options {
  state(): State; now(): number; lead(): number;
  load(): ReminderMemory | undefined; save(memory: ReminderMemory): void;
}

/** Hangi toplantı ne zaman hatırlatılacak? Nasıl gösterileceğine karışmaz. */
export class ReminderWatch {
  /** Kullanıcının henüz kapatmadığı uyarılar. */
  open: Reminder[] = [];
  #o: Options;
  #sent!: Set<string>;
  #later!: Map<string, number>;

  constructor(options: Options) {
    this.#o = options;
    this.reload();
  }
  /** Açılışta ve yedekten dönünce: gösterilen ve ertelenen uyarılar kayıtlardakilerdir. Daha kapatılmamış uyarı, orada ertelenmediyse ekranda kalır. */
  reload() {
    const memory = this.#o.load();
    this.#sent = new Set(memory?.sent);
    this.#later = new Map(memory?.later);
    this.open = this.open.filter((r) => !this.#later.has(r.key));
  }

  /** Dakikada bir ve kayıtlar değişince çağrılır. Yeni çıkan uyarıları döndürür. */
  check(): Reminder[] {
    const now = this.#o.now(), before = this.#sent.size + this.#later.size;
    for (const [key, at] of this.#later) if (at <= now && this.#later.delete(key)) this.#sent.delete(key);
    const due = dueReminders(this.#o.state(), now, new Set(), this.#o.lead());
    const fresh = due.filter((r) => !this.#sent.has(r.key)), waiting = new Set(this.open.map((r) => r.key));
    this.open = due.filter((r) => waiting.has(r.key) || fresh.includes(r));
    for (const r of fresh) this.#sent.add(r.key);
    if (fresh.length || before !== this.#sent.size + this.#later.size) this.#save(now);
    return fresh;
  }
  dismiss(key: string) {
    this.open = this.open.filter((r) => r.key !== key);
  }
  snooze(key: string, minutes = 5) {
    const now = this.#o.now();
    this.dismiss(key);
    this.#later.set(key, now + minutes * 60_000);
    this.#save(now);
  }

  #save(now: number) {
    // Anahtarın ortasında toplantının günü yazar.
    const yesterday = addDays(dayAt(now), -1), recent = (key: string) => key.split('/')[1]! >= yesterday;
    this.#sent = new Set([...this.#sent].filter(recent));
    this.#later = new Map([...this.#later].filter(([key]) => recent(key)));
    this.#o.save({ sent: [...this.#sent], later: [...this.#later] });
  }
}
