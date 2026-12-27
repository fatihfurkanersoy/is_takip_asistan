// GitLab bağlantısı: anahtarı saklar, belirli aralıkla kişisel işleri okur, sonucu kayıtlara öneri olarak yansıtır.
// Önerilere giden tek yol buradaki okumadır. Ekip okuması (team-link.ts) yalnız istemciyi paylaşır.
import { Refusal } from '../core/commands.ts';
import { addDays, dayAt, diffDays } from '../core/dates.ts';
import { absorb, firstDues, forget, linkedIssues, linkKey, offeredIssues, parseAddress, pathOf, rivalsOf, siteOf, type FirstDue, type RawIssue, type Rivals } from '../core/gitlab.ts';
import type { State } from '../core/model.ts';
import { newId } from '../core/ids.ts';
import { isSource, type ProjectLabel } from '../core/label-projects.ts';
import { noLink, type LinkStatus } from '../core/protocol.ts';
import { donePercent } from '../core/team.ts';
import { wikiPlace, type WikiPage } from '../core/wiki.ts';
import { GitLab, GitLabError } from './gitlab.ts';
import { NOT_KEPT, ServerKey, type Fetch, type Vault } from './outside.ts';
import type { Records } from './records.ts';

interface Options {
  records: Records; vault: Vault; now: () => number; fetch?: Fetch; onStatus?: () => void; log?: (where: string, error: unknown) => void;
  /** Bağlantı kuruldu ya da kesildi: önceki hesaptan kalan her şey bırakılmalı. */
  onAccount?: () => void;
  /** Kişisel okuma bitti. */
  onRead?: () => void;
  /** Bağı olan görevlerle aynı adı ve etiketleri taşıyan yeni işler çıktı. Bağlar değişmedi. */
  onRivals?: (news: Rivals[]) => void;
  /** Tarihsiz işlere ilk kez son gün geldi. Her iş bir kez söylenir. */
  onDated?: (news: FirstDue[]) => void;
}
/** Bu açılıştaki son kişisel okuma. Yalnız bellekte durur, yeni istek göndermeden günlükteki aramaya da yarar. */
export interface Personal {
  url: string; project: string; at: number; me: number | null;
  /** Bana atanmış açık işler ile görevlerime bağlı olanlar. */
  issues: RawIssue[]; linked: RawIssue[];
}
/**
 * Kayıtlarda duran son okuma. `user` okuyan hesaptır, sunucu hiç söylemediyse yoktur.
 * `partial`, bana atanmış işlerin tamamının görülemediğini söyler. `ended` açıklamasında %100 yazan işlerdir: internet yokken açılınca da bilinsinler.
 */
export interface LastRead { at: number; user?: number; partial?: true; ended?: number[] }

const rivalsIn = (s: State) => rivalsOf(Object.values(s.tasks), Object.values(s.suggestions), s.sections).filter((r) => r.link);
/** İlk son günü söylenmiş işler. */
const DATED = 'gitlab-ilk-gun', DATED_MOST = 1000;
const namesOf = ({ task, issues }: Rivals) => issues.map((x) => `${task.id} ${x.id}`);

const UNCLEAR = 'Bazı işlerin sana atandığı doğrulanamadı, önerilere eklenmedi.';
const NO_PUSHES = 'Gönderimlerin de görünmesi için anahtara read_user izni ekle.';
/** Buradan okunan her satırın kimliği böyle başlar. */
const ROWS = 'gl:';
const EVERY = 15 * 60_000;
/** Uzun aradan sonra da en çok bu kadar geriye bakılır. */
const LOOK_BACK = [14, 90] as const;

