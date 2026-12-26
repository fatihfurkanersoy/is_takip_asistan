<script lang="ts">
  // Seçili kaydın GitLab işi: önerilen iş, elle arama ya da yeni iş taslağı. Bağı yalnız kullanıcı kurar, değiştirir ve kaldırır.
  // Bağlamak süreye, güne ve “GitLab’a girdim” kutusuna dokunmaz. Aynı işe benzeyen öbür kayıtlar işaretli gelir, kullanıcı yanlış geleni çıkarır.
  import { tick, untrack } from 'svelte';
  import { LIMITS } from '../../core/assist-limits.ts';
  import { fmtDay } from '../../core/dates.ts';
  import { bareIssue, DONE_NAMES, TIE_NAMES, type PoolIssue } from '../../core/match.ts';
  import type { Id, WorkEntry } from '../../core/model.ts';
  import { markOf, sameWorks, shortSpan } from '../../core/work.ts';
  import { Adviser, drafts, hasProject, openBlankForm, opened, peopleOf, settle, titleOf, whyOf } from '../lib/advice.svelte.ts';
  import { a } from '../lib/app.svelte.ts';
  import { api } from '../lib/bridge.ts';
  import { openLink } from '../lib/menus.ts';
  import { times } from '../lib/times.svelte.ts';
  import Icon from '../parts/Icon.svelte';
  import IssueSearch from '../parts/IssueSearch.svelte';
  import Draft from './Draft.svelte';
  let { entry, basis, wait, hidden, onlinked }: {
    entry: WorkEntry;
    /** Önerinin sorulduğu metin. Değişince önceki öneri geçersizdir. */
    basis: string;
    wait: number; hidden: boolean; onlinked: () => void;
  } = $props();

  const adviser = new Adviser();
  const linked = $derived(!!entry.link);
  /** Elle seçilen iş önerinin önüne geçer. */
  let picked = $state.raw<PoolIssue | null>(null);
  let query = $state(''), changing = $state(false);
  /** İstekten önceki kısa bekleyiş. */
  let pausing = $state(false);
  /** Kullanıcı bağı kaldırdı ya da incelemeyi bıraktı: kendiliğinden yeniden sorulmaz. */
  let resting = $state(false);
  /** Bu kayıtla birlikte seçilmiş hâlde açılan formun issue’su. */
  const mine = $derived(!!opened.issue && opened.ids.includes(entry.id));
  /** Birlikte bağlanabilecek öbür kayıtlar: GitLab’a girilmemiş, aynı işe benzeyenler ve aynı çalışmanın başka günleri. Süreleri ayrı kalır. */
  const others = $derived([...new Set([...adviser.mates, ...(mine ? opened.ids : []), ...sameWorks(a.state, entry).map((e) => e.id)])].flatMap((id) => { const e = a.state.workEntries[id]; return e && !e.link && e.id !== entry.id ? [e] : []; }));
  /** Süresi GitLab’a girilmemiş kayıt. Bağlanmadan tiklenen de girilmemiştir. */
  const isOut = (e: WorkEntry) => markOf(e) === 'open' || times.isLoose(e);
  /** Kullanıcının değiştirdiği işaretler. Dokunulmayan kayıt, GitLab’a girilmediyse işaretlidir. */
  let marks = $state<Record<Id, boolean>>({});
  const also = $derived(others.filter((e) => marks[e.id] ?? (mine ? opened.ids.includes(e.id) : isOut(e))).map((e) => e.id));

  const advice = $derived(adviser.advice), waiting = $derived(pausing || adviser.busy);
  const issue = $derived(picked ?? (linked ? null : (advice?.issue ?? null)));
  /** Kaydın adıyla GitLab’da yapılan arama: süren, bulunanlar ya da neden aranamadığı. */
  let further = $state.raw<{ busy: boolean; issues: PoolIssue[]; problem: string | null } | null>(null);
  const near = $derived(advice?.near.length ? advice.near : (further?.issues ?? []));
  const furtherNote = $derived(!further ? '' : further.busy ? 'GitLab’da aranıyor…' : further.problem ? `${further.problem} Elle arayabilirsin.`
    : further.issues.length > 1 ? 'GitLab’da adı yakın işler bulundu. Hangisi olduğunu sen seç.' : further.issues.length ? 'GitLab’da adı yakın bir iş bulundu.' : 'GitLab’da eski ve kapalı işlerde de bulunamadı.');
  const why = $derived(
    !hasProject() ? 'GitLab projesi bağlı değil. İşin bağlantısını yapıştırabilirsin.'
    : further?.problem || (further && advice && !advice.near.length && !advice.problem && !resting) ? furtherNote
    : resting || !advice ? 'Numarasını ya da adını yazarak ara.' : whyOf(advice));
  /** Panelde ne görünüyor? Arama alanı hepsinde aynı kalır: yanıt gelince yazılan ve imleç gitmez. */
  const stage = $derived(entry.link && !picked ? 'linked' : issue ? 'issue' : advice?.draft && !resting ? 'draft' : 'pick');

  let draft = $state<Draft>();
  /** Elde olmayan eski ve kapalı işler, kaydın adıyla GitLab’da bir kez aranır. Bulunanlar bilinen işlere katılır, öneri onlarla yeniden istenir. Taslak açıksa yazılan başlık durur. */
  async function lookFurther() {
    further = { busy: true, issues: [], problem: null };
    const { issues, problem } = await api.findIssues(entry.title, 'server').catch((error: Error) => ({ issues: [], problem: error.message }));
    further = { busy: false, issues, problem };
    if (problem || stage === 'linked') return;
    if (stage === 'draft') void draft?.recheck();
    else ask();
  }
  function ask() {
    resting = pausing = false;
    picked = null;
    void adviser.ask({ place: 'review', text: entry.title, projectId: entry.projectId, want: 'issue', asked: true, record: entry.id });
  }
  /** Uyan iş olsa da yenisi istenebilir. Taslak, seçili kayıtların hepsi için hazırlanır. */
  function fresh() {
    if (!drafts()) return openBlankForm();
    resting = pausing = false;
    picked = null;
    void adviser.ask({ place: 'review', text: entry.title, projectId: entry.projectId, want: 'draft', asked: true, with: also });
  }
  // Tarayıcıdan dönünce açılan issue bağlanmaya hazır gelir. Basılmadan hiçbir kayıt bağlanmaz.
  $effect(() => {
    if (mine && !untrack(() => linked)) picked = opened.issue;
  });
  function stop() {
    adviser.cancel();
    resting = true;
  }
  // Bağlı kayıt için sorulmaz. Kayıt değişince, bağlanınca ve panel kapanınca süren istek kesilir.
  let first = true;
  $effect(() => {
    void [basis, adviser.ground];
    further = null;
    marks = {};
    if (linked || !hasProject() || untrack(() => resting || mine)) return;
    const timer = setTimeout(ask, untrack(() => (first ? wait : LIMITS.quiet)));
    first = false;
    pausing = true;
    return () => {
      clearTimeout(timer);
      pausing = false;
      adviser.drop(true);
    };
  });

  /** Bağlı işin adı. Bilinmiyorsa numarası ve projesi yeter. */
  let known = $state.raw<PoolIssue | null>(null);
  $effect(() => {
    const { url, iid } = entry.link ?? {};
    known = null;
    if (!url) return;
    let here = true;
    void api.findIssues(url, 'local').then(({ issues: [found] }) => { if (here && found?.iid === iid) known = found!; }, () => {});
    return () => { here = false; };
  });
  const about = (i: PoolIssue) => [a.project(i.projectId)?.name, peopleOf(i)].filter(Boolean).join(' · ');

  async function link(to: PoolIssue) {
    // Bağlanınca ekrandaki öneri düşer, kimliği önceden alınır.
    const days = [...also], { id } = entry, from = advice && [...(advice.issue ? [advice.issue] : []), ...near].includes(to) ? advice.id : null;
    const all = [entry, ...others.filter((e) => days.includes(e.id))];
    if (!(await a.run({ type: 'work.link', ids: [id, ...days], link: to.link, unmark: times.unsent(all, to.link) }))) return;
    settle(from, 'linked', id);
    if (mine) opened.wait([]);
    picked = null;
    changing = false;
    [query, marks] = ['', {}];
    onlinked();
  }
  async function unlink() {
    resting = true;
    if (await a.run({ type: 'work.link', ids: [entry.id], link: null })) changing = false;
  }
  let pane: HTMLElement;
  /** Elle seçilen iş yukarı gelir, bağlamak için bir tuş yeter. */
  function pick(to: PoolIssue) {
    picked = to;
    query = '';
    void tick().then(() => pane.querySelector<HTMLElement>('.solid')?.focus());
  }
