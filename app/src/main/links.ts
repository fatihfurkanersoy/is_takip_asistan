// İsteğe bağlı bağlantılar. Hepsi kapalı gelir ve yalnız kullanıcının kendi kayıtlarıyla çalışır, örnek veriyle değil.
import fs from 'node:fs';
import { session, shell } from 'electron';
import { dayAt, fmtFar, type Day } from '../core/dates.ts';
import type { FirstDue, Rivals } from '../core/gitlab.ts';
import type { PoolIssue } from '../core/match.ts';
import type { ChatNews } from '../core/chat/box.ts';
import type { Status, TimesView } from '../core/protocol.ts';
import { AiBook } from './ai-book.ts';
import { AiLink } from './ai-link.ts';
import { Assist } from './assist-link.ts';
import { Bell } from './bell.ts';
import { ChatDesk } from './chat-desk.ts';
import { realClock } from './clock.ts';
import { asset, folder, now, pause, system, testing } from './env.ts';
import { GitLabLink } from './gitlab-link.ts';
import { IssueDesk } from './issue-desk.ts';
import { IssuePool } from './issue-pool.ts';
import { log } from './log.ts';
import { Mirror } from './mirror.ts';
import type { Fetch } from './outside.ts';
import type { Records } from './records.ts';
import { RocketClient } from './rocket-client.ts';
import { RocketLink } from './rocket-link.ts';
import { TeamLink, type TeamNews } from './team-link.ts';
import { TimeSend } from './time-send.ts';
import { Times } from './times.ts';
import { aiVault, chatVault, gitlabVault, rocketVault } from './vault.ts';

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

/** Bağı değiştirmeyen bilgi: görev eski işinde kalır, seçim satırdadır. */
function rivalNews(news: Rivals[]): Parameters<Bell['ring']>[0] {
  const [{ task, link, issues }] = news as [Rivals];
  if (news.length === 1) return { text: `${task.title} için #${issues.map((x) => x.link.iid).join(', #')} işi de eşleşiyor`, about: `Görev hâlâ #${link!.iid} işine bağlı`, go: 'task', task: task.id };
  return { text: `${news.length} görev için başka bir GitLab işi de eşleşiyor`, about: `${news.map((x) => x.task.title).join(', ')} · Bağları değişmedi`, go: null };
}

/** Tarihsiz işe ilk son gün geldi (K94). Yanıt beklemez, görevi varsa ona gider. */
export function datedNews(news: FirstDue[], today: Day): Parameters<Bell['ring']>[0] {
  const [{ link, due, task }] = news as [FirstDue], nameOf = (l: FirstDue['link']) => `#${l.iid} ${l.title ?? ''}`.trim();
  if (news.length === 1) return { text: `${nameOf(link)} için son gün ${fmtFar(due, today)} olarak belirlendi`, about: '', ...(task ? { go: 'task', task } : { go: null }) };
  return { text: `${news.length} GitLab işinin son günü belirlendi`, about: news.map((x) => `${nameOf(x.link)}: ${fmtFar(x.due, today)}`).join(' · '), go: null };
}

export class Links {
  /** Ana pencere ekranda mı? Tepside beklerken Planım ile Takvim için okunmaz, yalnız gecenin tam okuması yapılır. */
  isShown = () => false;
  onStatus = () => {};
  onTeam: (news: TeamNews) => void = () => {};
  onOpened: (issue: PoolIssue) => void = () => {};
  onTimes: () => void = () => {};
  onChat: (news: ChatNews) => void = () => {};
  readonly gitlab: GitLabLink;
  readonly team: TeamLink;
  /** Süre eşitlemesi, tikle gönderme ve zil. */
  readonly times: Times;
  readonly send: TimeSend;
  readonly bell: Bell;
  readonly rocket: RocketLink;
  /** Rocket.Chat iş takibi: arşiv, eşitleme, konular ve arama. */
  readonly chat: ChatDesk;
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
    }, onRead: () => { void this.keepFresh(); this.send.tick(); this.times.tick(); }, onRivals: (news) => this.bell.ring(rivalNews(news)), onDated: (news) => this.bell.ring(datedNews(news, dayAt(now()))) });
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
    // Saklanan mesajın okunması da Chat’in eşitlemesi de tek sıradan geçer. Sunucunun beklettiği süre program kapanınca da durur.
    const client = new RocketClient({
      clock, fetch: fetchOutside, random: Math.random, gap: testing ? 0 : 1000, window: testing ? 0 : 60_000,
      load: () => records.own.getMeta('rocketWait'), save: (rests) => records.own.setMeta('rocketWait', rests),
    });
    this.rocket = new RocketLink({ ...common, vault: rocketVault, client, onAccount: () => this.chat.account() });
    this.book = new AiBook(records, now);
    this.ai = new AiLink({ ...common, vault: aiVault, book: this.book, onConnect: () => this.assist.reset() });
    this.pool = new IssuePool({ records, gitlab: this.gitlab, team: this.team, clock, log, onOpened: (issue) => this.onOpened(issue) });
    this.desk = new IssueDesk({ records, gitlab: this.gitlab, pool: this.pool, folder: system, now, log });
    this.assist = new Assist({ records, book: this.book, pool: this.pool, desk: this.desk, clock, log, fetch: fetchOutside, access: () => this.ai.access(), open: (url) => shell.openExternal(url), ...(testing && { idleGap: 0 }) });
    this.mirror = new Mirror(common);
    this.chat = new ChatDesk({
      records, clock, client, vault: chatVault, folder, log, bell: this.bell, access: () => this.rocket.access(), refuse: () => this.rocket.refuse(),
      ai: () => records.settings.ai, usable: () => this.assist.usable, capacity: () => this.book.capacity.capacity, ask: (spec, lane, seat) => this.assist.ask(spec, lane, seat),
      isShown: () => this.isShown(), open: (url) => shell.openExternal(url), photo: () => fs.readFileSync(asset('ornek-gosterge.jpg')), onNews: (news) => this.onChat(news), ...(testing && { enter: 0 }),
    });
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
    this.chat.tick();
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
    this.chat.stop();
    this.mirror.stop();
  }
}
