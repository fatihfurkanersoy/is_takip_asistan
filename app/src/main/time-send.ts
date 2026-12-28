// Günlükteki tikle GitLab’a süre yazma, düzeltme ve silme (K68, K70). GitLab’ı değiştiren tek yer burasıdır, yalnız kullanıcının kendi süre kayıtlarına dokunur.
// Her istekten önce o günler yeniden okunur ve işlem saklanır. Yanıtı gelmeyen istek kendiliğinden tekrarlanmaz: sonucu sonraki okuma gösterir.
import { LIMITS } from '../core/assist-limits.ts';
import { Refusal } from '../core/commands.ts';
import type { Day } from '../core/dates.ts';
import { newId } from '../core/ids.ts';
import type { Id, WorkEntry } from '../core/model.ts';
import type { SendMode, Sent, TimeWork } from '../core/protocol.ts';
import { clearPlan, fixPlan, logsOf, matesIn, planSign, sendPlan, type TimePlan } from '../core/time-plan.ts';
import { isBacked, released, written } from '../core/time-sync.ts';
import { askedOf, gapOf, troublesOf } from '../core/time-view.ts';
import { isIn, sortTimes, spentAt, type TimesRead } from '../core/timelogs.ts';
import { fieldSpan } from '../core/work.ts';
import { DeniedError, GitLabError, UnsureError } from './gitlab.ts';
import type { Records } from './records.ts';
import { RANK, type Place, type Times } from './times.ts';

interface Options { records: Records; times: Times; now: () => number; onView?: () => void; log?: (where: string, error: unknown) => void }
type Kind = 'send' | 'fix' | 'clear' | 'drop';
/** Sunucuya gitmek üzere olan işlem. Program bu sırada kapanırsa ya da yanıt gelmezse sonucu okunana kadar burada durur. Günlük metni saklanmaz. */
interface Op { id: Id; kind: Kind; entry: Id; mates: Id[]; days: Day[]; scope: string; at: number }

const OPS = 'timeOps', SCOPE = 'api';
export const NO_SCOPE = 'GitLab anahtarının süre yazma izni yok. Ayarlar’dan `api` izinli bir anahtar yaz.';
const UNSURE = 'GitLab’dan yanıt gelmedi. Süre yazılmış olabilir, yeniden kontrol edilene kadar gönderilmez.';
const FIRST = 'GitLab’daki sürelerin ilk kez alınıyor. Bitince gönderebilirsin.', NOT_YET = 'GitLab’daki sürelerin henüz alınamadı, gelince gönderebilirsin.';
const CHANGED = 'GitLab’daki süreler ya da günlük bu arada değişti. Farka yeniden bak.';

export class TimeSend {
  #o: Options;
  #active = new Map<Id, 'sending' | 'removing'>();
  #denied: 'scope' | 'old' | null = null;
  /** İzinler bu bağlantıda soruldu mu? */
  #asked = false;

