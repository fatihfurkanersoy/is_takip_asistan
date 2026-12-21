// GitLab bağlantısı: anahtarı saklar, belirli aralıkla okur, sonucu kayıtlara öneri olarak yansıtır.
import { Refusal } from '../core/commands.ts';
import { addDays, dayAt, diffDays } from '../core/dates.ts';
import { absorb, forget, linkedIssues, parseAddress } from '../core/gitlab.ts';
import { newId } from '../core/ids.ts';
import { noLink, type LinkStatus } from '../core/protocol.ts';
import { GitLab, GitLabError, type Access, type Fetch } from './gitlab.ts';
import type { Records } from './records.ts';

/** Anahtarın şifreli saklandığı yer. Kayıtlara ve yedeklere girmez. */
export interface Vault { save(secret: string): Promise<boolean>; load(): Promise<string | null>; clear(): Promise<void> }
interface Options { records: Records; vault: Vault; now: () => number; fetch?: Fetch; onStatus?: () => void; log?: (where: string, error: unknown) => void }

const EVERY = 15 * 60_000;
/** Uzun aradan sonra da en çok bu kadar geriye bakılır. */
const LOOK_BACK = [14, 90] as const;

export class GitLabLink {
  status = noLink;
  #o: Options;
  #client: { access: Access; git: GitLab } | null = null;
  #next = 0;
  #work: Promise<void> | null = null;

  constructor(options: Options) {
    this.#o = options;
  }
  get #settings() {
    return this.#o.records.settings.gitlab;
  }
  #report(patch: Partial<LinkStatus>) {
    this.status = { ...this.status, ...patch };
    this.#o.onStatus?.();
  }

  /** Anahtar yalnız verildiği sunucu için kullanılır. */
  async #open(url: string): Promise<GitLab | null> {
    if (this.#client?.access.url === url) return this.#client.git;
    const saved = await this.#o.vault.load().catch(() => null);
    const access = saved ? (JSON.parse(saved) as Access) : null;
    if (access?.url !== url) return null;
    return this.#use(access);
  }
  #use(access: Access) {
    const git = new GitLab(access, this.#o.fetch);
    this.#client = { access, git };
    return git;
  }

  async connect(address: string, token: string) {
    const place = parseAddress(address);
    if (!place?.project) throw new Refusal('GitLab’daki iş listesinin adresini yapıştır.');
    const { url } = place, typed = token.trim();
    const git = typed ? new GitLab({ url, token: typed }, this.#o.fetch) : await this.#open(url);
    if (!git) throw new Refusal('Bu sunucunun erişim anahtarını yaz.');
    const project = await git.project(place.project);
    if (typed) {
      const kept = await this.#o.vault.save(JSON.stringify({ url, token: typed }));
      this.#use({ url, token: typed });
      this.#report({ note: kept ? null : 'Anahtar bu bilgisayarda saklanamadı, Asistan kapanınca yeniden istenir.' });
    }
    this.#o.records.saveSettings({ gitlab: { on: true, url, project } });
    await this.read();
  }
  async leave() {
    await this.#work;
    await this.#o.vault.clear();
    this.#client = null;
    const { own } = this.#o.records;
    this.#o.records.saveSettings({ gitlab: { on: false } });
    own.setMeta('gitlab', undefined);
    own.external(forget(own.state, 'gitlab'));
    this.#report(noLink);
  }

  /** Her dakika çağrılır, zamanı gelince okur. */
  async tick() {
    if (this.#o.now() >= this.#next) await this.read();
  }
  /** Aynı anda tek okuma yapılır. */
  read(): Promise<void> {
    return (this.#work ??= this.#read().finally(() => (this.#work = null)));
  }
  async #read() {
    const { records, now } = this.#o, { on, url, project } = this.#settings;
    if (!on) return;
    this.#next = now() + EVERY;
    const git = await this.#open(url);
    if (!git) return this.#report({ ready: false, problem: 'Erişim anahtarını yeniden yaz.' });
    const last = records.own.getMeta<{ at: number }>('gitlab')?.at ?? null;
    this.#report({ ready: true, busy: true, at: last });
    try {
      const today = dayAt(now()), back = last ? diffDays(dayAt(last), today) + 1 : 0;
      const { reading, limited } = await git.read(project, linkedIssues(records.own.state, url), addDays(today, -Math.min(LOOK_BACK[1], Math.max(LOOK_BACK[0], back))));
      // Okurken bağlantı kapatıldıysa sonuç atılır.
      if (!this.#settings.on || this.#settings.url !== url) return this.#report({ busy: false });
      const at = now();
      records.own.external(absorb(records.own.state, reading, { now: at, today, id: () => newId(at) }));
      records.own.setMeta('gitlab', { at });
      this.#report({ busy: false, at, problem: null, ...(limited && { note: 'Gönderimlerin de görünmesi için anahtara read_user izni ekle.' }) });
    } catch (error) {
      if (error instanceof GitLabError) this.#next = Math.max(this.#next, now() + error.wait);
      else this.#o.log?.('gitlab', error);
      this.#report({ busy: false, problem: error instanceof Refusal ? error.message : 'GitLab’dan beklenmeyen bir yanıt geldi.' });
    }
  }
}
