// Planım’daki “Issues” ile Takvim’deki teslimlerin ortak kaynağı: ekip okumasının son bilgisi.
// Buradan istek gitmez, ne zaman okunacağına ana süreç karar verir. GitLab sekmesinin süzgeçleri bu listeyi değiştirmez.
import type { Day } from '../../core/dates.ts';
import { dayDeliveries, deliveries, myIssues } from '../../core/my-issues.ts';
import { team } from '../gitlab/team.svelte.ts';
import { a, clockOf } from './app.svelte.ts';

/** Liste neden görünmüyor? `ok` ise görünür, boş da olabilir. */
export type MineState = 'start' | 'demo' | 'off' | 'reading' | 'failed' | 'unknown' | 'ok';

class Mine {
  /** Bana atanan ve `@` ile anıldığım açık işler, son gününe göre. */
  all = $derived(team.team && !a.demo ? myIssues(a.state, team.team, a.settings.gitlab.url) : []);
  state = $derived<MineState>(
    a.demo ? 'demo' : !team.ready ? 'start' : !team.status.ready ? 'off' : team.team ? (team.team.me === null ? 'unknown' : 'ok') : team.status.problem ? 'failed' : 'reading');
  /** Görünen bilginin neden eski ya da eksik olabileceği. Okuma sürerken eksik sayılmaz. */
  warning = $derived(this.state !== 'ok' ? '' : [
    team.status.problem && `${team.status.problem} Görünen bilgi ${clockOf(team.team!.at)} okumasından.`,
    !team.status.reading && team.team!.gaps.notes && `${team.team!.gaps.notes} işin yorumları okunamadı, etiketlendiğin işler eksik olabilir.`,
  ].filter((x) => x).join(' '));
  /** Takvimde GitLab işleri eksikse nedeni. Bağlı değilken ve her şey okunmuşken boştur. */
  note = $derived(
    this.state === 'reading' ? 'GitLab işlerin okunuyor…' : this.state === 'failed' ? team.status.problem! : this.state === 'unknown' ? 'Bağlı hesabın kime ait olduğu anlaşılamadı, GitLab işlerin burada görünmüyor.' : this.warning);
  /** İki gün arasındaki teslimler: GitLab’daki işlerim ile Asistan’daki görevler. */
  between = (from: Day, to: Day) => deliveries(a.state, this.all, from, to);
  /** Yalnız GitLab işleri. Görevler ayın listesinde değil, gününün altındadır. */
  issuesBetween = (from: Day, to: Day) => this.between(from, to).filter((d) => d.mine);
  /** Günün altında duranlar. Bugünde geciken görevler de vardır. */
  on = (day: Day) => dayDeliveries(a.state, this.all, day, a.today);
}
export const mine = new Mine();
