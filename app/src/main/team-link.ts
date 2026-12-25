// Ekip okuması: projenin açık işleri, üyeleri, yorumlarda anılanlar ve fotoğraflar. GitLab sekmesi, Planım’daki “GitLab işlerim” ve Takvim aynı okumayı gösterir.
// Kişisel kayıtlara erişimi bilerek yoktur: öneri, görev, bağlantı ya da geçmiş yazamaz. Öneriler gitlab-link.ts’nin kendi okumasından gelir.
import fs from 'node:fs';
import path from 'node:path';
import { LIMITS } from '../core/assist-limits.ts';
import { noTeam, type Push, type TeamBox, type TeamStatus } from '../core/protocol.ts';
import { seenIssue, type SeenIssue } from '../core/pool.ts';
import type { Settings } from '../core/settings.ts';
import { isActive, mentionsIn, namesOf, readChoice, roster, toTeamIssue, withSaid, type Names, type RawPerson, type Team, type TeamChoice, type TeamIssue, type TeamReading } from '../core/team.ts';
import { GitLabError, type GitLab } from './gitlab.ts';

export type TeamNews = Extract<Push, { type: 'team' }>['box'];
interface Options {
  /** Ayarlardaki bağlantı. */
  place: () => Settings['gitlab'];
  /** Yalnız okuyan ortak istemci. Bağlantı kapalıysa ya da anahtar yoksa null. */
  client: () => Promise<GitLab | null>;
  /** Önbelleğin klasörü. Güncellemede boşalan `sistem` klasörüdür, yedeklere girmez. */
  folder: string;
  now: () => number;
  /** Ekranın seçimleri. İşler buraya yazılmaz. */
  load: () => Record<string, unknown> | undefined;
  save: (choices: Record<string, TeamChoice>) => void;
  onNews?: (news: TeamNews) => void;
  log?: (where: string, error: unknown) => void;
}
/** Bir işin yorumlarında anılanlar. Yorumun metni saklanmaz; `mark` işin o anki hâlidir, değişince yeniden okunur. */
interface Said { mark: string; ids: number[] }
interface Face { from: string; at: number; data: string | null }
/**
 * Bir sunucu, proje ve hesap için okunanlar. Bağlantı değişince yenisi kurulur,
 * eskisinin süren isteklerinden gelen yanıt eskisiyle birlikte atılır.
 */
interface Held {
  git: GitLab; url: string; project: string;
  team: Team | null;
  /** Son okumada açık ama %100 tamamlanmış olanlar. Sekmede görünmez, yalnız günlükteki aramada durumuyla bulunur. Önbelleğe yazılmaz. */
  finished: SeenIssue[];
  /** Yorumlarda bulunanlar eklenmeden önceki işler. Önbellekten açılınca ilk okumaya kadar boştur. */
  base: { issue: TeamIssue; mark: string; silent: boolean }[];
  names: Names;
  said: Record<number, Said>;
  /** Yorumlar tarandığında bilinen kullanıcı adları. */
  scanned: string[];
  faces: Record<number, Face>;
  work: Promise<void> | null;
  /** İş listesi okunuyorsa, alınınca biter. Yorumları ve fotoğrafları beklemez. */
  listing: Promise<void> | null;
  /** Bundan önce kendiliğinden okunmaz. */
  next: number;
  /** Son okumanın başladığı an. */
  tried: number;
  /** Sunucu beklettiyse elle de okunmaz. */
  wait: number;
}

const ISSUES = 'ekip.json', FACES = 'ekip-fotograflari.json', VERSION = 1;
const MINUTE = 60_000, DAY = 24 * 60 * MINUTE;
/** Sekme açık değilken okunamayan bilgi bu kadar sonra yeniden denenir. */
const RETRY = 5 * MINUTE;
/** Aynı anda en çok bu kadar istek açık kalır. */
const NOTES_AT_ONCE = 4, FACES_AT_ONCE = 2;
/** Yorumlar okunurken ekran bu aralıkla tazelenir. */
const NEWS_EVERY = 400;
const FACES_LIMIT = 8 * 1024 * 1024, FACE_DAYS = 7, CHOICES = 12;

export class TeamLink {
  status = noTeam;
  #o: Options;
  #held: Held | null = null;
  /** Sekme hiç açılmadıysa önbellekteki son ekip, bir kez okunur. */
  #kept: { url: string; project: string; team: Team | null } | null = null;

  constructor(options: Options) {
    this.#o = options;
  }

