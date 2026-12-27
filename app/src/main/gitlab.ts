// GitLab’ı okur. Ağa çıkan tek yer `#send`dir. Yazan tek yol `#change`dir ve yalnız kullanıcının kendi süre kaydını ekler ya da siler (K68, K70).
// Onu çağıran tek yer time-send.ts’tir: ekip okuması, öneriler, etiketler ve şablonlar GET dışında istek göndermez.
// Kişisel okuma (`read`) ile ekip okuması (`team`, `comments`, `picture`) ayrıdır, dönüş tipleri de birbirinin yerine geçmez.
import { Refusal } from '../core/commands.ts';
import { addDays, type Day } from '../core/dates.ts';
import type { RawIssue, RawMerge, RawPush, Reading } from '../core/gitlab.ts';
import type { ProjectLabel } from '../core/label-projects.ts';
import type { RawPerson, RawTeamIssue, TeamReading } from '../core/team.ts';
import type { RawTime, TimesAnswer } from '../core/timelogs.ts';
import { clean } from '../core/text.ts';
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
/** İstek gitti ama sonucu bilinmiyor: süre yazılmış da olabilir, yazılmamış da. GitLab yeniden okunmadan tekrarlanmaz. */
export class UnsureError extends GitLabError {}
/** Süre yazılamıyor: anahtarın `api` izni yok, projede yetki yok ya da sunucunun sürümü eski. */
export class DeniedError extends GitLabError {
  readonly why: 'old' | 'right';
  constructor(why: 'old' | 'right') {
    super(why === 'old' ? 'Süre göndermek için GitLab 15.3 ya da yenisi gerekiyor.' : 'GitLab bu anahtarla süre yazılmasına izin vermedi.', 403);
    this.why = why;
  }
}
const BAD_TOKEN = 'Erişim anahtarı geçersiz ya da süresi dolmuş.';
const REDIRECTS = 'Bu adres başka yere yönlendiriyor. Tarayıcıda açılan son adresi yapıştır.';
const NO_TIMES = 'GitLab süre kayıtlarını vermedi. Bu anahtar onları göremiyor olabilir.';
const NO_REPLY = 'GitLab’a ulaşılamadı.', NOT_GITLAB = 'Bu adreste GitLab bulunamadı.', CUT = 'GitLab listenin tamamını göndermedi.';
const TIMEOUT = 20_000, PAGE = 100, CHUNK = 50;
/** Bana atanmış işlerden en çok bu kadar sayfa okunur. Listede görünmeyen önerilerden bir okumada en çok bu kadarı numarasıyla sorulur. */
const MINE_PAGES = 5, RECHECK = 4 * CHUNK;
/** GitLab’ın kendi sayfalama sınırı elli bin kayıttır. Ötesi, sonu gelmeyen bir listedir. */
const LAST_PAGE = 500;
/** GitLab yüklenen fotoğrafı 200 KB ile sınırlar. Ekranda en çok 60 piksel görünür, büyük ekranda net kalsın diye 192 istenir. */
const PICTURE = 200 * 1024, PICTURE_WIDTH = 192;
/** Bir aralığın süreleri birkaç sayfadır. */
const TIME_PAGES = 1000;
/** Bir okumanın elde olan sayfaları. Uzun okuma yarıda kesilirse sonraki deneme `after` sayfasından sürer. */
export interface TimePages { times: Map<number, RawTime>; seen: Set<string>; unread: number; total: number | null; after: string | null; done: boolean }
export const noPages = (): TimePages => ({ times: new Map(), seen: new Set(), unread: 0, total: null, after: null, done: false });
/**
 * Kişinin projeye yazdığı süreler. Yalnız GitLab 15.0’da da bulunan alanlar istenir: sürüm bir alanı tanımıyorsa sorgunun tamamı geri çevrilir.
 * Sunucunun saydığı toplam, onu tanıyan sürümde aynı istekle gelir.
 */
const TIME_FIELDS = 'id spentAt timeSpent summary user { username } issue { iid title webUrl labels { nodes { title } } } mergeRequest { iid }';
const timesAsk = (counted: boolean) => `query($user: String!, $project: ProjectID!, $from: Time!, $to: Time!, $after: String) {
  timelogs(username: $user, projectId: $project, startDate: $from, endDate: $to, first: 100, after: $after) { ${counted ? 'count ' : ''}pageInfo { hasNextPage endCursor } nodes { ${TIME_FIELDS} } } }`;
/** Yazılacak süre kaydı. `spentAt` türü sürüme göre değiştiği için değerler sorgunun içine yazılır. */
export interface NewTime { issue: number; spent: string; at: string; summary: string }
/** Saklanan şablon. `file` dosyasının depodaki kimliğidir, içi değişince o da değişir. */
export interface StoredTemplate { name: string; text: string; file: string | null }
/** İki istek arasındaki bekleyiş. */
type Rest = () => Promise<void>;
const isForbidden = (error: unknown) => error instanceof GitLabError && [400, 403, 404].includes(error.status);

