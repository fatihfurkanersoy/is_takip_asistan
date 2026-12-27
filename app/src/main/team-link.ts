// Ekip okuması: projenin açık işleri, üyeleri, yorumlarda anılanlar ve fotoğraflar. GitLab sekmesi, Planım’daki “Issues” ve Takvim aynı okumayı gösterir.
// İşler bir kez tam okunur ve önbellekte saklanır, sonra yalnız değişenler istenir.
// Tam okuma en çok günde birdir ve öncelikle gece yapılır. İstekler hiçbir zaman üst üste binmez: tek tek, aralarında durularak gider.
// Kişisel kayıtlara erişimi bilerek yoktur: öneri, görev, bağlantı ya da geçmiş yazamaz. Öneriler gitlab-link.ts’nin kendi okumasından gelir.
import fs from 'node:fs';
import path from 'node:path';
import { LIMITS } from '../core/assist-limits.ts';
import { isDay } from '../core/dates.ts';
import { noTeam, type Push, type TeamBox, type TeamStatus } from '../core/protocol.ts';
import { seenIssue, type SeenIssue } from '../core/pool.ts';
import type { Settings } from '../core/settings.ts';
import { handlesIn, isActive, issueDue, namesOf, peopleOf, readChoice, roster, toTeamIssue, withSaid, type Names, type RawPerson, type Team, type RawTeamIssue, type TeamChoice, type TeamIssue, type TeamReading } from '../core/team.ts';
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
  /** İki istek arasında durur. */
  pause: (ms: number) => Promise<void>;
  /** Ekranın seçimleri. İşler buraya yazılmaz. */
  load: () => Record<string, unknown> | undefined;
  save: (choices: Record<string, TeamChoice>) => void;
  onNews?: (news: TeamNews) => void;
  log?: (where: string, error: unknown) => void;
}
/** Bir işin yorumlarında `@` ile yazılan adlar. Yorumun metni saklanmaz; `mark` işin o anki hâlidir, değişince yeniden okunur. */
interface Said { mark: string; handles: string[] }
interface Face { from: string; at: number; data: string | null }
/**
 * Bir sunucu, proje ve hesap için okunanlar. Bağlantı değişince yenisi kurulur,
 * eskisinin süren isteklerinden gelen yanıt eskisiyle birlikte atılır.
 */
interface Held {
  git: GitLab; url: string; project: string;
  team: Team | null;
  /** Açık ama %100 tamamlanmış olanlar ve son tam okumadan sonra kapananlar. Sekmede görünmez, yalnız günlükteki aramada durumuyla bulunur. */
  finished: SeenIssue[]; closed: SeenIssue[];
  /** Üyeler ve işlere atananlar. */
  people: RawPerson[];
  /** Görülen en yeni değişikliğin sunucudaki anı. Sıfırsa sonraki okuma tamdır. */
  newest: number;
  /** Son tam okuma. */
  whole: number;
  /** Yorumlarda bulunanlar eklenmeden önceki işler. `handles`, başlıkta ve açıklamada yazan adlardır. `milestone`, kendi son günü olmayan işin bağlı olduğu milestone’dur. */
  base: { issue: TeamIssue; handles: string[]; mark: string; silent: boolean; milestone: number | null }[];
  names: Names;
  said: Record<number, Said>;
  faces: Record<number, Face>;
  work: Promise<void> | null;
  /** Yorumlar okunurken yenilenmesi istendi. İlk seferde bu dakikalar sürebilir, liste onu beklemez. */
  again: boolean;
  /** İş listesi okunuyorsa, alınınca biter. Yorumları ve fotoğrafları beklemez. */
  listing: Promise<void> | null;
  /** Bundan önce kendiliğinden okunmaz. */
  next: number;
  /** Son okumanın başladığı an. */
  tried: number;
  /** Sunucu beklettiyse elle de okunmaz. */
  wait: number;
}

