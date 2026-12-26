// Yeni issue formunun hazırlığı: projenin etiketleri ile şablonları ve kullanıcının etiket düzeni.
// GitLab’dan yalnız kullanıcı taslağı ya da Ayarlar’daki düzeni açınca okunur ve `sistem` klasöründe saklanır: günde bir kez sorulur, yalnız değişen şablonun içi istenir.
// Kayıtlara yalnız kullanıcının seçimleri yazılır.
import fs from 'node:fs';
import path from 'node:path';
import { LIMITS } from '../core/assist-limits.ts';
import { Refusal } from '../core/commands.ts';
import { issueForm, lastTemplate, likeTemplate, missingLabels, needsText, pickTemplate, versionOf, type FormPlace, type Template, type TemplatePick } from '../core/issue-form.ts';
import { noPlan, pairsOf, patchPlan, plainLabels, readPlan, teamOf, templateKey, type LabelPlan, type PlanPatch } from '../core/label-plan.ts';
import { GROUPS, groupLabels, groupOf, type Group } from '../core/match.ts';
import type { FormLabels, FormView, LabelDesk } from '../core/protocol.ts';
import { GitLabError, type GitLab, type StoredTemplate } from './gitlab.ts';
import type { GitLabLink } from './gitlab-link.ts';
import type { IssuePool } from './issue-pool.ts';
import type { Records } from './records.ts';

interface Options {
  records: Records; gitlab: Pick<GitLabLink, 'client' | 'wait'>; pool: Pick<IssuePool, 'look'>; now: () => number; log?: (where: string, error: unknown) => void;
  /** Önbelleğin klasörü. Güncellemede boşalır, yedeklere girmez. */
  folder: string;
}
interface Held<T> { at: number; value: T }
/** Bağlı projeden okunanlar. */
interface Kept {
  site: string; labels: Held<string[]> | null; forms: Held<{ templates: StoredTemplate[]; version: string | null }> | null;
  /** S1 ile S2 → eski issue’lara bakınca çıkan şablon. */
  alike: Record<string, string>;
}
const PLANS = 'labelPlans', FILE = 'issue-formu.json', VERSION = 1, FAILED = 'GitLab’dan beklenmeyen bir yanıt geldi.';

export class IssueDesk {
  #o: Options;
  #kept: Kept | null = null;
  /** Süren okumalar. Aynı bilgiyi isteyen ikincisi katılır. */
  #reading: { labels: Promise<string | null> | null; forms: Promise<string | null> | null } = { labels: null, forms: null };
  /** Bu oturumda eski issue’lara bakılıp şablonu anlaşılamayanlar. */
  #unclear = new Set<string>();
  /** Bağlantı, hesap ya da proje değişince artar. */
  #epoch = 0;

