// GitLab’ı yalnız okur. Ağa çıkan tek yer `#get`, tek yöntem GET’tir; yazan bir yol bilerek yoktur.
import { Refusal } from '../core/commands.ts';
import { addDays, type Day } from '../core/dates.ts';
import type { RawIssue, RawMerge, RawPush, Reading } from '../core/gitlab.ts';
import { wikiPages, type RawPage, type WikiPage, type WikiPlace } from '../core/wiki.ts';
import { BAD_CERTIFICATE, failure, isToken, type Fetch } from './outside.ts';

export interface Access { url: string; token: string }
type Query = Record<string, string | number | number[]>;

/** Kullanıcıya gösterilecek tek cümle. `wait` sunucunun istediği bekleme, milisaniye. */
export class GitLabError extends Refusal {
  readonly status: number;
  readonly wait: number;
  constructor(message: string, status = 0, wait = 0) {
    super(message);
    this.status = status;
    this.wait = wait;
  }
}
const BAD_TOKEN = 'Erişim anahtarı geçersiz ya da süresi dolmuş.';
const REDIRECTS = 'Bu adres başka yere yönlendiriyor. Tarayıcıda açılan son adresi yapıştır.';
const TIMEOUT = 20_000, PAGE = 100, CHUNK = 50;
const isForbidden = (error: unknown) => error instanceof GitLabError && [400, 403, 404].includes(error.status);

export class GitLab {
  #access: Access;
  #fetch: Fetch;
  /** Depo numarası → yolu. */
  #paths = new Map<number, string>();

  constructor(access: Access, fetch: Fetch = globalThis.fetch) {
    if (!isToken(access.token)) throw new GitLabError(BAD_TOKEN, 401);
    this.#access = access;
    this.#fetch = fetch;
  }

  async #get(path: string, query: Query = {}): Promise<{ data: unknown; next: number }> {
    const url = new URL(`${this.#access.url}/api/v4/${path}`);
    for (const [name, value] of Object.entries(query)) for (const v of [value].flat()) url.searchParams.append(name, String(v));
    let reply: Response;
    try {
      reply = await this.#fetch(url.href, {
        method: 'GET', headers: { 'PRIVATE-TOKEN': this.#access.token, accept: 'application/json' },
        // Yönlendirme izlenmez, anahtar yalnız kullanıcının yazdığı sunucuya gider.
        redirect: 'manual', credentials: 'omit', cache: 'no-store', signal: AbortSignal.timeout(TIMEOUT),
      });
    } catch (error) {
      const cause = failure(error);
      throw new GitLabError(cause === 'redirect' ? REDIRECTS : cause === 'certificate' ? BAD_CERTIFICATE : 'GitLab’a ulaşılamadı.');
    }
    if (!reply.ok) throw refusal(reply);
    let data: unknown;
    try {
      data = JSON.parse(await reply.text());
    } catch {
      throw new GitLabError('Bu adreste GitLab bulunamadı.');
    }
    const link = /[?&]page=(\d+)[^>]*>;\s*rel="next"/.exec(reply.headers.get('link') ?? '')?.[1];
    return { data, next: Number(reply.headers.get('x-next-page') || link || 0) };
  }
  async #list<T>(path: string, query: Query, parse: (row: Row) => T, pages: number): Promise<T[]> {
    const out: T[] = [];
    for (let page = 1; page && pages > 0; pages--) {
      const { data, next } = await this.#get(path, { ...query, per_page: PAGE, page });
      if (!Array.isArray(data)) throw new GitLabError('Bu adreste GitLab bulunamadı.');
      out.push(...data.filter(isRow).map(parse));
      page = next;
    }
    return out;
  }

  /** Projeyi bulur; adresi, anahtarı ve erişimi tek istekle sınar. */
  async project(path: string): Promise<string> {
    const { data } = await this.#get(`projects/${encodeURIComponent(path)}`);
    const found = isRow(data) ? text(data.path_with_namespace) : '';
    if (!found) throw new GitLabError('Bu adreste GitLab bulunamadı.');
    return found;
  }

  /** Wiki sayfalarının adları. İçerikleri istenmez. */
  async wiki(place: WikiPlace): Promise<WikiPage[]> {
    try {
      return wikiPages(await this.#list(`${place.scope}/${encodeURIComponent(place.path)}/wikis`, {}, toPage, 5), place, this.#access.url);
    } catch (error) {
      if (isForbidden(error)) throw new GitLabError('Bu wiki okunamadı. Adresi ya da anahtarın iznini kontrol et.');
      throw error;
    }
  }

  /** `limited`, anahtarın gönderimleri okumaya yetmediğini söyler. */
  async read(project: string, linked: Map<string, number[]>, since: Day): Promise<{ reading: Reading; limited: boolean }> {
    // En son değişen önce istenir: iş çoksa okunmayan sayfalarda yalnız eskiler kalır.
    const query = { scope: 'assigned_to_me', state: 'opened', order_by: 'updated_at', sort: 'desc' };
    const issues = await this.#list(`projects/${encodeURIComponent(project)}/issues`, query, toIssue, 5);
    const seen = new Set(issues.map((i) => i.iid));
    const others: RawIssue[] = [];
    for (const [path, all] of linked) {
      const missing = path === project ? all.filter((iid) => !seen.has(iid)) : all;
      for (let i = 0; i < missing.length; i += CHUNK) {
        try {
          others.push(...(await this.#list(`projects/${encodeURIComponent(path)}/issues`, { 'iids[]': missing.slice(i, i + CHUNK) }, toIssue, 1)));
        } catch (error) {
          // Erişimi kalkan tek proje, okumanın kalanını durdurmaz.
          if (!isForbidden(error)) throw error;
        }
      }
    }
    const merges = await this.#list('merge_requests', { state: 'merged', scope: 'created_by_me', updated_after: `${since}T00:00:00Z` }, toMerge, 2);
    const { pushes, limited } = await this.#pushes(since);
    return { reading: { issues: issues.filter(isReal), linked: others.filter(isReal), merges, pushes }, limited };
  }

  async #pushes(since: Day): Promise<{ pushes: RawPush[]; limited: boolean }> {
    try {
      // Bu uçta gün sınırı, verilen günü saymaz.
      const events = await this.#list('events', { action: 'pushed', after: addDays(since, -1) }, toPush, 2);
      const pushes: RawPush[] = [];
      for (const { id, ...push } of events) {
        const path = push.push_data.commit_count && push.created_at ? await this.#pathOf(id) : '';
        if (path) pushes.push({ ...push, path });
      }
      return { pushes, limited: false };
    } catch (error) {
      if (isForbidden(error)) return { pushes: [], limited: true };
      throw error;
    }
  }
  async #pathOf(id: number): Promise<string> {
    let path = this.#paths.get(id);
    if (path === undefined) {
      path = await this.project(String(id)).catch((error) => { if (isForbidden(error)) return ''; throw error; });
      this.#paths.set(id, path);
    }
    return path;
  }
}

