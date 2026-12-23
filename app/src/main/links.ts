// İsteğe bağlı bağlantılar. Hepsi kapalı gelir ve yalnız kullanıcının kendi kayıtlarıyla çalışır, örnek veriyle değil.
import { session } from 'electron';
import type { Status } from '../core/protocol.ts';
import { AiLink } from './ai-link.ts';
import { now, system } from './env.ts';
import { GitLabLink } from './gitlab-link.ts';
import { log } from './log.ts';
import { Mirror } from './mirror.ts';
import type { Fetch } from './outside.ts';
import type { Records } from './records.ts';
import { RocketLink } from './rocket-link.ts';
import { TeamLink, type TeamNews } from './team-link.ts';
import { aiVault, gitlabVault, rocketVault } from './vault.ts';

/**
 * Dışarı çıkan tek kapı. Arayüzün oturumu ağa tümüyle kapalıdır.
 * Bu ayrı oturum diske bir şey yazmaz; şirketin sertifika ve vekil sunucu ayarlarını Windows’tan alır.
 */
const fetchOutside: Fetch = (url, init) => session.fromPartition('baglanti', { cache: false }).fetch(url, init);

export class Links {
  onStatus = () => {};
  onTeam: (news: TeamNews) => void = () => {};
  readonly gitlab: GitLabLink;
  readonly team: TeamLink;
  readonly rocket: RocketLink;
  readonly ai: AiLink;
  readonly mirror: Mirror;

  constructor(records: Records) {
    const common = { records, now, log, fetch: fetchOutside, onStatus: () => this.onStatus() };
    this.gitlab = new GitLabLink({ ...common, vault: gitlabVault, onAccount: () => this.team.reset() });
    // Ekip okumasına kayıtlar verilmez, yalnız bağlantının yeri ve ekranın seçimleri verilir.
    this.team = new TeamLink({
      place: () => records.settings.gitlab, client: () => this.gitlab.client(), folder: system, now, log, onNews: (news) => this.onTeam(news),
      load: () => records.own.getMeta('team'), save: (choices) => records.own.setMeta('team', choices),
    });
    this.rocket = new RocketLink({ ...common, vault: rocketVault });
    this.ai = new AiLink({ ...common, vault: aiVault });
    this.mirror = new Mirror(common);
  }
  get status(): Pick<Status, 'gitlab' | 'rocket' | 'ai' | 'mirror'> {
    return { gitlab: this.gitlab.status, rocket: this.rocket.status, ai: this.ai.status, mirror: this.mirror.status };
  }
  /** Her dakika ve uykudan dönünce. Zamanı gelmeyen iş hiçbir şey yapmaz. */
  tick() {
    void this.gitlab.tick();
    void this.rocket.tick();
    void this.ai.tick();
    this.mirror.tick();
  }
  apply() {
    this.ai.apply();
    this.mirror.write();
  }
  stop() {
    this.mirror.stop();
  }
}
