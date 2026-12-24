<script lang="ts">
  // Seçili kaydın GitLab işi: önerilen iş, elle arama ya da yeni iş taslağı. Bağı yalnız kullanıcı kurar, değiştirir ve kaldırır.
  // Bağlamak süreye, güne ve “GitLab’a girdim” kutusuna dokunmaz.
  import { tick, untrack } from 'svelte';
  import { LIMITS } from '../../core/assist-limits.ts';
  import { fmtDay } from '../../core/dates.ts';
  import { normalText, TIE_NAMES, type PoolIssue } from '../../core/match.ts';
  import type { Id, WorkEntry } from '../../core/model.ts';
  import { sameWorks, shortSpan } from '../../core/work.ts';
  import { Adviser, hasProject, openBlankForm, peopleOf, settle, titleOf } from '../lib/advice.svelte.ts';
  import { a } from '../lib/app.svelte.ts';
  import { api } from '../lib/bridge.ts';
  import { openLink } from '../lib/menus.ts';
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
  /** Aynı işin birlikte bağlanacak başka günleri. Her biri ayrıca seçilir, süreleri ayrı kalır. */
  let also = $state<Id[]>([]);
  const others = $derived(sameWorks(a.state, entry));

  const advice = $derived(adviser.advice), waiting = $derived(pausing || adviser.busy);
  const issue = $derived(picked ?? (linked ? null : (advice?.issue ?? null))), near = $derived(advice?.near ?? []);
  const why = $derived(
    !hasProject() ? 'GitLab projesi bağlı değil. İşin bağlantısını yapıştırabilirsin.'
    : resting || !advice ? 'Numarasını ya da adını yazarak ara.'
    : advice.problem ? `${advice.problem} Elle arayabilirsin.`
    : near.length ? 'Birden çok iş yakın görünüyor. Hangisi olduğunu sen seç.'
    : 'Bilinen işler arasında güçlü bir eşleşme bulunamadı.');

  function ask() {
    resting = pausing = false;
    picked = null;
    void adviser.ask({ place: 'review', text: entry.title, projectId: entry.projectId, want: 'issue', asked: true });
  }
  function stop() {
    adviser.cancel();
    resting = true;
  }
  // Bağlı kayıt için sorulmaz. Kayıt değişince, bağlanınca ve panel kapanınca süren istek kesilir.
  let first = true;
  $effect(() => {
    void [basis, adviser.ground];
    if (linked || !hasProject() || untrack(() => resting)) return;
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
    void api.findIssues(url, false).then(({ issues: [found] }) => { if (here && found?.iid === iid) known = found!; }, () => {});
    return () => { here = false; };
  });
  const about = (i: PoolIssue) => [a.project(i.projectId)?.name, peopleOf(i)].filter(Boolean).join(' · ');

  async function link(to: PoolIssue) {
    // Bağlanınca ekrandaki öneri düşer, kimliği önceden alınır.
    const days = others.filter((o) => also.includes(o.id)).map((o) => o.id), { id } = entry, from = advice && [...(advice.issue ? [advice.issue] : []), ...near].includes(to) ? advice.id : null;
    if (!(await a.run({ type: 'work.link', ids: [id, ...days], link: to.link }))) return;
    settle(from, 'linked', id);
    picked = null;
    changing = false;
    [query, also] = ['', []];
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
{#snippet search(divided: boolean)}
  <div class={{ divided }}>
    <IssueSearch bind:text={query} label="GitLab işi ara" placeholder="Issue ara veya bağlantı yapıştır" recent={!divided} {near} onpick={pick} />
  </div>
{/snippet}
{#snippet seeIt(url: string)}<button type="button" class="link" onclick={() => openLink(url)}>GitLab’da gör<Icon name="out" /></button>{/snippet}

<div class="reviewpane" {hidden} bind:this={pane}>
  {#if entry.link && !picked}
    {@render head(known ?? { iid: entry.link.iid, title: '', link: entry.link, labels: [], tie: 'linked', people: [], done: false, at: 0, projectId: null }, 'Kayıt bağlı')}
    <div class="row wrap reviewacts">
      {@render seeIt(entry.link.url)}
      <button type="button" class="link" aria-expanded={changing} onclick={() => (changing = !changing)}>Değiştir</button>
      <button type="button" class="link" onclick={unlink}>Bağı kaldır</button>
    </div>
    {#if changing}{@render search(true)}{/if}
  {:else if issue}
    {@render head(issue, issue.done ? 'Kapalı' : issue.title ? TIE_NAMES[issue.tie] : '')}
    {#if others.length}
      <div class="alsorows" role="group" aria-label="Aynı işin öbür günleri">
        {#each others as o (o.id)}
          <label class="pickrow">
            <input type="checkbox" value={o.id} bind:group={also}>
            <span class="pickname">{fmtDay(o.day)} kaydını da bağla<span class="small muted">{o.minutes === null ? 'Süresiz' : shortSpan(o.minutes)} · {normalText(o.title) === normalText(entry.title) ? 'Aynı çalışma' : o.title}</span></span>
          </label>
        {/each}
      </div>
    {/if}
    {#if entry.link}<p class="reviewabout">Şu an #{entry.link.iid} bağlı, basınca yerine bu geçer.</p>{/if}
    <div class="row wrap reviewacts">
      <button type="button" class="solid" onclick={() => link(issue)}><Icon name="link" />Bağla</button>
      {@render seeIt(issue.link.url)}
      {#if picked}<button type="button" class="link" onclick={() => (picked = null)}>Vazgeç</button>{/if}
    </div>
    {@render search(true)}
  {:else if advice?.draft && !resting}
    <Draft {adviser} place="review" text={entry.title} projectId={entry.projectId} onlink={link} />
    {@render search(true)}
  {:else}
    <h3>GitLab işi seç</h3>
    <div class="reviewwhy" role="status">
      {#if waiting}<span>Öneri aranıyor…</span><button type="button" class="link" onclick={stop}><Icon name="x" />İptal et</button>{:else}{why}{/if}
    </div>
    {@render search(false)}
    {#if hasProject()}
      <div class="row wrap reviewacts">
        {#if !waiting}<button type="button" class="link" onclick={ask}><Icon name="refresh" />{advice ? 'Yeniden dene' : 'Öneri iste'}</button>{/if}
        <button type="button" class="link" onclick={openBlankForm}>Yeni issue aç<Icon name="out" /></button>
      </div>
    {/if}
  {/if}
</div>