</script>

{#snippet head(i: PoolIssue, state: string)}
  <p class="reviewline"><Icon name="git" />#{i.iid}{#if state}<span>· {state}</span>{/if}</p>
  <h3>{titleOf(i)}</h3>
  {#if about(i)}<p class="reviewabout">{about(i)}</p>{/if}
{/snippet}
{#snippet seeIt(url: string)}<button type="button" class="link" onclick={() => openLink(url)}>GitLab’da gör<Icon name="out" /></button>{/snippet}

{#snippet together()}
  {#if others.length}
    <div class="alsorows" role="group" aria-label="Aynı işe benzeyenler">
      <p class="small muted">Aynı işe benzeyenler</p>
      {#each others as o (o.id)}
        <label class="pickrow">
          <input type="checkbox" checked={also.includes(o.id)} onchange={(e) => (marks[o.id] = e.currentTarget.checked)}>
          <span class="pickname">{o.title}<span class="small muted">{[fmtDay(o.day), o.minutes === null ? 'Süresiz' : shortSpan(o.minutes), a.project(o.projectId)?.name, isOut(o) ? '' : 'GitLab’a girilmiş'].filter(Boolean).join(' · ')}</span></span>
        </label>
      {/each}
    </div>
  {/if}
{/snippet}

<div class="reviewpane" {hidden} bind:this={pane}>
  {#if stage === 'linked' && entry.link}
    {@render head(known ?? bareIssue(entry.link, 'linked'), 'Kayıt bağlı')}
    <div class="row wrap reviewacts">
      {@render seeIt(entry.link.url)}
      <button type="button" class="link" aria-expanded={changing} onclick={() => (changing = !changing)}>Değiştir</button>
      <button type="button" class="link" onclick={unlink}>Bağı kaldır</button>
    </div>
  {:else if issue}
    {@render head(issue, mine && issue === opened.issue ? 'Yeni açıldı' : issue.done ? DONE_NAMES[issue.done] : issue.title ? TIE_NAMES[issue.tie] : '')}
    {@render together()}
    {#if entry.link}<p class="reviewabout">Şu an #{entry.link.iid} bağlı, basınca yerine bu geçer.</p>{/if}
    <div class="row wrap reviewacts">
      <button type="button" class="solid" onclick={() => link(issue)}><Icon name="link" />{also.length ? `${also.length + 1} kaydı bağla` : 'Bağla'}</button>
      {@render seeIt(issue.link.url)}
      {#if picked}<button type="button" class="link" onclick={() => (picked = null)}>Vazgeç</button>
      {:else if drafts()}<button type="button" class="link" onclick={fresh}>Yeni issue aç</button>{/if}
    </div>
  {:else if stage === 'draft'}
    <Draft bind:this={draft} {adviser} place="review" text={entry.title} projectId={entry.projectId} mates={also} onlink={link} onopened={() => opened.wait([entry.id, ...also])}>
      {@render together()}
    </Draft>
  {:else}
    <h3>GitLab işi seç</h3>
    <div class="reviewwhy" role="status">
      <span>{further?.busy ? furtherNote : waiting ? 'Öneri aranıyor…' : why}</span>
      {#if waiting || adviser.late}<button type="button" class="link" onclick={stop}><Icon name="x" />İptal et</button>{/if}
    </div>
  {/if}
  {#if stage !== 'linked' || changing}
    <div class={{ divided: stage !== 'pick' }}>
      <IssueSearch bind:text={query} label="GitLab işi ara" placeholder="Issue ara veya bağlantı yapıştır" recent={stage === 'pick'} {near} onpick={pick} />
    </div>
  {/if}
  {#if (stage === 'pick' || stage === 'draft') && hasProject()}
    <div class="row wrap reviewacts">
      {#if stage === 'draft' && further}<span class="small muted" role="status">{furtherNote}</span>{/if}
      {#if stage === 'pick' && !waiting && !adviser.late}<button type="button" class="link" onclick={ask}><Icon name="refresh" />{advice ? 'Yeniden dene' : 'Öneri iste'}</button>{/if}
      {#if !further && !waiting && !query.trim()}<button type="button" class="link" title="Kapanmış ve eski işler bu adla GitLab’da aranır" onclick={lookFurther}><Icon name="search" />Eski işlerde de ara</button>{/if}
      {#if stage === 'pick'}<button type="button" class="link" onclick={fresh}>Yeni issue aç{#if !drafts()}<Icon name="out" />{/if}</button>{/if}
    </div>
  {/if}
</div>
