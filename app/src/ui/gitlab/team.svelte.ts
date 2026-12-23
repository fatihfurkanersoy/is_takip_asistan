// GitLab sekmesinin durumu. Ekip bilgisi yalnız burada durur: kayıtlara, aramaya ve Planım’ın önerilerine geçmez.
import { noTeam, type Push, type TeamStatus } from '../../core/protocol.ts';
import { dayOf, fmtSpread, homeOf, reachOf, within, type Track } from '../../core/team-plan.ts';
import { isMine, keepKnown, labelsOf, START_CHOICE, teamView, toggleMine, togglePerson, type Team, type TeamChoice, type TeamIssue, type Who } from '../../core/team.ts';
import { a, attempt, TEAM_START, type TeamPlace } from '../lib/app.svelte.ts';
import { api } from '../lib/bridge.ts';

/** Ayrıntısı açık iş, onu açan düğme ve farenin yeri. Klavyeyle açıldıysa yer boştur. */
export interface Shown { iid: number; from: HTMLElement; x: number | null }

class TeamScreen {
  status = $state.raw<TeamStatus>(noTeam);
  team = $state.raw<Team | null>(null);
  /** Kişinin numarası → fotoğrafı. */
  faces = $state.raw<Record<number, string>>({});
  /** İlk yanıt geldi. Ondan önce “bağlı değil” denmez. */
  ready = $state(false);
  choice = $state.raw<TeamChoice>(START_CHOICE);
  /** Çizelgede günlerin alanı, piksel. */
  width = $state(0);
  shown = $state.raw<Shown | null>(null);
  #key = '';

  /** Ekipten ayrılan seçili kişiler sayılmaz. */
  people = $derived(this.team ? keepKnown(this.choice.people, this.team) : this.choice.people);
  mine = $derived(isMine(this.people, this.team?.me ?? null));
  labels = $derived(this.team ? labelsOf(this.team) : []);
  // Yazı, etiket ve gecikenler ayrı ayrı izlenir: çizelge kayarken işler baştan süzülmez.
  text = $derived(a.gitlab.text);
  label = $derived(this.labels.find((x) => x === a.gitlab.label) ?? null);
  late = $derived(a.gitlab.late);
  view = $derived(this.team && teamView(this.team, { people: this.people, text: this.text, label: this.label, late: this.late, undated: this.choice.undated }, a.today));
  /** Kişi dışındaki açık süzgeçler. */
  filters = $derived(Number(!!this.text.trim()) + Number(!!this.label) + Number(this.late));

  days = $derived(this.choice.days);
  /** Uçlar bütün işlere göredir, süzgeç değişince çizelge yerinden oynamaz. */
  reach = $derived(reachOf(this.team?.issues ?? [], a.today, this.days));
  at = $derived(within(a.gitlab.at ?? homeOf(a.today, this.days), this.days, this.reach));
  track = $derived<Track>({ at: this.at, days: this.days, width: this.width });
  spread = $derived(fmtSpread(dayOf(Math.round(this.at)), dayOf(Math.round(this.at) + this.days - 1)));

  constructor() {
    window.asistan.on((event) => {
      if (event.type === 'team') this.#take(event.box);
      // Kayıtlar yerinden değişti (yedekten dönüş, örnek veriler): seçimler de baştan sorulur.
      else if (event.type === 'reload') {
        this.#key = '';
        this.ready = false;
        this.status = noTeam;
        this.team = this.shown = null;
        this.faces = {};
        this.choice = START_CHOICE;
      }
    });
  }
  #take(box: Extract<Push, { type: 'team' }>['box']) {
    this.status = box.status;
    if (box.faces) this.faces = box.faces;
    const { team, choice } = box;
    // Yolda geciken eski yanıt, yeni okunanın yerine geçmez.
    if (team === undefined || (team && team.key === this.team?.key && team.at < this.team.at)) return;
    this.team = team;
    if (!team?.issues.some((i) => i.iid === this.shown?.iid)) this.shown = null;
    if (!team) return;
    if (team.key !== this.#key) {
      this.#key = team.key;
      if (choice) this.choice = choice;
    }
    if (a.gitlab.key !== team.key) a.gitlab = { ...TEAM_START, key: team.key };
  }

  /** Sekme açılınca. */
  enter = () => attempt(async () => {
    this.#take(await api.openTeam());
    this.ready = true;
  });
  /** Sekme açıkken her dakika sorulur, ne zaman okunacağına ana süreç karar verir. Gizli pencere için sorulmaz. */
  check() {
    if (this.ready && !document.hidden && !a.demo) void api.readTeam(false).catch(() => {});
  }
  refresh = () => attempt(() => api.readTeam(true));

  // Süzgeçler

  set(change: Partial<TeamPlace>) {
    a.gitlab = { ...a.gitlab, ...change };
  }
  /** Görünüm, kişiler, ölçek ve tarihsizler bu ekip için saklanır, sonraki açılışta da böyle gelir. */
  choose(change: Partial<TeamChoice>) {
    this.choice = { ...this.choice, ...change };
    if (this.team) void api.keepTeam(this.team.key, this.choice).catch(() => {});
  }
  toggleMine() {
    this.choose(toggleMine({ people: this.people, before: this.choice.before }, this.team?.me ?? null));
  }
  toggle(who: Who) {
    if (this.team) this.choose(togglePerson(this.people, who, this.team));
  }
  /** Kişi seçimine dokunmadan aramayı, etiketi ve gecikenleri kaldırır. */
  clear() {
    this.set({ text: '', label: null, late: false });
  }
  fold(who: Who) {
    const { shut } = a.gitlab;
    this.set({ shut: shut.includes(who) ? shut.filter((w) => w !== who) : [...shut, who] });
  }

  // Çizelgenin yeri

  move(at: number) {
    const to = within(at, this.days, this.reach);
    this.shown = null;
    // Başlangıç yerine dönünce çizelge yine günle birlikte ilerler.
    this.set({ at: Math.abs(to - homeOf(a.today, this.days)) < 0.01 ? null : to });
  }
  /** Önceki ya da sonraki pazartesi. Çizelge görünmüyorsa false döner. */
  shift(step: number) {
    if (!this.view || this.choice.view !== 'plan') return false;
    this.move(step > 0 ? (Math.floor(this.at / 7 + 1e-6) + 1) * 7 : (Math.ceil(this.at / 7 - 1e-6) - 1) * 7);
  }
  home() {
    if (!this.view || this.choice.view !== 'plan') return false;
    this.shown = null;
    this.set({ at: null });
  }

  /** İşin ayrıntısını açar, aynı işe yeniden basılınca kapatır. */
  show(issue: TeamIssue, event: MouseEvent) {
    const from = event.currentTarget as HTMLElement, again = this.shown?.from === from;
    this.shown = again ? null : { iid: issue.iid, from, x: event.detail ? event.clientX : null };
  }
}
export const team = new TeamScreen();