export class GitLabLink {
  status = noLink;
  personal: Personal | null = null;
  /** Sunucu beklettiyse bu ana kadar hiçbir okuma istenmez. */
  wait = 0;
  /** Anahtar saklanabildi mi? Saklanamadıysa Ayarlar’da yazar. */
  #kept = true;
  #o: Options;
  #key: ServerKey;
  #client: { url: string; git: GitLab } | null = null;
  #next = 0;
  #work: Promise<void> | null = null;
  /** Yedekten dönünce artar. Neyin okunacağına önceki kayıtlara bakıp karar vermiş okumanın sonucu atılır. */
  #epoch = 0;

  constructor(options: Options) {
    this.#o = options;
    this.#key = new ServerKey(options.vault);
    options.records.onRestore(() => {
      this.#epoch++;
      this.personal = null;
      this.#next = this.wait;
    });
    this.apply();
  }
  get #settings() {
    return this.#o.records.settings.gitlab;
  }
  /** Bağlantı kapalıyken eski bir işlemi geri almak onun önerilerini getirmez. */
  apply() {
    if (this.#settings.on) return;
    this.#o.records.own.cut(ROWS);
    if (this.status !== noLink) this.#report(noLink);
  }
  /** Bırakılan hesabın önerileri, geçtikleri ve hareketleri silinir, geri alınınca da gelmez. */
  #drop() {
    const { own } = this.#o.records;
    own.external(forget(own.state, 'gitlab'));
    own.cut(ROWS);
  }
  #report(patch: Partial<LinkStatus>) {
    this.status = patch === noLink ? noLink : { ...this.status, ...patch };
    this.#o.onStatus?.();
  }

  async #open(url: string): Promise<GitLab | null> {
    if (this.#client?.url === url) return this.#client.git;
    const token = await this.#key.for(url);
    if (!token) return null;
    // Anahtar beklenirken başka bir okuma aynı istemciyi kurmuş olabilir.
    if (this.#client?.url !== url) this.#client = { url, git: new GitLab({ url, token }, this.#o.fetch) };
    return this.#client.git;
  }
  /** Ekip okuması da aynı güvenli istemciden geçer. Bağlantı kapalıysa ya da anahtar yoksa null. */
  async client(): Promise<GitLab | null> {
    return this.#settings.on ? this.#open(this.#settings.url) : null;
  }

  async connect(address: string, token: string) {
    const place = parseAddress(address);
    if (!place?.project) throw new Refusal('GitLab’daki iş listesinin adresini yapıştır.');
    const { url } = place, typed = token.trim();
    const git = typed ? new GitLab({ url, token: typed }, this.#o.fetch) : await this.#open(url);
    if (!git) throw new Refusal('Bu sunucunun erişim anahtarını yaz.');
    const project = await git.project(place.project), { records } = this.#o;
    if (typed) {
      this.#kept = await this.#key.keep(url, typed);
      const user = (await git.me().catch(() => null))?.id;
      const before = records.own.getMeta<LastRead>('gitlab')?.user, moved = siteOf(this.#settings.url) !== siteOf(url);
      this.#client = { url, git };
      this.#report({ note: this.#kept ? null : NOT_KEPT });
      // Başka sunucuya ya da hesaba geçildiyse öncekinin önerileri, geçtikleri ve son okuması yenisine kalmaz.
      if (moved || (user && before && user !== before)) {
        this.#drop();
        records.own.setMeta('gitlab', undefined);
      }
    }
    if (project !== this.#settings.project) records.own.cut(ROWS);
    records.saveSettings({ gitlab: { on: true, url, project } });
    this.personal = null;
    this.wait = 0;
    this.#o.onAccount?.();
    // Önceki bağlantının süren okuması beklenir, sonucu `#read` içinde atılır.
    await this.#work;
    await this.read();
  }
  async leave() {
    await this.#work;
    await this.#key.clear();
    this.#client = null;
    this.personal = null;
    this.#o.records.saveSettings({ gitlab: { on: false } });
    this.#o.records.own.setMeta('gitlab', undefined);
    this.#drop();
    this.#o.onAccount?.();
    this.#report(noLink);
  }

  /** Bağlı projenin S3 etiketleri. Yalnız kullanıcı proje eklerken okunur. */
  async labels(): Promise<ProjectLabel[]> {
    const git = await this.client();
    if (!git) throw new Refusal('Önce GitLab’a bağlan.');
    return (await git.labels(this.#settings.project)).filter((x) => isSource(x.name));
  }
  /** Projeye bağlanan wiki’nin sayfaları. Wiki bağlı sunucuda değilse null. */
  async wiki(address: string): Promise<WikiPage[] | null> {
    const { on, url } = this.#settings, place = on ? wikiPlace(address, url) : null;
    const git = place && (await this.#open(url));
    return git ? git.wiki(place) : null;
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
    const { records, now } = this.#o, { on, url, project } = this.#settings, epoch = this.#epoch;
    if (!on) return;
    this.#next = now() + EVERY;
    const git = await this.#open(url);
    if (!git) return this.#report({ ready: false, problem: 'Erişim anahtarını yeniden yaz.' });
    const last = records.own.getMeta<LastRead>('gitlab');
    this.#report({ ready: true, busy: true, at: last?.at ?? null });
    try {
      const today = dayAt(now()), back = last ? diffDays(dayAt(last.at), today) + 1 : 0, { state } = records.own;
      const { reading, me, whole, unclear, limited } = await git.read(
        project, linkedIssues(state, url), offeredIssues(state, url, project), addDays(today, -Math.min(LOOK_BACK[1], Math.max(LOOK_BACK[0], back))),
      );
      // Okurken bağlantı kapatıldıysa, başka proje ve hesaba geçildiyse ya da yedekten dönüldüyse sonuç atılır.
      const { on, url: server, project: place } = this.#settings;
      if (epoch !== this.#epoch || !on || server !== url || place !== project || this.#client?.git !== git) return this.#report({ busy: false });
      // Başka hesaptayken alınmış bir yedeğe dönüldüyse ya da bağlanırken kimlik okunamadıysa öncekinin satırları burada kalkar.
      if (me && last?.user && me.id !== last.user) this.#drop();
      const at = now();
      this.personal = { url, project, at, me: me?.id ?? null, issues: reading.issues, linked: reading.linked };
      const old = records.own.state, before = new Set(rivalsIn(old).flatMap(namesOf));
      records.own.external(absorb(records.own.state, reading, { now: at, today, id: () => newId(at) }));
      const fresh = rivalsIn(records.own.state).filter((r) => namesOf(r).some((name) => !before.has(name)));
      if (fresh.length) this.#o.onRivals?.(fresh);
      const told = records.own.getMeta<string[]>(DATED) ?? [], dated = firstDues(old, records.own.state).filter((x) => !told.includes(linkKey(x.link)));
      if (dated.length) {
        records.own.setMeta(DATED, [...dated.map((x) => linkKey(x.link)), ...told].slice(0, DATED_MOST));
        this.#o.onDated?.(dated);
      }
      const user = me?.id ?? last?.user, all = [...reading.issues, ...reading.linked.filter((i) => pathOf(i) === project)];
      records.own.setMeta('gitlab', {
        at, ...(user && { user }), ...(!whole && { partial: true }), ended: [...new Set(all.filter((i) => donePercent(i.description) === 100).map((i) => i.iid))],
      } satisfies LastRead);
      this.#report({ busy: false, at, problem: null, note: unclear ? UNCLEAR : limited ? NO_PUSHES : this.#kept ? null : NOT_KEPT });
      this.#o.onRead?.();
    } catch (error) {
      if (error instanceof GitLabError) {
        this.wait = Math.max(this.wait, now() + error.wait);
        this.#next = Math.max(this.#next, this.wait);
      } else this.#o.log?.('gitlab', error);
      this.#report({ busy: false, ...(epoch === this.#epoch && { problem: error instanceof Refusal ? error.message : 'GitLab’dan beklenmeyen bir yanıt geldi.' }) });
    }
  }
}
