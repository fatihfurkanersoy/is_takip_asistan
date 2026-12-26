// İsteğe bağlı bağlantılar. Hepsi kapalı gelir ve yalnız kullanıcının kendi kayıtlarıyla çalışır, örnek veriyle değil.
import { session, shell } from 'electron';
import type { PoolIssue } from '../core/match.ts';
import type { Status, TimesView } from '../core/protocol.ts';
import { AiBook } from './ai-book.ts';
import { AiLink } from './ai-link.ts';
import { Assist } from './assist-link.ts';
import { Bell } from './bell.ts';
import { realClock } from './clock.ts';
import { now, pause, system } from './env.ts';
import { GitLabLink } from './gitlab-link.ts';
import { IssueDesk } from './issue-desk.ts';
import { IssuePool } from './issue-pool.ts';
import { log } from './log.ts';
import { Mirror } from './mirror.ts';
import type { Fetch } from './outside.ts';
import type { Records } from './records.ts';
import { RocketLink } from './rocket-link.ts';
import { TeamLink, type TeamNews } from './team-link.ts';
import { TimeSend } from './time-send.ts';
import { Times } from './times.ts';
import { aiVault, gitlabVault, rocketVault } from './vault.ts';

/**
 * Dışarı çıkan tek kapı. Arayüzün oturumu ağa tümüyle kapalıdır.
 * Bu ayrı oturum diske bir şey yazmaz; şirketin sertifika ve vekil sunucu ayarlarını Windows’tan alır.
 */
const fetchOutside: Fetch = (url, init) => session.fromPartition('baglanti', { cache: false }).fetch(url, init);
/** GitLab’ın istekleri. Chromium, daha önce kullanılmış bir bağlantı yanıtsız kopunca isteği kendisi yineler ve süre iki kez yazılırdı. Yazan istek bu yüzden her seferinde yeni bağlantıyla gider. */
const fetchGitLab: Fetch = async (url, init) => {
  if ((init?.method ?? 'GET') === 'GET') return fetchOutside(url, init);
  const once = session.fromPartition('yazma', { cache: false });
  await once.closeAllConnections();
  return once.fetch(url, init);
};

export class Links {
  /** Ana pencere ekranda mı? Tepside beklerken Planım ile Takvim için okunmaz, yalnız gecenin tam okuması yapılır. */
  isShown = () => false;
  onStatus = () => {};
  onTeam: (news: TeamNews) => void = () => {};
  onOpened: (issue: PoolIssue) => void = () => {};
  onTimes: () => void = () => {};
  readonly gitlab: GitLabLink;
  readonly team: TeamLink;
  /** Süre eşitlemesi, tikle gönderme ve zil. */
  readonly times: Times;
  readonly send: TimeSend;
  readonly bell: Bell;
  readonly rocket: RocketLink;
  readonly ai: AiLink;
  readonly book: AiBook;
  /** Günlükteki aramanın baktığı işler. Yeni bir eşitleme değildir, öbür okumaların sonucunu kullanır. */
  readonly pool: IssuePool;
  /** Yeni issue’nun etiketleri ve şablonu. */
  readonly desk: IssueDesk;
  readonly assist: Assist;
  readonly mirror: Mirror;
  #records: Records;

  constructor(records: Records) {
    this.#records = records;
    const common = { records, now, log, fetch: fetchOutside, onStatus: () => this.onStatus() }, clock = realClock(now);
    this.gitlab = new GitLabLink({ ...common, fetch: fetchGitLab, vault: gitlabVault, onAccount: () => {
      this.team.reset();
      this.pool.reset();
      this.desk.reset();
      this.assist.reset();
      this.times.reset();
      this.send.reset();
    }, onRead: () => { void this.keepFresh(); this.send.tick(); this.times.tick(); } });
    this.bell = new Bell(records, now);
    this.times = new Times({
      records, gitlab: this.gitlab, now, pause, log, isQuiet: () => !this.gitlab.status.busy && !this.team.status.reading, onView: () => this.onTimes(),
      onNews: ({ added, matched, gone, changed }) => this.bell.ring({
        text: 'GitLab süreleri eşitlendi', about: [added.length && `${added.length} çalışma günlüğe eklendi`, matched.length && `${matched.length} kayıt eşleşti`, changed.length && `${changed.length} süre değişti`, gone.length && `${gone.length} kayıt GitLab’da silinmiş`].filter(Boolean).join(' · '), go: 'times',
      }),
    });
    this.send = new TimeSend({ records, times: this.times, now, log, onView: () => this.onTimes() });
    // Ekip okumasına kayıtlar verilmez, yalnız bağlantının yeri ve ekranın seçimleri verilir.
    this.team = new TeamLink({
      place: () => records.settings.gitlab, client: () => this.gitlab.client(), folder: system, now, pause, log, onNews: (news) => this.onTeam(news),
      load: () => records.own.getMeta('team'), save: (choices) => records.own.setMeta('team', choices),
    });
    this.rocket = new RocketLink({ ...common, vault: rocketVault });
    this.book = new AiBook(records, now);
    this.ai = new AiLink({ ...common, vault: aiVault, book: this.book, onConnect: () => this.assist.reset() });
    this.pool = new IssuePool({ records, gitlab: this.gitlab, team: this.team, clock, log, onOpened: (issue) => this.onOpened(issue) });
    this.desk = new IssueDesk({ records, gitlab: this.gitlab, pool: this.pool, folder: system, now, log });
    this.assist = new Assist({ records, book: this.book, pool: this.pool, desk: this.desk, clock, log, fetch: fetchOutside, access: () => this.ai.access(), open: (url) => shell.openExternal(url) });
    this.mirror = new Mirror(common);
  }
  get status(): Pick<Status, 'gitlab' | 'rocket' | 'ai' | 'mirror'> {
    return { gitlab: this.gitlab.status, rocket: this.rocket.status, ai: this.ai.status, mirror: this.mirror.status };
  }
  get timesView(): TimesView {
    return { ...this.times.view, send: this.send.mode, working: this.send.working };
  }
  /** Her dakika ve uykudan dönünce. Zamanı gelmeyen iş hiçbir şey yapmaz. */
  tick() {
    void this.gitlab.tick();
    this.send.tick();
    this.times.tick();
    void this.rocket.tick();
    void this.ai.tick();
    void this.keepFresh();
    this.mirror.tick();
  }
  /** Her dakika, kişisel okumadan sonra ve pencereye dönünce. Ekip okuması önce başlar, havuz listeyi ondan alır ve ikinci kez istemez. */
  async keepFresh() {
    if (!this.#records.demo) await this.team.tick(this.isShown());
    await this.team.peek().listing;
    this.pool.tick();
  }
  apply() {
    this.gitlab.apply();
    this.ai.apply();
    this.assist.apply();
    this.mirror.write();
    this.onTimes();
  }
  stop() {
    this.mirror.stop();
  }
}