export interface PersonalReading {
  reading: Reading;
  /** Oturumdaki kullanıcı. Sunucu söylemediyse null. */
  me: RawPerson | null;
  /** Bana atanmış açık işlerin tamamı görüldü. Değilse gelmeyen işin kapandığı ya da devredildiği söylenemez. */
  whole: boolean;
  /** Bana atandığı doğrulanamayan iş geldi: yanıtta atananlar ya da ben yokum. */
  unclear: boolean;
  /** Anahtar gönderimleri okumaya yetmiyor. */
  limited: boolean;
}

export class GitLab {
  #access: Access;
  #fetch: Fetch;
  /** Depo numarası → yolu. */
  #paths = new Map<number, string>();
  /** Projenin yolu → numarası ve işin adresi → sunucudaki kimliği. Değişmezler, her okumada yeniden sorulmazlar. */
  #ids = new Map<string, number>();
  #issues = new Map<string, { id: number; url: string }>();
  /** Sunucu süre kayıtlarının toplamını söylüyor mu? */
  #counts = true;
  #me: RawPerson | null = null;
  /** Bir okumaya sığmayan önerilerde sıra kimde? */
  #turn = 0;
  /** Şimdiye kadar gönderilen istek. Yenileme sıklığı buna göre seçilir. */
  asked = 0;

  constructor(access: Access, fetch: Fetch = globalThis.fetch) {
    if (!isToken(access.token)) throw new GitLabError(BAD_TOKEN, 401);
    this.#access = access;
    this.#fetch = fetch;
  }