function refusal({ status, headers, type }: Response) {
  if (status === 401) return new GitLabError(BAD_TOKEN, status);
  if (status === 403) return new GitLabError('Bu anahtarın okuma izni yok. İzinlerde read_api seçili olmalı.', status);
  if (status === 404) return new GitLabError('Proje bulunamadı ya da bu anahtar onu göremiyor.', status);
  if (status === 429) return new GitLabError('GitLab bir süre bekletiyor.', status, (Number(headers.get('retry-after')) || 60) * 1000);
  if (type === 'opaqueredirect' || (status >= 300 && status < 400)) return new GitLabError(REDIRECTS);
  return new GitLabError(`GitLab yanıt vermiyor (${status}).`, status);
}

// Yanıtlar güvenilmeyen veridir: yalnız beklenen alanlar, beklenen türde alınır.
type Row = Record<string, unknown>;
const isRow = (x: unknown): x is Row => typeof x === 'object' && x !== null && !Array.isArray(x);
const text = (x: unknown) => (typeof x === 'string' ? x : '');
const textOrNull = (x: unknown) => (typeof x === 'string' ? x : null);
const number = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? x : 0);
const row = (x: unknown): Row => (isRow(x) ? x : {});
const webUrl = (x: unknown) => (/^https?:\/\//i.test(text(x)) ? text(x) : '');
const isReal = (i: RawIssue) => Number.isInteger(i.iid) && i.iid > 0;

const toIssue = (x: Row): RawIssue => ({
  project_id: number(x.project_id), iid: number(x.iid), title: text(x.title), description: textOrNull(x.description),
  state: x.state === 'closed' ? 'closed' : 'opened', labels: Array.isArray(x.labels) ? x.labels.map((l) => text(isRow(l) ? l.name : l)).filter(Boolean) : [],
  milestone: isRow(x.milestone) ? { title: text(x.milestone.title), due_date: textOrNull(x.milestone.due_date) } : null,
  due_date: textOrNull(x.due_date), created_at: textOrNull(x.created_at), updated_at: textOrNull(x.updated_at), closed_at: textOrNull(x.closed_at),
  web_url: webUrl(x.web_url), references: { full: text(row(x.references).full) },
  time_stats: { time_estimate: number(row(x.time_stats).time_estimate), total_time_spent: number(row(x.time_stats).total_time_spent) },
});
const toPage = (x: Row): RawPage => ({ slug: text(x.slug), title: text(x.title) });
const toMerge = (x: Row): RawMerge => ({
  id: number(x.id), title: text(x.title), description: textOrNull(x.description), merged_at: textOrNull(x.merged_at),
  source_branch: text(x.source_branch), web_url: webUrl(x.web_url), references: { full: text(row(x.references).full) },
});
const toPush = (x: Row): Omit<RawPush, 'path'> & { id: number } => {
  const p = row(x.push_data);
  return {
    id: number(x.project_id), created_at: text(x.created_at),
    push_data: { commit_count: number(p.commit_count), ref: textOrNull(p.ref), ref_type: text(p.ref_type), commit_title: textOrNull(p.commit_title) },
  };
};