  constructor(options: Options) {
    this.#o = options;
    options.times.onRead = (read, started) => this.#settle(read, started);
    options.records.onRestore(() => this.reset());
  }
  /** Yeni bağlantının izinleri yeniden sorulur. */
  reset() {
    this.#denied = null;
    this.#asked = false;
  }
  get mode(): SendMode {
    const { records } = this.#o, { on, send } = records.settings.gitlab;
    return on && send && !records.demo ? (this.#denied ?? 'on') : 'off';
  }
  get #ops(): Op[] {
    return this.#o.records.own.getMeta<Op[]>(OPS) ?? [];
  }
  #keepOps(ops: Op[]) {
    this.#o.records.own.setMeta(OPS, ops.length ? ops : undefined);
    this.#o.onView?.();
  }
  get working(): Record<Id, TimeWork> {
    return { ...Object.fromEntries(this.#ops.map((op) => [op.entry, 'unsure' as const])), ...Object.fromEntries(this.#active) };
  }
  /** Her dakika. Anahtarın izni bağlantı başına bir kez sorulur, eksikse kullanıcı ilk tıklamadan önce öğrenir. */
  tick() {
    const { records, times, log } = this.#o;
    if (this.#asked || !records.settings.gitlab.on || !records.settings.gitlab.send || records.demo) return;
    this.#asked = true;
    void times.add(RANK.recent, async () => {
      const place = await times.open(), scopes = await place.git.scopes();
      times.hold(place);
      if (scopes && !scopes.includes(SCOPE)) this.#denied = 'scope';
      this.#o.onView?.();
    }).catch((error) => {
      this.#asked = false;
      if (!(error instanceof Refusal)) log?.('anahtarın izni', error);
    });
  }

  /** Boş kutunun tiki. Süre zaten GitLab’daysa yazmadan işaretler, belirsizse ya da farklıysa yazmaz. */
  async send(id: Id): Promise<Sent> {
    let sent: Sent = 'look';
    await this.#one(id, 'sending', async (place) => {
      const { records: { own }, times } = this.#o;
      await times.renew(place, [this.#entry(id).day], LIMITS.timesFresh);
      const e = this.#entry(id);
      if (isBacked(e)) {
        if (e.markedAt === null) own.run({ type: 'work.mark', id, done: true });
        sent = gapOf(this.#entry(id), own.state.timeLogs) ? 'look' : 'there';
      } else if (e.markedAt === null && !askedOf(troublesOf(own.state, place.scope)).has(id)) {
        const plan = sendPlan(e);
        if (!plan.add.length) throw new Refusal(e.link ? 'Önce bu çalışmanın süresini yaz.' : 'Önce bu çalışmanın GitLab işini seç.');
        await this.#apply(place, 'send', e, plan);
        sent = 'sent';
      }
    });
    return sent;
  }
  /** Farkı kapatır. */
  fix = (id: Id, sign: string) => this.#agreed(id, 'fix', sign);
  /** İşareti kaldırırken kaydı GitLab’dan da siler, satır günlükte kalır. */
  clear = (id: Id, sign: string) => this.#agreed(id, 'clear', sign);
  /** Satırı hem GitLab’dan hem günlükten siler. */
  drop = async (id: Id, sign: string) => {
    await this.#agreed(id, 'drop', sign);
    if (this.#o.records.own.state.workEntries[id]) this.#o.records.own.run({ type: 'work.remove', id });
  };
  #plan(kind: Kind, e: WorkEntry): TimePlan {
    const { state } = this.#o.records.own;
    return kind === 'fix' ? fixPlan(state, e) : clearPlan(state, e);
  }
  #agreed(id: Id, kind: Kind, sign: string) {
    return this.#one(id, kind === 'fix' ? 'sending' : 'removing', async (place) => {
      const { own } = this.#o.records, days = (e: WorkEntry) => [e.day, ...[e, ...matesIn(own.state, e)].flatMap((x) => logsOf(own.state, x)).map((t) => t.day)];
      await this.#o.times.renew(place, days(this.#entry(id)), 0);
      const e = this.#entry(id), plan = this.#plan(kind, e);
      if (kind !== 'fix' && e.source?.pool) throw new Refusal('Bu kaydın GitLab’daki payı belli değil. Önce uyarılardan ortak süreyi paylaştır.');
      if (planSign(plan) !== sign) throw new Refusal(CHANGED);
      if (plan.add.length || plan.remove.length) await this.#apply(place, kind, e, plan);
    });
  }
  #entry(id: Id): WorkEntry {
    const e = this.#o.records.own.state.workEntries[id];
    if (!e) throw new Refusal('Bu kayıt artık yok.');
    return e;
  }
  /** Bir satırda aynı anda tek işlem olur, ikinci tıklama istek üretmez. */
  async #one(id: Id, work: 'sending' | 'removing', run: (place: Place) => Promise<void>) {
    const { times, onView } = this.#o;
    if (this.#active.has(id)) return;
    if (this.mode === 'off') throw new Refusal('Tikle gönderme kapalı.');
    if (this.mode === 'scope') throw new Refusal(NO_SCOPE);
    // Bütün kayıtlar bilinmeden yazılan süre orada zaten olabilir.
    const ready = () => { if (times.isFirst) throw new Refusal(times.view.problem ? `${NOT_YET} ${times.view.problem}` : FIRST); };
    ready();
    this.#entry(id);
    this.#active.set(id, work);
    onView?.();
    try {
      await times.add(RANK.write, async () => {
        const place = await times.open(), op = this.#ops.find((x) => x.entry === id);
        ready();
        if (op) {
          // Önceki isteğin sonucu bilinmeden yenisi gitmez.
          await times.renew(place, op.days, 0);
          if (this.#ops.some((x) => x.entry === id)) throw new Refusal(UNSURE);
        }
        await run(place);
      });
    } catch (error) {
      if (error instanceof DeniedError) {
        if (error.why === 'old') this.#denied = 'old';
        else this.#asked = false; // Anahtarın izni bağlandıktan sonra değişmiş olabilir.
        this.tick();
      }
      if (error instanceof GitLabError && error.wait) times.failed(error);
      throw error;
    } finally {
      this.#active.delete(id);
      onView?.();
    }
  }

  /** Planı sırayla uygular: önce silinecekler, sonra yazılacaklar. Her adımın sonucu hemen kayda geçer. */
  async #apply(place: Place, kind: Kind, e: WorkEntry, plan: TimePlan) {
    const { records: { own }, times, now } = this.#o, { git, server, project } = place, targets: number[] = [];
    for (const { link } of plan.add) {
      if (!isIn(link.url, server, project)) throw new Refusal('Bu iş bağlı projede değil, süresi gönderilemez.');
      const issue = await git.issueId(project, link.iid);
      if (!isIn(issue.url, server, project)) throw new Refusal('Bu iş artık bağlı projede değil, süresi gönderilemez.');
      targets.push(issue.id);
    }
    times.hold(place);
    const op: Op = {
      id: newId(now()), kind, entry: e.id, mates: plan.add.flatMap((a) => [a.entry, ...(a.mates ?? [])]).filter((id) => id !== e.id), scope: place.scope, at: now(),
      days: [...new Set([...plan.remove.map((t) => t.day), ...plan.add.map((a) => a.day)])],
    };
    this.#keepOps([...this.#ops, op]);
    try {
      for (const log of plan.remove) {
        times.hold(place);
        await git.dropTime(log.no);
        times.hold(place);
        own.external(released(own.state, log, kind === 'clear' || kind === 'drop' ? e.id : null, times.context));
      }
      for (const [i, a] of plan.add.entries()) {
        times.hold(place);
        const raw = await git.addTime({ issue: targets[i]!, spent: fieldSpan(a.minutes), at: spentAt(a.day, now()), summary: a.summary });
        times.hold(place);
        const [log] = sortTimes({ times: [raw], unread: 0, total: null }, { ...place, from: '0001-01-01', to: '9999-12-31' }).logs;
        if (!log) throw new UnsureError('GitLab yazdığı süreyi göstermedi.');
        own.external(written(own.state, a.entry, log, times.context, a.mates));
      }
    } catch (error) {
      // Sonucu bilinmeyen işlem saklanır. Reddedilen istek ise hiçbir şey değiştirmemiştir.
      if (error instanceof UnsureError) {
        this.#keepOps(this.#ops.map((x) => (x.id === op.id ? { ...x, at: now() } : x)));
        times.soon();
        throw new Refusal(UNSURE);
      }
      if (error instanceof GitLabError) this.#keepOps(this.#ops.filter((x) => x.id !== op.id));
      throw error;
    }
    this.#keepOps(this.#ops.filter((x) => x.id !== op.id));
  }

  /** Okunan dönemdeki bekleyen işlemler. Karşılığı bulunan hemen biter; bulunmayan, istek sunucuda sürüyor olabileceği için bir süre daha bekler. */
  #settle(read: TimesRead, started: number) {
    const { own } = this.#o.records, ops = this.#ops;
    if (!ops.length) return;
    const isMet = (day: Day) => day >= read.from && day <= read.to && !read.blind.includes(day);
    const left = ops.filter((op) => {
      if (op.scope !== read.scope) return false;
      if (!op.days.every(isMet)) return true;
      const e = own.state.workEntries[op.entry], clearing = op.kind === 'clear' || op.kind === 'drop';
      const isDone = !e || (clearing ? !isBacked(e) : isBacked(e) && !gapOf(e, own.state.timeLogs)) && op.mates.every((id) => isBacked(own.state.workEntries[id] ?? own.state.hiddenWorks[id] ?? { source: null }));
      if (!isDone && started - op.at < LIMITS.timesSettle) return true;
      this.#finish(op, e, clearing);
      return false;
    });
    if (left.length !== ops.length) this.#keepOps(left);
  }
  /** Silinen kaydın satırı: işareti kaldırılmak istenmişse kalkar, yeniden yazılacaktıysa “Düzeltme yarım kaldı” der. */
  #finish(op: Op, e: WorkEntry | undefined, clearing: boolean) {
    const { own } = this.#o.records;
    if (op.kind === 'send') return;
    const changes = [op.entry, ...op.mates].flatMap((id) => {
      const table = own.state.workEntries[id] ? 'workEntries' as const : 'hiddenWorks' as const, x = own.state[table][id], source = x?.source;
      if (!x || !source || source.ids.length) return [];
      const a = id === e?.id && clearing ? { source: null, markedAt: null, markedMinutes: null } : { source: { ...source, half: true as const } };
      return [{ t: table, id, b: { source, ...('markedAt' in a && { markedAt: x.markedAt, markedMinutes: x.markedMinutes }) }, a }];
    });
    own.external(changes);
  }
}