  async #send(url: URL, headers: Record<string, string>, body?: string): Promise<Response> {
    let reply: Response;
    this.asked++;
    try {
      reply = await this.#fetch(url.href, {
        ...(body === undefined ? { method: 'GET', headers } : { method: 'POST', headers: { ...headers, 'content-type': 'application/json' }, body }),
        // Yönlendirme izlenmez, anahtar yalnız kullanıcının yazdığı sunucuya gider.
        redirect: 'manual', credentials: 'omit', cache: 'no-store', signal: AbortSignal.timeout(TIMEOUT),
      });
    } catch (error) {
      const cause = failure(error);
      if (cause === 'redirect') throw new GitLabError(REDIRECTS, 302);
      if (cause !== 'certificate' && body !== undefined) throw new UnsureError(NO_REPLY);
      throw new GitLabError(cause === 'certificate' ? BAD_CERTIFICATE : NO_REPLY);
    }
    if (body !== undefined && reply.status >= 500) throw new UnsureError(`GitLab yanıt vermiyor (${reply.status}).`, reply.status);
    if (!reply.ok) throw refusal(reply);
    return reply;
  }
  /** `next` sonraki sayfadır, sonuncuda sıfır. Sunucu sayfa bilgisi vermiyorsa null. */
  async #get(path: string, query: Query = {}): Promise<{ data: unknown; next: number | null }> {
    const url = new URL(`${this.#access.url}/api/v4/${path}`);
    for (const [name, value] of Object.entries(query)) for (const v of [value].flat()) url.searchParams.append(name, String(v));
    const reply = await this.#send(url, { 'PRIVATE-TOKEN': this.#access.token, accept: 'application/json' });
    const answer = await reply.text().catch(() => { throw new GitLabError(NO_REPLY); });
    let data: unknown;
    try {
      data = JSON.parse(answer);
    } catch {
      throw new GitLabError(NOT_GITLAB);
    }
    const next = reply.headers.get('x-next-page'), links = reply.headers.get('link');
    const link = /[?&]page=(\d+)[^>]*>;\s*rel="next"/.exec(links ?? '')?.[1];
    return { data, next: next === null && links === null ? null : Number(next || link || 0) };
  }
  /** En çok `pages` sayfa. `whole`, listenin sonuna gelindiğini söyler. */
  async #list<T>(path: string, query: Query, parse: (row: Row) => T, pages: number): Promise<{ items: T[]; whole: boolean }> {
    const items: T[] = [];
    let page = 1, before = '';
    while (page && pages-- > 0) {
      const { data, next } = await this.#get(path, { ...query, per_page: PAGE, page });
      if (!Array.isArray(data)) throw new GitLabError(NOT_GITLAB);
      const mark = JSON.stringify(data);
      // Sayfa numarasını tanımayan sunucu hep aynı kayıtları gönderir.
      if (mark === before) break;
      before = mark;
      items.push(...data.filter(isRow).map(parse));
      // Aradaki bir sunucu sayfa bilgisini sildiyse, dolu sayfanın ardına da bakılır. Sayfadan uzun liste zaten tamdır.
      page = next ?? (data.length === PAGE ? page + 1 : 0);
    }
    return { items, whole: page === 0 };
  }
  /**
   * Listenin bütün sayfaları, aynı kayıt bir kez. Bir sayfa okunamazsa, yinelenirse ya da liste bitmezse hata verir:
   * yarım liste tamammış gibi dönmez. `rest` verilirse sonraki sayfadan önce beklenir.
   */
  async #all<T extends object>(path: string, query: Query, parse: (row: Row) => T | null, idOf: (item: T) => number, rest?: Rest): Promise<T[]> {
    const out = new Map<number, T>(), pages = new Set<string>();
    for (let page = 1; page;) {
      if (page > 1) await rest?.();
      const { data, next } = await this.#get(path, { ...query, per_page: PAGE, page });
      if (!Array.isArray(data)) throw new GitLabError(NOT_GITLAB);
      const rows = data.filter(isRow), mark = rows.map((x) => `${x.id}/${x.iid}`).join();
      if (pages.has(mark) || page > LAST_PAGE || (next && next <= page)) throw new GitLabError(CUT);
      pages.add(mark);
      for (const item of rows.map(parse)) if (item && !out.has(idOf(item))) out.set(idOf(item), item);
      // Aradaki bir sunucu sayfa bilgisini sildiyse, dolu sayfanın ardına da bakılır.
      page = next ?? (data.length < PAGE ? 0 : page + 1);
    }
    return [...out.values()];
  }

  /** Projeyi bulur; adresi, anahtarı ve erişimi tek istekle sınar. */
  async project(path: string): Promise<string> {
    const { data } = await this.#get(`projects/${encodeURIComponent(path)}`);
    const found = isRow(data) ? text(data.path_with_namespace) : '';
    if (!found) throw new GitLabError(NOT_GITLAB);
    return found;
  }

  /** Oturumdaki kullanıcı. Sunucu söylemiyorsa null, yerine başkası geçmez. */
  async me(): Promise<RawPerson | null> {
    this.#me ??= toPerson(await this.#get('user').then((x) => x.data, (error) => { if (isForbidden(error)) return null; throw error; }));
    return this.#me;
  }

  /** Bu oturumda öğrenilmiş kullanıcı. İstek göndermez. */
  get known(): RawPerson | null {
    return this.#me;
  }

  /** Projenin bütün etiketleri ve her birini taşıyan açık işler. Grubundan gelen etiketler de içindedir. */
  async labels(project: string): Promise<ProjectLabel[]> {
    const parse = (x: Row) => ({ id: number(x.id), name: text(x.name), open: typeof x.open_issues_count === 'number' ? x.open_issues_count : null });
    return (await this.#all(`projects/${encodeURIComponent(project)}/labels`, { with_counts: 'true' }, parse, (x) => x.id)).map(({ name, open }) => ({ name, open })).filter((x) => x.name);
  }

  // Yeni iş formu için (issue-desk.ts). Yalnız kullanıcı taslağı ya da etiket düzenini açınca okunur.

  /** Sunucunun sürümü. Söylemiyorsa null. */
  async version(): Promise<string | null> {
    for (const path of ['version', 'metadata']) {
      const found = await this.#get(path).then(({ data }) => text(row(data).version), (error) => { if (isForbidden(error)) return ''; throw error; });
      if (found) return found;
    }
    return null;
  }
  /**
   * Projenin iş şablonları, en çok `most` tanesi içeriğiyle. Şablonu olmayan projede boş.
   * `known` saklananlardır: dosyası değişmeyenin içi yeniden istenmez. Gruptan gelen şablonun dosyası görünmez, onun içi her seferinde okunur.
   */
  async templates(project: string, most: number, known: readonly StoredTemplate[] = []): Promise<StoredTemplate[]> {
    const at = `projects/${encodeURIComponent(project)}/templates/issues`;
    const names = await this.#list(at, {}, (x) => ({ key: text(x.key) || text(x.name), name: text(x.name) || text(x.key) }), 1).then((x) => x.items.filter((t) => t.key).slice(0, most), (error) => { if (isForbidden(error)) return []; throw error; });
    if (!names.length) return [];
    const files = await this.#list(`projects/${encodeURIComponent(project)}/repository/tree`, { path: '.gitlab/issue_templates' }, (x) => [text(x.name).replace(/\.md$/i, ''), text(x.id)] as const, 1).then((x) => new Map(x.items), (error) => { if (isForbidden(error)) return new Map<string, string>(); throw error; });
    const out: StoredTemplate[] = [];
    for (const { key, name } of names) {
      const file = files.get(key) || null, same = file && known.find((t) => t.name === name && t.file === file);
      // Bu arada silinen tek şablon öbürlerini düşürmez.
      out.push(same || { name, file, text: (await this.template(project, key)) ?? '' });
    }
    return out;
  }
  /** Tek şablonun şimdiki içi. Silindiyse null. */
  async template(project: string, key: string): Promise<string | null> {
    try {
      return text(row((await this.#get(`projects/${encodeURIComponent(project)}/templates/issues/${encodeURIComponent(key)}`)).data).content);
    } catch (error) {
      if (isForbidden(error)) return null;
      throw error;
    }
  }
  /** Verilen etiketlerin hepsini taşıyan en yeni işlerin açıklamaları, kapalılar da içinde: tek istek, tek sayfa. */
  async descriptions(project: string, labels: string[], count: number): Promise<string[]> {
    const { data } = await this.#get(issuesOf(project), { labels: labels.join(','), scope: 'all', order_by: 'created_at', sort: 'desc', per_page: count, page: 1 });
    if (!Array.isArray(data)) throw new GitLabError(NOT_GITLAB);
    return data.filter(isRow).map((x) => text(x.description)).filter(Boolean);
  }
  /** En son açılan işler ve açanların numarası: tek istek, tek sayfa. */
  async newest(project: string, count: number): Promise<{ issue: RawTeamIssue; by: number | null }[]> {
    const { data } = await this.#get(issuesOf(project), { scope: 'all', order_by: 'created_at', sort: 'desc', per_page: count, page: 1 });
    if (!Array.isArray(data)) throw new GitLabError(NOT_GITLAB);
    return data.filter(isRow).flatMap((x) => { const issue = toTeamIssue(x); return issue ? [{ issue, by: toPerson(x.author)?.id ?? null }] : []; });
  }

  /** Wiki sayfalarının adları. İçerikleri istenmez. */
  async wiki(place: WikiPlace): Promise<WikiPage[]> {
    try {
      return wikiPages((await this.#list(`${place.scope}/${encodeURIComponent(place.path)}/wikis`, {}, toPage, 5)).items, place, this.#access.url);
    } catch (error) {
      if (isForbidden(error)) throw new GitLabError('Bu wiki okunamadı. Adresi ya da anahtarın iznini kontrol et.');
      throw error;
    }
  }

  // Kişisel okuma

  /**
   * Kişisel önerilerin tek kaynağı: bana atanmış açık işler. `linked` bir göreve ya da başlığa bağlı işlerin,
   * `offered` daha önce önerilmiş işlerin numaralarıdır; alınanlar ve geçilenler de içindedir.
   */
  async read(project: string, linked: Map<string, number[]>, offered: number[], since: Day): Promise<PersonalReading> {
    const { found, me, whole, unasked } = await this.#mine(project, offered);
    // Süzgeç sunucudadır, sonucu burada da denetlenir. Atananları ya da beni yazmayan yanıt kanıt sayılmaz.
    const isMine = ({ owners }: (typeof found)[number]) => (me && owners ? owners.some((p) => p.id === me.id) : null);
    const issues = found.filter(isMine).map((x) => x.issue), vague = found.filter((x) => isMine(x) === null).map((x) => x.issue.iid);
    const listed = new Set(found.map((x) => x.issue.iid)), tied = new Set(linked.get(project));
    const others = found.filter((x) => !isMine(x) && tied.has(x.issue.iid)).map((x) => x.issue);
    for (const [path, all] of linked) {
      const missing = path === project ? all.filter((iid) => !listed.has(iid)) : all;
      for (let i = 0; i < missing.length; i += CHUNK) {
        try {
          others.push(...(await this.#list(issuesOf(path), { 'iids[]': missing.slice(i, i + CHUNK) }, toIssue, 1)).items.filter(isReal));
        } catch (error) {
          // Erişimi kalkan tek proje, okumanın kalanını durdurmaz.
          if (!isForbidden(error)) throw error;
        }
      }
    }
    const { items: merges } = await this.#list('merge_requests', { state: 'merged', scope: 'created_by_me', updated_after: `${since}T00:00:00Z` }, toMerge, 2);
    const { pushes, limited } = await this.#pushes(since), unclear = vague.length > 0;
    return {
      reading: { server: this.#access.url, project, issues, linked: others, unsure: [...vague, ...unasked], merges, pushes },
      me, whole: whole && !unclear, unclear, limited,
    };
  }
  /** Sunucunun “bana atanmış” dediği açık işler, atananlarıyla. `unasked`, bu okumada sıra gelmeyen önerilerdir. */
  async #mine(project: string, offered: number[]) {
    // En son değişen önce istenir: iş çoksa okunmayan sayfalarda yalnız eskiler kalır.
    const path = issuesOf(project), query = { scope: 'assigned_to_me', state: 'opened', order_by: 'updated_at', sort: 'desc' };
    const parse = (x: Row) => ({ issue: toIssue(x), owners: ownersOf(x) }), { items, whole } = await this.#list(path, query, parse, MINE_PAGES);
    const found = items.filter((x) => isReal(x.issue));
    let unasked: number[] = [];
    // Liste yarım kaldıysa ya da okunurken satırlar sayfa sınırından kaydıysa, görünmeyen öneri düşmeden önce numarasıyla sorulur.
    if (!whole || found.length > PAGE) {
      const seen = new Set(found.map((x) => x.issue.iid)), missing = offered.filter((iid) => !seen.has(iid)), from = this.#turn % (missing.length || 1);
      const inTurn = [...missing.slice(from), ...missing.slice(0, from)], asked = inTurn.slice(0, RECHECK);
      unasked = inTurn.slice(RECHECK);
      this.#turn = unasked.length ? from + asked.length : 0;
      for (let i = 0; i < asked.length; i += CHUNK) found.push(...(await this.#list(path, { ...query, 'iids[]': asked.slice(i, i + CHUNK) }, parse, 1)).items);
    }
    // Bana atanmış iş gelmese de sorulur: önceki hesaptan kalan satırlar ancak böyle anlaşılır.
    return { found, whole, unasked, me: await this.me() };
  }

  async #pushes(since: Day): Promise<{ pushes: RawPush[]; limited: boolean }> {
    try {
      // Bu uçta gün sınırı, verilen günü saymaz.
      const { items: events } = await this.#list('events', { action: 'pushed', after: addDays(since, -1) }, toPush, 2);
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

  // Yazılan çalışmaya uyan işi aramak için (issue-pool.ts). Sonucu kişisel kayıtlara verilmez.

  /** Projenin açık işleri, en son değişen önce. `whole`, listenin sonuna gelindiğini söyler; çok işli projede yalnız ilk sayfalar okunur. */
  async opened(project: string, pages: number): Promise<{ issues: RawTeamIssue[]; whole: boolean }> {
    const { items, whole } = await this.#list(issuesOf(project), { state: 'opened', scope: 'all', order_by: 'updated_at', sort: 'desc' }, toTeamIssue, pages);
    return { issues: items.filter((i) => i !== null), whole };
  }
  /** Numarası verilen iş ya da başlığında veya açıklamasında bütün sözcükler geçenler, kapalılar da içinde: tek istek, tek sayfa. */
  async search(project: string, what: number | string[], count: number): Promise<RawTeamIssue[]> {
    const query: Query = typeof what === 'number' ? { 'iids[]': what } : { search: what.join(' ') };
    const { data } = await this.#get(issuesOf(project), { ...query, scope: 'all', order_by: 'updated_at', sort: 'desc', per_page: count, page: 1 });
    if (!Array.isArray(data)) throw new GitLabError(NOT_GITLAB);
    return data.filter(isRow).map(toTeamIssue).filter((i) => i !== null);
  }

  /** En son değişen işler: tek istek, tek sayfa. Projenin tam listesi değildir. `closed` verilirse yalnız kapalılar, verilmezse hepsi. */
  async recent(project: string, count: number, closed = false): Promise<RawTeamIssue[]> {
    const { data } = await this.#get(issuesOf(project), { ...(closed && { state: 'closed' }), scope: 'all', order_by: 'updated_at', sort: 'desc', per_page: count, page: 1 });
    if (!Array.isArray(data)) throw new GitLabError(NOT_GITLAB);
    return data.filter(isRow).map(toTeamIssue).filter((i) => i !== null);
  }

  // Süre kayıtları (times.ts).

  /**
   * Kullanıcının bu projedeki işlere `from` ile `to` arasında yazdığı süreler. Sunucunun sürümü bunu vermiyorsa null.
   * Bir sayfa eksikse hata verir, yarım liste dönmez. `rest` verilirse sonraki sayfadan önce beklenir. `had`, önceki denemenin sayfalarıdır.
   */
  async times(project: string, username: string, from: Day, to: Day, rest?: Rest, had = noPages()): Promise<TimesAnswer | null> {
    const place = { user: username, project: `gid://gitlab/Project/${await this.#idOf(project)}`, from, to };
    for (let page = 1; !had.done; page++) {
      if (page > 1) await rest?.();
      let answer: Row | null = await this.#ask(timesAsk(this.#counts), { ...place, after: had.after });
      if (!answer && this.#counts && page === 1) {
        answer = await this.#ask(timesAsk(false), { ...place, after: had.after });
        if (answer) this.#counts = false;
      }
      if (!answer) return null;
      const { nodes, pageInfo, count } = answer, { hasNextPage, endCursor } = row(pageInfo);
      if (!Array.isArray(nodes) || typeof hasNextPage !== 'boolean') throw new GitLabError(NO_TIMES);
      if (typeof count === 'number') had.total = count;
      for (const time of nodes.map(toTime)) {
        if (time) had.times.set(time.id, time);
        else had.unread++;
      }
      had.done = !hasNextPage;
      if (had.done) break;
      const after = text(endCursor);
      if (!after || had.seen.has(after) || page >= TIME_PAGES) throw new GitLabError(CUT);
      had.seen.add(after);
      had.after = after;
    }
    return { times: [...had.times.values()], unread: had.unread, total: had.total };
  }
  async #idOf(project: string): Promise<number> {
    const known = this.#ids.get(project);
    if (known) return known;
    const { data } = await this.#get(`projects/${encodeURIComponent(project)}`), id = number(row(data).id);
    if (!Number.isInteger(id) || id < 1) throw new GitLabError(NOT_GITLAB);
    this.#ids.set(project, id);
    return id;
  }
  /** GraphQL sorusu da GET ile gider, GitLab bu yolla hiçbir şeyi değiştirmez. Sürüm soruyu tanımıyorsa null. */
  async #ask(query: string, variables: Record<string, string | null>): Promise<Row | null> {
    const url = new URL(`${this.#access.url}/api/graphql`);
    url.search = new URLSearchParams({ query: query.replace(/\s+/g, ' '), variables: JSON.stringify(variables) }).toString();
    let answer: Row;
    try {
      const reply = await this.#send(url, { 'PRIVATE-TOKEN': this.#access.token, accept: 'application/json' });
      answer = row(await reply.json().catch(() => { throw new GitLabError(NOT_GITLAB); }));
    } catch (error) {
      if (error instanceof GitLabError && error.status === 404) return null;
      throw error;
    }
    const times = row(answer.data).timelogs, problems = problemsOf(answer.errors);
    if (isRow(times)) return times;
    if (problems.some(isUnknown)) return null;
    throw new GitLabError(NO_TIMES);
  }
  /** İşin sunucudaki kimliği ve kendi adresi. */
  async issueId(project: string, iid: number): Promise<{ id: number; url: string }> {
    const key = `${project}#${iid}`, known = this.#issues.get(key);
    if (known) return known;
    const { data } = await this.#get(`${issuesOf(project)}/${iid}`), found = { id: number(row(data).id), url: webUrl(row(data).web_url) };
    if (!Number.isInteger(found.id) || found.id < 1 || number(row(data).iid) !== iid || !found.url) throw new GitLabError(NOT_GITLAB);
    this.#issues.set(key, found);
    return found;
  }
  /** Anahtarın izinleri. Eski sunucu ve kişisel olmayan anahtar söylemez, o zaman null. */
  async scopes(): Promise<string[] | null> {
    const found = await this.#get('personal_access_tokens/self').then(({ data }) => row(data).scopes, (error) => { if (isForbidden(error)) return null; throw error; });
    return Array.isArray(found) ? found.map(text) : null;
  }
  /** Süre kaydı ekler, sunucunun yazdığını döndürür. */
  async addTime({ issue, spent, at, summary }: NewTime): Promise<RawTime> {
    const input = `issuableId: "gid://gitlab/Issue/${issue}", timeSpent: ${JSON.stringify(spent)}, spentAt: ${JSON.stringify(at)}, summary: ${JSON.stringify(summary)}`;
    const time = toTime((await this.#change('timelogCreate', input, TIME_FIELDS)).timelog);
    if (!time) throw new UnsureError('GitLab süreyi yazıp yazmadığını söylemedi.');
    return time;
  }
  async dropTime(no: number): Promise<void> {
    await this.#change('timelogDelete', `id: "gid://gitlab/Timelog/${no}"`, 'id');
  }
  /** Tek istekte tek değişiklik. GitLab’ın yanıtı 200 olsa da hata taşıyabilir. */
  async #change(name: 'timelogCreate' | 'timelogDelete', input: string, fields: string): Promise<Row> {
    const reply = await this.#send(new URL(`${this.#access.url}/api/graphql`), { 'PRIVATE-TOKEN': this.#access.token, accept: 'application/json' }, JSON.stringify({ query: `mutation { ${name}(input: { ${input} }) { timelog { ${fields} } errors } }` }))
      .catch((error) => { throw error instanceof GitLabError && !(error instanceof UnsureError) && (error.status === 403 || error.status === 404) ? new DeniedError('right') : error; });
    const answer = row(await reply.json().catch(() => { throw new UnsureError(NO_REPLY); })), done = row(answer.data)[name], problems = [...problemsOf(answer.errors), ...(Array.isArray(row(done).errors) ? (row(done).errors as unknown[]).map(text) : [])];
    if (problems.some(isUnknown)) throw new DeniedError('old');
    if (problems.some((p) => /permission|not exist|insufficient|unauthorized/i.test(p))) throw new DeniedError('right');
    if (problems.length) throw new GitLabError(`GitLab süreyi kabul etmedi: ${clean(problems[0]!, 160)}`, 422);
    if (!isRow(done)) throw new UnsureError('GitLab süreyi yazıp yazmadığını söylemedi.');
    return done;
  }

  // Ekip okuması. Yalnız GitLab sekmesi içindir, sonucu kişisel kayıtlara hiç verilmez.

  /** Projenin açık işlerinin tamamı, üyeleri ve oturumdaki kullanıcı. İstekler sırayla gider, `rest` aralarında bekletir. */
  async team(project: string, rest?: Rest): Promise<TeamReading> {
    const me = await this.me(), issues = await this.#all(issuesOf(project), { state: 'opened', scope: 'all', order_by: 'created_at', sort: 'asc' }, toTeamIssue, (i) => i.iid, rest);
    await rest?.();
    return { me, members: await this.#members(project, rest), issues };
  }
  /**
   * `since` anından sonra değişen işler, kapananlar da içinde. Hiçbir şey değişmediyse tek, boş bir yanıttır.
   * Açılış sırasıyla istenir: okurken değişen iş sayfaları kaydırsa da hiçbiri atlanmaz.
   */
  async changed(project: string, since: number, rest?: Rest): Promise<RawTeamIssue[]> {
    return this.#all(issuesOf(project), { updated_after: new Date(since).toISOString(), scope: 'all', order_by: 'created_at', sort: 'asc' }, toTeamIssue, (i) => i.iid, rest);
  }
  /** `since` anından sonra değişen milestone’ların son günleri, gruptan gelenler de içinde. Anahtar göremiyorsa boştur, bilinen tarihler durur. */
  async milestones(project: string, since: number, rest?: Rest): Promise<Map<number, string | null>> {
    try {
      const found = await this.#all(`projects/${encodeURIComponent(project)}/milestones`, { updated_after: new Date(since).toISOString(), include_parent_milestones: 'true' }, (x) => ({ id: number(x.id), due: textOrNull(x.due_date) }), (x) => x.id, rest);
      return new Map(found.map(({ id, due }) => [id, due]));
    } catch (error) {
      if (isForbidden(error)) return new Map();
      throw error;
    }
  }
  /** Gruptan gelen üyeler de içindedir. Engellenen hesaplar ve erişim anahtarlarının robotları kişi sayılmaz. Liste görünmüyorsa null. */
  async #members(project: string, rest?: Rest): Promise<RawPerson[] | null> {
    const isOut = (x: Row) => (x.state !== undefined && x.state !== 'active') || /^(?:project|group)_\d+_bot/.test(text(x.username));
    try {
      return await this.#all(`projects/${encodeURIComponent(project)}/members/all`, {}, (x) => (isOut(x) ? null : toPerson(x)), (p) => p.id, rest);
    } catch (error) {
      if (isForbidden(error)) return null;
      throw error;
    }
  }
  /** Bir işe kullanıcıların yazdığı yorumlar. “Atandı” gibi sistem notları alınmaz. */
  async comments(project: string, iid: number, rest?: Rest): Promise<string[]> {
    const path = `projects/${encodeURIComponent(project)}/issues/${iid}/notes`;
    const notes = await this.#all(path, { activity_filter: 'only_comments', order_by: 'created_at', sort: 'asc' }, (x) => ({ id: number(x.id), said: text(x.body), system: x.system === true }), (x) => x.id, rest);
    return notes.filter((n) => !n.system).map((n) => n.said);
  }
  /**
   * Kullanıcının fotoğrafı, `data:` adresi olarak. Yalnız bu sunucuya yüklenmiş olan alınır, dış fotoğraf servislerine gidilmez.
   * Fotoğraflar herkese açıktır, anahtar gönderilmez. Uygun fotoğraf yoksa null.
   */
  async picture(avatar: string): Promise<string | null> {
    const file = /\/uploads\/(?:-\/system\/)?user\/avatar\/\d+\/[^/]+$/.exec(URL.parse(avatar, `${this.#access.url}/`)?.pathname ?? '')?.[0];
    if (!file) return null;
    try {
      const reply = await this.#send(new URL(`${this.#access.url}${file}?width=${PICTURE_WIDTH}`), { accept: 'image/*' });
      const bytes = await upTo(PICTURE, reply), type = bytes && PICTURES.find(([, starts]) => starts.test(bytes.toString('latin1', 0, 16)))?.[0];
      return type && reply.headers.get('content-type')?.split(';')[0]!.trim() === type ? `data:${type};base64,${bytes.toString('base64')}` : null;
    } catch (error) {
      if (error instanceof GitLabError && error.status >= 300 && error.status < 500 && error.status !== 429) return null;
      throw error;
    }
  }
}

function refusal({ status, headers, type }: Response) {
  if (status === 401) return new GitLabError(BAD_TOKEN, status);
  if (status === 403) return new GitLabError('Bu anahtarın okuma izni yok. İzinlerde read_api seçili olmalı.', status);
  if (status === 404) return new GitLabError('Proje bulunamadı ya da bu anahtar onu göremiyor.', status);
  if (status === 429) return new GitLabError('GitLab bir süre bekletiyor.', status, (Number(headers.get('retry-after')) || 60) * 1000);
  if (type === 'opaqueredirect' || (status >= 300 && status < 400)) return new GitLabError(REDIRECTS, 302);
  return new GitLabError(`GitLab yanıt vermiyor (${status}).`, status);
}

/** Gösterilen resim türleri ve ilk baytları. Yazılan tür içerikle uyuşmalıdır. */
const PICTURES: [type: string, starts: RegExp][] = [['image/png', /^\x89PNG\r\n\x1a\n/], ['image/jpeg', /^\xff\xd8\xff/], ['image/gif', /^GIF8[79]a/], ['image/webp', /^RIFF[^]{4}WEBP/]];
/** Yanıtın gövdesi. Sınırı aşan indirme yarıda bırakılır ve null döner. */
async function upTo(limit: number, reply: Response): Promise<Buffer | null> {
  const parts: Uint8Array[] = [], reader = reply.body?.getReader();
  for (let size = 0; reader;) {
    const { done, value } = await reader.read().catch(() => { throw new GitLabError(NO_REPLY); });
    if (done) break;
    size += value.length;
    if (size > limit) {
      void reader.cancel().catch(() => {});
      return null;
    }
    parts.push(value);
  }
  return Buffer.concat(parts);
}

// Yanıtlar güvenilmeyen veridir: yalnız beklenen alanlar, beklenen türde alınır.
type Row = Record<string, unknown>;
const isRow = (x: unknown): x is Row => typeof x === 'object' && x !== null && !Array.isArray(x);
const text = (x: unknown) => (typeof x === 'string' ? x : '');
const textOrNull = (x: unknown) => (typeof x === 'string' ? x : null);
const number = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? x : 0);
const row = (x: unknown): Row => (isRow(x) ? x : {});
const problemsOf = (errors: unknown) => (Array.isArray(errors) ? errors.map((e) => text(row(e).message)) : []);
/** Sunucunun sürümü bu alanı ya da işlemi tanımıyor. */
const isUnknown = (problem: string) => /doesn't exist on type|doesn't accept argument|isn't a defined/i.test(problem);
const webUrl = (x: unknown) => (/^https?:\/\//i.test(text(x)) ? text(x) : '');
const isReal = (i: RawIssue) => Number.isInteger(i.iid) && i.iid > 0;
const issuesOf = (project: string) => `projects/${encodeURIComponent(project)}/issues`;

const toIssue = (x: Row): RawIssue => ({
  project_id: number(x.project_id), iid: number(x.iid), title: text(x.title), description: textOrNull(x.description),
  state: x.state === 'closed' ? 'closed' : 'opened', labels: labelsOf(x),
  milestone: isRow(x.milestone) ? { title: text(x.milestone.title), due_date: textOrNull(x.milestone.due_date) } : null,
  due_date: textOrNull(x.due_date), created_at: textOrNull(x.created_at), updated_at: textOrNull(x.updated_at), closed_at: textOrNull(x.closed_at),
  web_url: webUrl(x.web_url), references: { full: text(row(x.references).full) },
  time_stats: { time_estimate: number(row(x.time_stats).time_estimate), total_time_spent: number(row(x.time_stats).total_time_spent) },
});
const labelsOf = (x: Row) => (Array.isArray(x.labels) ? x.labels.map((l) => text(isRow(l) ? l.name : l)).filter(Boolean) : []);
const toPerson = (x: unknown): RawPerson | null => {
  const p = row(x), id = number(p.id), username = text(p.username);
  return Number.isInteger(id) && id > 0 && username ? { id, username, name: text(p.name) || username, avatar: textOrNull(p.avatar_url) } : null;
};
/** Resmî atamalar. Eski sunucular tek kişiyi `assignee` ile yazar. Yanıtta ikisi de yoksa null. */
const ownersOf = (x: Row): RawPerson[] | null => {
  if (!Array.isArray(x.assignees) && x.assignee === undefined) return null;
  const all = Array.isArray(x.assignees) && x.assignees.length ? x.assignees : [x.assignee];
  return all.map(toPerson).filter((p) => p !== null);
};
const toTeamIssue = (x: Row): RawTeamIssue | null => {
  const iid = number(x.iid);
  return Number.isInteger(iid) && iid > 0 ? {
    iid, title: text(x.title), description: textOrNull(x.description), state: text(x.state), labels: labelsOf(x),
    created_at: textOrNull(x.created_at), updated_at: textOrNull(x.updated_at), due_date: textOrNull(x.due_date),
    milestone: isRow(x.milestone) ? { id: number(x.milestone.id), due_date: textOrNull(x.milestone.due_date) } : null, assignees: ownersOf(x) ?? [], notes: typeof x.user_notes_count === 'number' ? x.user_notes_count : null,
  } : null;
};
/** Numarası, günü ya da süresi okunamayan satır null olur ve sayılır. */
function toTime(x: unknown): RawTime | null {
  const t = row(x), id = Number(/\/(\d+)$/.exec(text(t.id))?.[1]), { iid, title, webUrl: url, labels } = row(t.issue), number = Number(iid);
  if (!Number.isSafeInteger(id) || typeof t.timeSpent !== 'number' || !Number.isFinite(t.timeSpent) || !text(t.spentAt)) return null;
  const nodes = row(labels).nodes, address = webUrl(url);
  return {
    id, at: text(t.spentAt), seconds: t.timeSpent, username: text(row(t.user).username), summary: text(t.summary), merge: isRow(t.mergeRequest),
    issue: Number.isInteger(number) && number > 0 && address ? { iid: number, title: text(title), url: address, labels: Array.isArray(nodes) ? nodes.map((l) => text(row(l).title)).filter(Boolean) : [] } : null,
  };
}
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