  constructor(options: Options) {
    this.#o = options;
  }
  get #home() {
    const { records } = this.#o, { on, url, project } = records.settings.gitlab;
    return on && url && project && !records.demo ? { url, project } : null;
  }
  get #site() {
    const home = this.#home;
    return home && `${home.url}/${home.project}`;
  }
  /** Bağlantı kuruldu, kesildi ya da başka hesaba geçildi: öncekinin okuduklarından bir şey kalmaz. */
  reset() {
    this.#epoch++;
    this.#kept = null;
    this.#reading = { labels: null, forms: null };
    this.#unclear.clear();
    try {
      fs.rmSync(this.#file, { force: true, maxRetries: 5, retryDelay: 40 });
    } catch (error) {
      this.#o.log?.('issue formu önbelleği', error);
    }
  }

  // Saklananlar

  get #file() {
    return path.join(this.#o.folder, FILE);
  }
  get #held(): Kept {
    const site = this.#site ?? '';
    if (this.#kept?.site === site) return this.#kept;
    let saved: Partial<Kept> & { version?: number } = {};
    try {
      saved = (JSON.parse(fs.readFileSync(this.#file, 'utf8')) as typeof saved | null) ?? {};
    } catch { /* Hiç yazılmadı ya da okunamıyor: yeniden okunur. */ }
    const mine = saved.version === VERSION && saved.site === site, { labels, forms, alike } = saved;
    return (this.#kept = {
      site, labels: mine && Array.isArray(labels?.value) ? labels : null, forms: mine && Array.isArray(forms?.value?.templates) ? forms : null, alike: mine && typeof alike === 'object' ? { ...alike } : {},
    });
  }
  #keep(news: Partial<Kept>) {
    this.#kept = { ...this.#held, ...news };
    try {
      fs.mkdirSync(this.#o.folder, { recursive: true });
      fs.writeFileSync(`${this.#file}.yeni`, JSON.stringify({ version: VERSION, ...this.#kept }));
      fs.renameSync(`${this.#file}.yeni`, this.#file);
    } catch (error) {
      this.#o.log?.('issue formu önbelleği', error);
    }
  }

  // Kullanıcının düzeni

  get #plans() {
    const saved = this.#o.records.own.getMeta<Record<string, unknown>>(PLANS);
    return typeof saved === 'object' && saved && !Array.isArray(saved) ? saved : {};
  }
  get plan(): LabelPlan {
    const site = this.#site;
    return site ? readPlan(this.#plans[site]) : noPlan();
  }
  save(patch: PlanPatch) {
    const site = this.#site;
    if (!site) throw new Refusal('Önce GitLab’a bağlan.');
    this.#o.records.own.setMeta(PLANS, { ...this.#plans, [site]: patchPlan(this.plan, patch) });
  }

  /** Bilinen etiketler, issue’larda sık geçen önce. Etiket listesi okunduysa hiç kullanılmamış olanlar da sondadır. İstek göndermez. */
  get known(): { groups: Record<Group, string[]>; plain: string[] } {
    const { issues } = this.#o.pool.look(), groups = groupLabels(issues), rest = this.#held.labels?.value ?? [], more = (all: string[], of: Group | null) => [...new Set([...all, ...rest.filter((l) => groupOf(l) === of)])];
    return { groups: Object.fromEntries(GROUPS.map((g) => [g, more(groups[g], g)])) as Record<Group, string[]>, plain: more(plainLabels(issues), null) };
  }

  // Okuma

  /** Saklanan bilgi bir günü geçmediyse sorulmaz. Okunamadıysa nedeni döner, eski bilgi durur. */
  #read(what: 'labels' | 'forms', again: boolean): Promise<string | null> {
    const { now, gitlab, log } = this.#o, home = this.#home, epoch = this.#epoch, held = this.#held[what], age = held ? now() - held.at : Infinity;
    if (!home) return Promise.resolve('Önce GitLab’a bağlan.');
    if (!again && age >= 0 && age < LIMITS.formFor) return Promise.resolve(null);
    if (now() < gitlab.wait) return Promise.resolve('GitLab bir süre bekletiyor.');
    const run = async (): Promise<string | null> => {
      try {
        const git = await gitlab.client();
        if (!git) return 'GitLab bağlantısı kurulamadı.';
        const news = what === 'labels' ? await this.#labelsOf(git, home.project) : await this.#formsOf(git, home.project);
        if (epoch !== this.#epoch) return 'Bağlantı değişti.';
        this.#keep(news);
        return null;
      } catch (error) {
        if (!(error instanceof GitLabError)) log?.('issue formu', error);
        return error instanceof GitLabError ? error.message : FAILED;
      }
    };
    return (this.#reading[what] ??= run().finally(() => { if (epoch === this.#epoch) this.#reading[what] = null; }));
  }
  async #labelsOf(git: GitLab, project: string): Promise<Partial<Kept>> {
    const value = (await git.labels(project)).sort((a, b) => (b.open ?? 0) - (a.open ?? 0)).map((l) => l.name);
    return { labels: { at: this.#o.now(), value } };
  }
  async #formsOf(git: GitLab, project: string): Promise<Partial<Kept>> {
    const { forms, alike } = this.#held, before = forms?.value.templates ?? [], [templates, version] = await Promise.all([git.templates(project, LIMITS.templates, before), git.version()]);
    const same = templates.length === before.length && templates.every((t, i) => t.name === before[i]!.name && t.text === before[i]!.text);
    if (!same) this.#unclear.clear();
    return { forms: { at: this.#o.now(), value: { templates, version } }, alike: same ? alike : {} };
  }
  /** Şablonların kendisi seçtirmiyorsa: aynı türdeki eski issue’lar hangi şablonla yazılmış? Bir kez bakılır, açıklamaları saklanmaz. */
  async #byOthers(labels: FormLabels, close: Template[]): Promise<string | null> {
    const wanted = [labels.S1, labels.S2].filter((l) => l !== null), key = templateKey(labels), home = this.#home, epoch = this.#epoch, known = this.#held.alike[key];
    if (known && close.some((t) => t.name === known)) return known;
    if (!wanted.length || close.length < 2 || !home || this.#unclear.has(key) || this.#o.now() < this.#o.gitlab.wait) return null;
    try {
      const git = await this.#o.gitlab.client(), said = git ? await git.descriptions(home.project, wanted, LIMITS.alike) : [];
      if (epoch !== this.#epoch) return null;
      const found = likeTemplate(close, said);
      if (found) this.#keep({ alike: { ...this.#held.alike, [key]: found } });
      else this.#unclear.add(key);
      return found;
    } catch (error) {
      if (!(error instanceof GitLabError)) this.#o.log?.('issue şablonu', error);
      return null;
    }
  }

  // Form

  /** Seçilen etiketlere göre şablon ve onda olmayan etiketler. `chosen` kullanıcının elle seçtiğidir: null şablonsuz, undefined kendiliğinden. */
  async form(labels: FormLabels, chosen: string | null | undefined): Promise<FormView> {
    const problem = await this.#read('forms', false), templates = this.#held.forms?.value.templates ?? [];
    const pick = await this.#pick(labels, templates, chosen), text = templates.find((t) => t.name === pick.name)?.text;
    return { template: pick.name, by: pick.by, names: templates.map((t) => t.name), adds: missingLabels([labels.S1, labels.S2, labels.S3, labels.team], text), problem };
  }
  async #pick(labels: FormLabels, templates: Template[], chosen: string | null | undefined): Promise<TemplatePick> {
    if (chosen === null || (chosen && templates.some((t) => t.name === chosen))) return { name: chosen, by: 'own', close: [] };
    const first = pickTemplate(templates, labels, this.known.groups, this.plan);
    if (first.name) return first;
    const like = await this.#byOthers(labels, templates.filter((t) => first.close.includes(t.name)));
    return like ? { name: like, by: 'like', close: [] } : lastTemplate(first.close);
  }
  /** Tarayıcıda açılacak adres. Kullanıcı şablonu elle seçtiyse o S1 ile S2 için hatırlanır. */
  async place(title: string, labels: FormLabels, chosen: string | null | undefined): Promise<FormPlace> {
    const home = this.#home!, { template: name } = await this.form(labels, chosen), { templates = [], version: said = null } = this.#held.forms?.value ?? {}, version = versionOf(said);
    let template: Template | null = templates.find((t) => t.name === name) ?? null;
    if (chosen && template && (labels.S1 || labels.S2)) this.save({ templates: { [templateKey(labels)]: chosen } });
    if (template && needsText(version)) template = await this.#latest(home.project, template);
    return issueForm(home, { title, template, labels: [labels.S1, labels.S2, labels.S3, labels.team], version });
  }
  /** Metin adrese konacaksa saklananın yerine şimdiki istenir: yalnız o şablon, tek istek. Okunamazsa saklanan kullanılır. */
  async #latest(project: string, template: Template): Promise<Template> {
    const { now, gitlab } = this.#o, { forms } = this.#held;
    if (!forms || now() - forms.at < LIMITS.stale || now() < gitlab.wait) return template;
    const text = await gitlab.client().then((git) => git?.template(project, template.name) ?? null).catch(() => null);
    return text ? { ...template, text } : template;
  }

  // Ayarlar

  async view(again: boolean): Promise<LabelDesk> {
    const problems = await Promise.all([this.#read('labels', again), this.#read('forms', again)]), { issues } = this.#o.pool.look(), { plan } = this, { groups, plain } = this.known;
    const auto = noPlan();
    return {
      groups, plain, plan, pairs: pairsOf(issues, plan), found: pairsOf(issues, auto), team: teamOf(issues, auto),
      templates: this.#held.forms?.value.templates.map((t) => t.name) ?? [], problem: problems.find((p) => p) ?? null,
    };
  }
}