const ISSUES = 'ekip.json', FACES = 'ekip-fotograflari.json', SAID = 'ekip-yorumlari.json';
/** Biçimi değişen dosya bir kez yeniden okunur, öbürleri durur. */
const VERSIONS: Record<string, number> = { [ISSUES]: 3, [FACES]: 2, [SAID]: 2 };
const MINUTE = 60_000, DAY = 24 * 60 * MINUTE;
/** Sekme açık değilken okunamayan bilgi bu kadar sonra yeniden denenir. */
const RETRY = 5 * MINUTE;
/** Yorumlar okunurken ekran bu aralıkla tazelenir, okunanlar da bu aralıkla yazılır: program kapanırsa kalan yerden sürer. */
const NEWS_EVERY = 2000, KEEP_EVERY = 15_000;
/** Tam okumalar arasında akılda tutulan en çok kapanan iş. */
const CLOSED = 200;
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
  /**
   * Her dakika çağrılır, başlayan okumanın bitmesi beklenmez. Pencere görünürken Planım ile Takvim’deki işler GitLab sekmesi hiç açılmadan da güncel kalır.
   * Pencere gizliyken yalnız gecenin tam okuması yapılır.
   */
  async tick(shown = true) {
    const held = await this.#hold(), t = this.#o.now();
    if (held && shown) this.#keepFresh(held);
    else if (held && within(t, LIMITS.night) && this.#isWholeDue(held) && t - held.tried >= RETRY) void this.#refresh(held, false);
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
   * `finished` içinde son tam okumadan (`whole`) sonra kapananlar da vardır.
   * `listing`, o an süren okumanın iş listesini bekletir; `wait` sunucunun istediği beklemenin sonudur.
   */
  peek(): { team: Team | null; finished: SeenIssue[]; whole: number; listing: Promise<void> | null; wait: number } {
    const { on, url, project } = this.#o.place(), held = this.#held;
    if (!on) return { team: null, finished: [], whole: 0, listing: null, wait: 0 };
    if (held && this.#isCurrent(held)) return { team: held.team, finished: [...held.finished, ...held.closed], whole: held.whole, listing: held.listing, wait: held.wait };
    if (this.#kept?.url !== url || this.#kept.project !== project) this.#kept = { url, project, team: this.#stored(url, project).team };
    return { team: this.#kept.team, finished: [], whole: 0, listing: null, wait: 0 };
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
    this.#held = { git, url, project, names: new Map(), work: null, again: false, listing: null, next: 0, tried: -Infinity, wait: 0, ...this.#stored(url, project) };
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
    if (held.work) {
      held.again ||= force && !held.listing;
      return held.work;
    }
    const t = this.#o.now();
    if (t < held.wait || (!force && t < held.next)) return Promise.resolve();
    return (held.work = this.#read(held).finally(() => (held.work = null)));
  }
  /** Gece, o gece daha yapılmadıysa. Gündüz, bir günü geçtiyse. Başka saatte yalnız değişenler istenir. */
  #isWholeDue({ whole }: Held) {
    const t = this.#o.now();
    return within(t, LIMITS.night) ? whole < new Date(t).setHours(LIMITS.night[0], 0, 0, 0) : within(t, LIMITS.day) && t - whole >= LIMITS.wholeEvery;
  }
  /** İki istek arasında. Bu sırada bağlantı değiştiyse kalan istekler gönderilmez. */
  #restOf = (held: Held) => async () => {
    await this.#o.pause(within(this.#o.now(), LIMITS.night) ? LIMITS.nightPause : LIMITS.pause);
    if (!this.#isCurrent(held)) throw new GitLabError('Bağlantı değişti.');
  };
  async #read(held: Held) {
    const { now, log } = this.#o, { git } = held, asked = git.asked, listed = Promise.withResolvers<void>();
    held.tried = now();
    held.again = false;
    held.listing = listed.promise;
    this.#report(held, { reading: 'issues' });
    try {
      const people = (await this.#update(held)) ?? (this.#isCurrent(held) ? await git.team(held.project, this.#restOf(held)).then((reading) => (this.#isCurrent(held) ? this.#take(held, reading, now()) : null)) : null);
      if (!people) return;
      held.listing = null;
      listed.resolve();
      this.#report(held, { reading: 'notes', problem: null, denied: false }, { team: held.team, choice: this.#choice(held) });
      await this.#readFaces(held, people);
      await this.#readNotes(held);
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
        Object.assign(held, { team: null, ...nothing(), faces: {} });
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
    held.names = names;
    held.people = people;
    held.finished = all.filter((i) => i.state === 'opened' && !isActive(i)).map((i) => seenIssue(i, me, names));
    held.closed = [];
    held.base = issues.map((i) => this.#based(held, i));
    this.#forgetSaid(held);
    held.newest = newestOf(all, 0);
    held.whole = at;
    held.team = {
      key: keyOf(held, me), project: held.project, me: me?.id ?? null,
      people: people.map(({ id, username, name }) => ({ id, username, name })), issues: [], at, gaps: { members: !members, notes: 0 },
    };
    this.#compose(held);
    return people;
  }
  /**
   * Saklanan listeye yalnız son okumadan sonra değişenleri işler. Tam okuma gerekiyorsa null: liste hiç okunmadıysa, hesap değiştiyse ya da sırası geldiyse.
   */
  async #update(held: Held): Promise<RawPerson[] | null> {
    const { git, project, team, newest } = held;
    if (!team || !newest || this.#isWholeDue(held)) return null;
    const me = await git.me();
    if (team.key !== keyOf(held, me)) return null;
    const rested = this.#restOf(held), changed = await git.changed(project, newest - LIMITS.overlap, rested);
    // Milestone’un günü değişince işin kendisi değişmiş sayılmaz. Tarihini milestone’dan alan iş varsa onlara da bakılır.
    const dates = held.base.some((b) => b.milestone !== null) ? await rested().then(() => git.milestones(project, newest - LIMITS.overlap, rested)) : new Map<number, string | null>();
    if (!this.#isCurrent(held)) return null;
    const active = changed.filter(isActive), people = roster({ me, members: held.people, issues: active });
    held.people = people;
    held.names = namesOf(people);
    const ids = new Set(changed.map((i) => i.iid)), news = new Map(active.map((i) => [i.iid, this.#based(held, i)])), rest = (list: SeenIssue[]) => list.filter((i) => !ids.has(i.iid));
    const seen = changed.filter((i) => !news.has(i.iid)).map((i) => seenIssue(i, me, held.names));
    // Değişen iş yerinde yenilenir, yeni açılan sona eklenir.
    held.base = held.base.flatMap((b) => { const { iid } = b.issue, now = news.get(iid); news.delete(iid); return now ? [now] : ids.has(iid) ? [] : [b]; }).concat([...news.values()])
      .map((b) => (b.milestone !== null && dates.has(b.milestone) ? { ...b, issue: { ...b.issue, due: issueDue({ due_date: null, milestone: { due_date: dates.get(b.milestone)! } }) } } : b));
    held.finished = [...rest(held.finished), ...seen.filter((i) => i.done === 'finished')];
    held.closed = [...seen.filter((i) => i.done === 'closed'), ...rest(held.closed)].slice(0, CLOSED);
    this.#forgetSaid(held);
    held.newest = newestOf(changed, newest);
    held.team = { ...team, people: people.map(({ id, username, name }) => ({ id, username, name })), at: this.#o.now() };
    this.#compose(held);
    return people;
  }
  #based = ({ url, project, names }: Held, i: RawTeamIssue): Held['base'][number] => ({
    issue: toTeamIssue(i, `${url}/${project}/-/issues/${i.iid}`, names), handles: [...handlesIn(i.title), ...handlesIn(i.description)], mark: `${i.updated_at}/${i.notes}`, silent: i.notes === 0,
    milestone: isDay(i.due_date) ? null : (i.milestone?.id ?? null),
  });
  /** Artık listede olmayan işin yorumlarından kalanlar bırakılır. */
  #forgetSaid(held: Held) {
    held.said = Object.fromEntries(held.base.flatMap(({ issue: { iid } }) => (held.said[iid] ? [[iid, held.said[iid]]] : [])));
  }
  #isUnread = (held: Held) => ({ issue, mark, silent }: Held['base'][number]) => !silent && held.said[issue.iid]?.mark !== mark;
  #compose(held: Held) {
    const { team, base, said, names } = held;
    if (!team) return;
    const issues = base.map(({ issue, handles, silent }) => withSaid(issue, peopleOf([...handles, ...(silent ? [] : (said[issue.iid]?.handles ?? []))], names), names));
    held.team = { ...team, issues, gaps: { ...team.gaps, notes: base.filter(this.#isUnread(held)).length } };
  }

  /**
   * Yalnız yeni ya da değişmiş işlerin yorumları okunur, son günü yakın olan önce. Okunamayan iş boş sayılmaz, eksik kalır ve sonra yeniden denenir.
   * İlk okuma uzun sürerse iş listesi arada yine yenilenir.
   */
  async #readNotes(held: Held) {
    const { git, project } = held, { now } = this.#o, rest = this.#restOf(held), failed = new Set<number>(), isUnread = this.#isUnread(held), dueOf = (b: Held['base'][number]) => b.issue.due ?? '~';
    const next = () => held.base.reduce<Held['base'][number] | null>((first, b) => (!failed.has(b.issue.iid) && (!first || dueOf(b) < dueOf(first)) && isUnread(b) ? b : first), null);
    let shown = performance.now(), kept = shown;
    for (let due = next(); due; due = next()) {
      const { issue: { iid }, mark } = due;
      await rest();
      if (held.again || now() - held.team!.at >= LIMITS.stale) {
        held.again = false;
        if (await this.#update(held)) {
          this.#report(held, {}, { team: held.team });
          continue;
        }
      }
      try {
        const texts = await git.comments(project, iid, rest);
        if (!this.#isCurrent(held)) return;
        held.said[iid] = { mark, handles: [...new Set(texts.flatMap(handlesIn))] };
      } catch (error) {
        if (!(error instanceof GitLabError) || error.status === 401) throw error;
        held.wait = Math.max(held.wait, now() + error.wait);
        failed.add(iid);
        // Sunucuya ulaşılamıyorsa ya da bekletiyorsa kalanlar da denenmez.
        if (error.status === 0 || error.status === 429 || failed.size >= 5) break;
        continue;
      }
      const t = performance.now();
      if (t - shown > NEWS_EVERY) {
        shown = t;
        this.#compose(held);
        this.#report(held, {}, { team: held.team });
      }
      if (t - kept > KEEP_EVERY) {
        kept = t;
        this.#storeSaid(held);
      }
    }
    this.#compose(held);
  }

  async #readFaces(held: Held, people: RawPerson[]) {
    // Yalnız ekranda görünebilecek kişilerin fotoğrafı istenir: açık bir işe atananlar, anılanlar ve kullanıcı.
    const seen = new Set([held.team?.me, ...(held.team?.issues ?? []).flatMap((i) => [...i.assigned, ...i.mentioned])]);
    const t = this.#o.now(), rest = this.#restOf(held), all = people.filter((p): p is RawPerson & { avatar: string } => !!p.avatar);
    const isOld = ({ id, avatar }: (typeof all)[number]) => { const f = held.faces[id]; return f?.from !== avatar || t - f.at >= FACE_DAYS * DAY || t < f.at; }, fresh = all.filter((p) => seen.has(p.id) && isOld(p));
    const before = Object.keys(held.faces).length;
    held.faces = Object.fromEntries(Object.entries(held.faces).filter(([id]) => all.some((p) => p.id === Number(id))));
    if (!fresh.length && Object.keys(held.faces).length === before) return;
    for (const p of fresh) {
      await rest();
      try {
        const data = await held.git.picture(p.avatar), size = Object.values(held.faces).reduce((n, f) => n + (f.data?.length ?? 0), 0);
        held.faces[p.id] = { from: p.avatar, at: t, data: size + (data?.length ?? 0) > FACES_LIMIT ? null : data };
      } catch (error) {
        // Fotoğraf gelmezse baş harfler görünür, sonraki okumada yeniden denenir.
        if (!(error instanceof GitLabError)) throw error;
        break;
      }
    }
    if (!this.#isCurrent(held)) return;
    this.#write(FACES, { url: held.url, faces: held.faces });
    this.#report(held, {}, { faces: facesOf(held) });
  }

  // Önbellek: çevrimdışı açılınca son bilgi görünsün, işler ve yorumlar baştan okunmasın diye. Açıklamalar ve yorumların metni yazılmaz.

  #stored(url: string, project: string): Pick<Held, 'team' | 'faces' | keyof Reads> {
    const saved = this.#load(ISSUES), faces = this.#load(FACES), notes = this.#load(SAID), isMine = (x: typeof saved) => x?.url === url && x.project === project;
    const reads = isMine(saved) && isTeam(saved!.team) ? saved! : null;
    return {
      ...nothing(), ...(reads ? { team: reads.team as Team, ...(isReads(reads.reads) && reads.reads) } : { team: null }), ...(isMine(notes) && isSaid(notes!.said) && { said: notes!.said }),
      faces: faces?.url === url ? (faces.faces as Held['faces']) : {},
    };
  }
  #store(held: Held) {
    const { url, project, team, base, finished, closed, people, newest, whole } = held;
    this.#write(ISSUES, { url, project, team, reads: { base, finished, closed, people, newest, whole } });
    this.#storeSaid(held);
  }
  /** Ayrı dosyadır, çünkü güncellemede silinmez (update.ts). */
  #storeSaid({ url, project, said }: Held) {
    this.#write(SAID, { url, project, said });
  }
  #load(name: string): Record<string, unknown> | null {
    try {
      const saved = JSON.parse(fs.readFileSync(path.join(this.#o.folder, name), 'utf8')) as Record<string, unknown> | null;
      return saved?.version === VERSIONS[name] ? saved : null;
    } catch {
      return null;
    }
  }
  #write(name: string, data: object) {
    const file = path.join(this.#o.folder, name);
    try {
      fs.mkdirSync(this.#o.folder, { recursive: true });
      fs.writeFileSync(`${file}.yeni`, JSON.stringify({ version: VERSIONS[name], ...data }));
      fs.renameSync(`${file}.yeni`, file);
    } catch (error) {
      this.#o.log?.('ekip önbelleği', error);
    }
  }
  #drop() {
    for (const name of [ISSUES, FACES, SAID]) {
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
/** Okumanın sonraki okumaya yarayan parçaları. */
type Reads = Pick<Held, 'base' | 'finished' | 'closed' | 'people' | 'newest' | 'whole' | 'said'>;
const nothing = (): Reads => ({ base: [], finished: [], closed: [], people: [], newest: 0, whole: 0, said: {} });
const isSaid = (x: unknown): x is Held['said'] => typeof x === 'object' && x !== null && Object.values(x).every((s: Partial<Said> | null) => typeof s?.mark === 'string' && Array.isArray(s.handles));
const isReads = (x: unknown): x is Omit<Reads, 'said'> => {
  const r = x as Partial<Reads> | null | undefined;
  return [r?.base, r?.finished, r?.closed, r?.people].every(Array.isArray) && typeof r?.newest === 'number' && typeof r.whole === 'number';
};
/** Yerel saat bu iki saatin arasında mı? */
const within = (t: number, [from, to]: readonly [number, number]) => { const hour = new Date(t).getHours(); return hour >= from && hour < to; };
const keyOf = ({ url, project }: Pick<Held, 'url' | 'project'>, me: RawPerson | null) => `${url}/${project}#${me?.id ?? '?'}`;
const newestOf = (issues: RawTeamIssue[], before: number) => issues.reduce((n, i) => Math.max(n, Date.parse(i.updated_at ?? '') || 0), before);
const facesOf = (held: Held | null): Record<number, string> =>
  Object.fromEntries(Object.entries(held?.faces ?? {}).flatMap(([id, { data }]) => (data ? [[id, data]] : [])));