  /** Pencere kurulunca ve GitLab sekmesi açılınca (`tab`). Eldeki bilgi hemen döner. Sekmede bir dakikadan, öbür ekranlarda on beş dakikadan eskiyse okuma başlar. */
  async open(tab = true): Promise<TeamBox> {
    const held = await this.#hold();
    if (held && tab) void this.#refresh(held, !held.team || this.#o.now() - held.team.at >= MINUTE);
    else if (held) this.#keepFresh(held);
    return { status: this.status, team: held?.team ?? null, faces: facesOf(held), choice: this.#choice(held) };
  }
  /** Sekme açıkken her dakika çağrılır, zamanı gelmediyse istek göndermez. `force` süreyi beklemez. */
  async read(force = false) {
    const held = await this.#hold();
    if (held) await this.#refresh(held, force);
  }
  /** Pencere görünürken her dakika çağrılır. Planım ile Takvim’deki işler GitLab sekmesi hiç açılmadan da güncel kalır. Başlayan okumanın bitmesi beklenmez. */
  async tick() {
    const held = await this.#hold();
    if (held) this.#keepFresh(held);
  }
  #keepFresh(held: Held) {
    const t = this.#o.now();
    if (t - (held.team?.at ?? -Infinity) >= LIMITS.stale && t - held.tried >= RETRY) void this.#refresh(held, false);
  }
  keep(key: string, choice: unknown) {
    if (!key || this.#held?.team?.key !== key) return;
    const others = Object.entries(this.#o.load() ?? {}).filter(([k]) => k !== key).slice(0, CHOICES - 1);
    this.#o.save(Object.fromEntries([[key, readChoice(choice)], ...others.map(([k, c]) => [k, readChoice(c)])]));
  }
  /**
   * Zaten bilinen ekip. İstek göndermez ve okuma başlatmaz: elde yoksa önbellekteki döner.
   * `listing`, o an süren okumanın iş listesini bekletir; `wait` sunucunun istediği beklemenin sonudur.
   */
  peek(): { team: Team | null; finished: SeenIssue[]; listing: Promise<void> | null; wait: number } {
    const { on, url, project } = this.#o.place(), held = this.#held;
    if (!on) return { team: null, finished: [], listing: null, wait: 0 };
    if (held && this.#isCurrent(held)) return { team: held.team, finished: held.finished, listing: held.listing, wait: held.wait };
    if (this.#kept?.url !== url || this.#kept.project !== project) this.#kept = { url, project, team: this.#stored(url, project).team };
    return { team: this.#kept.team, finished: [], listing: null, wait: 0 };
  }
  /** Bağlantı kesilince ya da yeniden kurulunca eldeki her şey silinir, sonraki hesaba bir şey kalmaz. */
  reset() {
    this.#held = null;
    this.#kept = null;
    this.#drop();
    this.status = noTeam;
    this.#o.onNews?.({ status: this.status, team: null, faces: {} });
  }

  #choice(held: Held | null) {
    return readChoice(held?.team && this.#o.load()?.[held.team.key]);
  }
  #isCurrent(held: Held) {
    const { on, url, project } = this.#o.place();
    return this.#held === held && on && url === held.url && project === held.project;
  }
  async #hold(): Promise<Held | null> {
    const { on, url, project } = this.#o.place(), git = await this.#o.client(), now = this.#o.place();
    // İstemci beklenirken bağlantı değiştiyse baştan bakılır.
    if (now.on !== on || now.url !== url || now.project !== project) return this.#hold();
    if (!git) {
      this.#held = null;
      this.status = { ...noTeam, problem: on ? 'Erişim anahtarını yeniden yaz.' : null };
      return null;
    }
    if (this.#held?.git === git && this.#isCurrent(this.#held)) return this.#held;
    this.#held = { git, url, project, finished: [], base: [], names: new Map(), work: null, listing: null, next: 0, tried: -Infinity, wait: 0, ...this.#stored(url, project) };
    this.status = { ...noTeam, ready: true };
    return this.#held;
  }
  #report(held: Held, status: Partial<TeamStatus>, news: Partial<TeamBox> = {}) {
    if (!this.#isCurrent(held)) return;
    this.status = { ...this.status, ...status };
    this.#o.onNews?.({ status: this.status, ...news });
  }

  // Okuma

  /** Aynı bilgi için aynı anda tek okuma yapılır. */
  #refresh(held: Held, force: boolean): Promise<void> {
    if (held.work) return held.work;
    const t = this.#o.now();
    if (t < held.wait || (!force && t < held.next)) return Promise.resolve();
    return (held.work = this.#read(held).finally(() => (held.work = null)));
  }
  async #read(held: Held) {
    const { now, log } = this.#o, { git } = held, asked = git.asked, listed = Promise.withResolvers<void>();
    held.tried = now();
    held.listing = listed.promise;
    this.#report(held, { reading: 'issues' });
    try {
      const reading = await git.team(held.project);
      if (!this.#isCurrent(held)) return;
      const people = this.#take(held, reading, now());
      held.listing = null;
      listed.resolve();
      this.#report(held, { reading: 'notes', problem: null, denied: false }, { team: held.team, choice: this.#choice(held) });
      await Promise.all([this.#readNotes(held), this.#readFaces(held, people)]);
      if (!this.#isCurrent(held)) return;
      this.#store(held);
      // Büyük projede yenilemek daha çok istek ister, o yüzden daha seyrek yapılır.
      held.next = now() + Math.min(15, Math.max(5, (git.asked - asked) / 20)) * MINUTE;
      this.#report(held, { reading: null }, { team: held.team });
    } catch (error) {
      if (!this.#isCurrent(held)) return;
      const known = error instanceof GitLabError, denied = known && [401, 403, 404].includes(error.status);
      if (known) held.wait = now() + error.wait;
      else log?.('ekip', error);
      held.next = now() + (denied ? 5 : 1) * MINUTE;
      // İzin kalktıysa eski erişim sürüyormuş gibi davranılmaz. Geçici kesintide son okunan bilgi saatiyle durur.
      if (denied) {
        Object.assign(held, { team: null, finished: [], base: [], said: {}, scanned: [], faces: {} });
        this.#drop();
      }
      this.#report(held, { reading: null, problem: known ? error.message : 'GitLab’dan beklenmeyen bir yanıt geldi.', denied }, denied ? { team: null, faces: {} } : {});
    } finally {
      held.listing = null;
      listed.resolve();
    }
  }

  /** Okunan listeyi ekibe çevirir, kapalı ve tamamlanmış işleri bırakmaz. */
  #take(held: Held, { me, members, issues: all }: TeamReading, at: number): RawPerson[] {
    const issues = all.filter(isActive), people = roster({ me, members, issues }), names = namesOf(people);
    // Ekibe katılanın adı eski yorumlarda aranmamıştı, hepsine yeniden bakılır.
    const same = [...names.keys()].every((name) => held.scanned.includes(name));
    const open = new Set(issues.map((i) => String(i.iid)));
    held.said = Object.fromEntries(Object.entries(held.said).filter(([iid]) => open.has(iid)).map(([iid, said]) => [iid, same ? said : { ...said, mark: '' }]));
    held.scanned = [...names.keys()];
    held.names = names;
    held.finished = all.filter((i) => i.state === 'opened' && !isActive(i)).map((i) => seenIssue(i, me, names));
    held.base = issues.map((i) => ({ issue: toTeamIssue(i, `${held.url}/${held.project}/-/issues/${i.iid}`, names), mark: `${i.updated_at}/${i.notes}`, silent: i.notes === 0 }));
    held.team = {
      key: `${held.url}/${held.project}#${me?.id ?? '?'}`, project: held.project, me: me?.id ?? null,
      people: people.map(({ id, username, name }) => ({ id, username, name })), issues: [], at, gaps: { members: !members, notes: 0 },
    };
    this.#compose(held);
    return people;
  }
  #isUnread = (held: Held) => ({ issue, mark, silent }: Held['base'][number]) => !silent && held.said[issue.iid]?.mark !== mark;
  #compose(held: Held) {
    const { team, base, said, names } = held;
    if (!team) return;
    const issues = base.map(({ issue, silent }) => withSaid(issue, silent ? [] : (said[issue.iid]?.ids ?? []), names));
    held.team = { ...team, issues, gaps: { ...team.gaps, notes: base.filter(this.#isUnread(held)).length } };
  }

  /** Yalnız yeni ya da değişmiş işlerin yorumları okunur. Okunamayan iş boş sayılmaz, eksik kalır ve sonra yeniden denenir. */
  async #readNotes(held: Held) {
    const { git, project, names } = held, queue = held.base.filter(this.#isUnread(held)).sort((a, b) => (a.issue.due ?? '~').localeCompare(b.issue.due ?? '~'));
    let shown = performance.now(), failures = 0;
    await together(NOTES_AT_ONCE, queue, () => this.#isCurrent(held), async ({ issue, mark }) => {
      try {
        const texts = await git.comments(project, issue.iid);
        if (!this.#isCurrent(held)) return false;
        held.said[issue.iid] = { mark, ids: [...new Set(texts.flatMap((text) => mentionsIn(text, names)))] };
      } catch (error) {
        if (!(error instanceof GitLabError) || error.status === 401) throw error;
        held.wait = Math.max(held.wait, this.#o.now() + error.wait);
        // Sunucuya ulaşılamıyorsa ya da bekletiyorsa kalanlar da denenmez.
        return error.status !== 0 && error.status !== 429 && ++failures < 5;
      }
      if (performance.now() - shown > NEWS_EVERY) {
        shown = performance.now();
        this.#compose(held);
        this.#report(held, {}, { team: held.team });
      }
      return true;
    });
    this.#compose(held);
  }

  async #readFaces(held: Held, people: RawPerson[]) {
    const t = this.#o.now(), all = people.filter((p): p is RawPerson & { avatar: string } => !!p.avatar);
    const fresh = all.filter((p) => { const f = held.faces[p.id]; return f?.from !== p.avatar || t - f.at >= FACE_DAYS * DAY || t < f.at; });
    const before = Object.keys(held.faces).length;
    held.faces = Object.fromEntries(Object.entries(held.faces).filter(([id]) => all.some((p) => p.id === Number(id))));
    if (!fresh.length && Object.keys(held.faces).length === before) return;
    await together(FACES_AT_ONCE, fresh, () => this.#isCurrent(held), async (p) => {
      try {
        const data = await held.git.picture(p.avatar), size = Object.values(held.faces).reduce((n, f) => n + (f.data?.length ?? 0), 0);
        held.faces[p.id] = { from: p.avatar, at: t, data: size + (data?.length ?? 0) > FACES_LIMIT ? null : data };
        return true;
      } catch (error) {
        // Fotoğraf gelmezse baş harfler görünür, sonraki okumada yeniden denenir.
        if (!(error instanceof GitLabError)) throw error;
        return false;
      }
    });
    if (!this.#isCurrent(held)) return;
    this.#write(FACES, { version: VERSION, url: held.url, faces: held.faces });
    this.#report(held, {}, { faces: facesOf(held) });
  }

  // Önbellek: çevrimdışı açılınca son bilgi görünsün, yorumlar baştan okunmasın diye.

  #stored(url: string, project: string): Pick<Held, 'team' | 'said' | 'scanned' | 'faces'> {
    const saved = this.#load(ISSUES), faces = this.#load(FACES);
    const mine = saved?.url === url && saved.project === project && isTeam(saved.team);
    return {
      ...(mine ? { team: saved.team as Team, said: saved.said as Held['said'], scanned: saved.scanned as string[] } : { team: null, said: {}, scanned: [] }),
      faces: faces?.url === url ? (faces.faces as Held['faces']) : {},
    };
  }
  #store({ url, project, team, said, scanned }: Held) {
    this.#write(ISSUES, { version: VERSION, url, project, team, said, scanned });
  }
  #load(name: string): Record<string, unknown> | null {
    try {
      const saved = JSON.parse(fs.readFileSync(path.join(this.#o.folder, name), 'utf8')) as Record<string, unknown> | null;
      return saved?.version === VERSION ? saved : null;
    } catch {
      return null;
    }
  }
  #write(name: string, data: object) {
    const file = path.join(this.#o.folder, name);
    try {
      fs.mkdirSync(this.#o.folder, { recursive: true });
      fs.writeFileSync(`${file}.yeni`, JSON.stringify(data));
      fs.renameSync(`${file}.yeni`, file);
    } catch (error) {
      this.#o.log?.('ekip önbelleği', error);
    }
  }
  #drop() {
    for (const name of [ISSUES, FACES]) {
      try {
        fs.rmSync(path.join(this.#o.folder, name), { force: true, maxRetries: 5, retryDelay: 40 });
      } catch (error) {
        this.#o.log?.('ekip önbelleği', error);
      }
    }
  }
}

const isTeam = (x: unknown): x is Team => {
  const t = x as Partial<Team> | null | undefined;
  return typeof t?.key === 'string' && typeof t.at === 'number' && Array.isArray(t.people) && Array.isArray(t.issues) && typeof t.gaps === 'object';
};
const facesOf = (held: Held | null): Record<number, string> =>
  Object.fromEntries(Object.entries(held?.faces ?? {}).flatMap(([id, { data }]) => (data ? [[id, data]] : [])));

/** Sıradakileri aynı anda birkaç tane işler. `work` false dönerse ya da hata verirse yenisi başlamaz. */
async function together<T>(count: number, items: T[], alive: () => boolean, work: (item: T) => Promise<boolean>) {
  const queue = items.values();
  let going = true;
  await Promise.all(Array.from({ length: Math.min(count, items.length) }, async () => {
    for (const item of queue) {
      if (!going || !alive()) return;
      try {
        if (!(await work(item))) going = false;
      } catch (error) {
        going = false;
        throw error;
      }
    }
  }));
}
