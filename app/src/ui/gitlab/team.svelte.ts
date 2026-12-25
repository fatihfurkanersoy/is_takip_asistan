// GitLab sekmesinin durumu ve ekip bilgisi. Planım’daki “GitLab işlerim” ile Takvim de aynı bilgiye bakar (lib/mine.svelte.ts).
// Bilgi yalnız burada durur: kayıtlara, aramaya ve Planım’ın önerilerine geçmez.
import { noTeam, type Push, type TeamStatus } from '../../core/protocol.ts';
import { dayOf, DAYS_MAX, DAYS_MIN, fmtSpread, homeOf, pinned, reachOf, SCALES, within, type Track } from '../../core/team-plan.ts';
import { inOrder, isMine, keepKnown, labelsOf, START_CHOICE, teamView, toggleMine, togglePerson, visiblePeople, type Team, type TeamChoice, type TeamIssue, type Who } from '../../core/team.ts';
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
  #saving = 0;
  /** Süren yakınlaştırma: günlerin yuvarlanmamış sayısı ve sol kenarı. Yuvarlanmışı ekrandakiyle aynı kaldıkça geçerlidir. */
  #pinch = { days: 0, at: 0, real: 0, from: 0 };

  /** Ekipten ayrılan seçili kişiler sayılmaz. */
  people = $derived(this.team ? keepKnown(this.choice.people, this.team) : this.choice.people);
  mine = $derived(isMine(this.people, this.team?.me ?? null));
  labels = $derived(this.team ? labelsOf(this.team) : []);
  // Yazı, etiket, gecikenler ve seçimler ayrı ayrı izlenir: çizelge kayarken ve ölçek değişirken işler baştan süzülmez.
  text = $derived(a.gitlab.text);
  label = $derived(this.labels.find((x) => x === a.gitlab.label) ?? null);
  late = $derived(a.gitlab.late);
  undated = $derived(this.choice.undated);
  order = $derived(this.choice.order);
  mentions = $derived(this.choice.mentions);
  view = $derived(this.team && teamView(this.team, { people: this.people, text: this.text, label: this.label, late: this.late, undated: this.undated, order: this.order, mentions: this.mentions }, a.today));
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
        void this.enter();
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

  /** Pencere kurulunca ve GitLab sekmesi açılınca (`tab`). */
  enter = (tab = false) => attempt(async () => {
    this.#take(await api.openTeam(tab));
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
  /** Görünüm, kişiler ve sıraları, ölçek, tarihsizler ve etiketlenenler bu ekip için saklanır, sonraki açılışta da böyle gelir. `wait` ile sonuncusu beklenir. */
  choose(change: Partial<TeamChoice>, wait = 0) {
    this.choice = { ...this.choice, ...change };
    clearTimeout(this.#saving);
    const save = () => { if (this.team) void api.keepTeam(this.team.key, this.choice).catch(() => {}); };
    if (wait) this.#saving = window.setTimeout(save, wait);
    else save();
  }
  toggleMine() {
    this.choose(toggleMine({ people: this.people, before: this.choice.before }, this.team?.me ?? null));
  }
  toggle(who: Who) {
    if (this.team) this.choose(togglePerson(this.people, who, this.team, this.mentions));
  }
  /** Kişiler menüsündeki adlar, çizelgedeki sırayla. */
  listed(picked: Who[] | null) {
    return this.team && this.view ? inOrder(visiblePeople(this.team, picked, this.mentions), this.view.counts, this.order, this.team.me) : [];
  }
  /** Aramayı, etiketi ve gecikenleri kaldırır. Kişi seçimine ve hatırlanan tercihlere dokunmaz. */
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
  /** Bugünün çevresindeki çizelge yeni ölçekte de oradadır. Başka yerdeyse ortadaki gün ortada kalır. */
  scale(days: number) {
    const { at, days: old } = this;
    this.shown = null;
    this.choose({ days });
    if (a.gitlab.at !== null) this.move(Math.round(pinned(at, old, days, 0.5)));
  }
  /** Bir sonraki hazır ölçek. Eksi yakınlaştırır. Uçta null döner. */
  next(step: number) {
    const all = [...SCALES.map(([days]) => days as number), DAYS_MAX];
    return (step < 0 ? all.findLast((days) => days < this.days) : all.find((days) => days > this.days)) ?? null;
  }
  /** Tekerlekle yakınlaştırma. `part` imlecin yeridir, altındaki gün oynamaz. Günler tamdır, artan kesir sonraki adıma eklenir. Uca dayanan çizelge göründüğü yerden sürer. */
  zoom(by: number, part: number) {
    const p = this.#pinch, on = p.days === this.days && p.at === this.at, real = on ? p.real : this.days;
    const next = Math.max(DAYS_MIN, Math.min(real * by, DAYS_MAX)), from = pinned(on ? p.from : this.at, real, next, part), days = Math.round(next);
    if (days !== this.days) {
      this.choose({ days }, 400);
      this.move(Math.round(pinned(from, next, days, part)));
    }
    this.#pinch = { days: this.days, at: this.at, real: next, from: Math.abs(this.at - from) > 1.01 ? this.at : from };
  }

  /** İşin ayrıntısını açar, aynı işe yeniden basılınca kapatır. */
  show(issue: TeamIssue, event: MouseEvent) {
    const from = event.currentTarget as HTMLElement, again = this.shown?.from === from;
    this.shown = again ? null : { iid: issue.iid, from, x: event.detail ? event.clientX : null };
  }
}
export const team = new TeamScreen();
