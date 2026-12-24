// Etiketlerden proje ekleme tablosu. Başka ekrana geçilince de durur; bağlantı değişince ya da program kapanınca baştan kurulur.
import { newId } from '../../core/ids.ts';
import { labelRows, ownerOf, projectNamed, withNames, type LabelRow, type ProjectLabel } from '../../core/label-projects.ts';
import type { Id } from '../../core/model.ts';
import { a } from './app.svelte.ts';
import { api } from './bridge.ts';

class LabelTable {
  rows = $state<LabelRow[]>([]);
  /** Okunan S3 etiketleri. Daha okunmadıysa null. */
  labels = $state.raw<ProjectLabel[] | null>(null);
  reading = $state(false);
  asking = $state(false);
  problem = $state('');
  /** Modelin son çalışmasının özeti. */
  said = $state('');
  #key = '';

  /** Etiketler hangi bağlantıdan okunur? Bağlantı yoksa boştur, satırlar elle eklenir. */
  get #place() {
    const { on, url, project } = a.settings.gitlab;
    return on && a.status.gitlab.ready && !a.demo ? `${url} ${project}` : '';
  }
  /** Zaten bir projeye eşlenmiş etiketler. */
  mapped = $derived((this.labels ?? []).flatMap(({ name }) => { const p = ownerOf(Object.values(a.state.projects), name); return p ? [{ label: name, project: p.name }] : []; }));
  /** Eklenecek satırlar. Adı boş kalan sayılmaz. */
  chosen = $derived(this.rows.filter((r) => r.on && (r.projectId || r.name.trim())));

  /** Ekran açılınca. Aynı bağlantının tablosu duruyorsa yeniden okunmaz. */
  open() {
    const key = this.#place;
    if (key !== this.#key) Object.assign(this, { rows: [], labels: null, problem: '', said: '', reading: false, asking: false });
    this.#key = key;
    if (key && !this.labels && !this.reading) void this.read();
    else if (!key && !this.rows.length) this.add();
  }
  async read() {
    const key = this.#key;
    this.reading = true;
    this.problem = this.said = '';
    try {
      const labels = await api.projectLabels();
      if (key !== this.#key) return;
      this.labels = labels;
      const kept = this.rows.filter((r) => r.own);
      this.rows = [...kept, ...labelRows(Object.values(a.state.projects), labels).filter((r) => !kept.some((k) => k.label === r.label))];
      if (!this.rows.length && !this.mapped.length) this.add();
    } catch (error) {
      if (key === this.#key) this.problem = (error as Error).message;
    }
    if (key === this.#key) this.reading = false;
  }
  /** Adları ve hangilerinin proje olduğunu model hazırlar. Kullanıcının değiştirdiği satırlar sorulmaz, beklerken değiştirilenlere de dokunulmaz. */
  async fill() {
    const key = this.#key, asked = this.rows.flatMap((r) => (r.label && !r.own ? [r.label] : []));
    if (this.asking || !asked.length) return;
    this.asking = true;
    this.problem = this.said = '';
    try {
      const names = await api.nameLabels(asked);
      if (key !== this.#key) return;
      this.rows = withNames(this.rows, names, Object.values(a.state.projects));
      const projects = names.filter((x) => x.name).length, left = asked.length - names.length;
      this.said = `${projects} proje, ${names.length - projects} iş türü ayrıldı${left > 0 ? `, ${left} satır olduğu gibi kaldı` : ''}.`;
    } catch (error) {
      if (key === this.#key) this.problem = (error as Error).message;
    }
    if (key === this.#key) this.asking = false;
  }
  add() {
    this.rows.push({ key: newId(), label: null, open: null, name: '', projectId: null, on: true, kind: false, own: true });
  }
  drop(key: string) {
    this.rows = this.rows.filter((r) => r.key !== key);
  }
  rename(r: LabelRow, name: string) {
    Object.assign(r, { name, own: true, on: r.on || !!name.trim() });
  }
  /** Var olan projeye bağlar. Null yeni proje demektir. */
  tie(r: LabelRow, projectId: Id | null) {
    Object.assign(r, { projectId, own: true, on: true });
  }
  /** Yazılan ad zaten bir projenin adıysa o proje: ikincisi açılmaz, etiket ona bağlanır. */
  twin(r: LabelRow) {
    return r.projectId ? undefined : projectNamed(Object.values(a.state.projects), r.name.trim());
  }
  async save(): Promise<boolean> {
    const rows = this.chosen.map((r) => ({ key: r.key, name: r.projectId ? (a.project(r.projectId)?.name ?? r.name) : r.name, label: r.label, projectId: a.project(r.projectId) ? r.projectId : null }));
    if (!(await a.run({ type: 'project.import', rows: rows.map(({ name, label, projectId }) => ({ name, label, projectId })) }))) return false;
    this.rows = this.rows.filter((r) => !rows.some((x) => x.key === r.key));
    this.said = '';
    // Bekleyen öneriler etiketlerine göre projelerini hemen bulsun.
    if (rows.some((r) => r.label)) void api.readGitLab().catch(() => {});
    return true;
  }
}
export const labelTable = new LabelTable();
