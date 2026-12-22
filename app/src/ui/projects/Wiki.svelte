<script module lang="ts">
  import type { WikiPage } from '../../core/wiki.ts';
  /** Son okunan listeler. Projeye dönünce beklemeden görünür, arkada yenilenir. */
  const seen = new Map<string, WikiPage[]>();
</script>

<script lang="ts">
  // Ekibin ortak wiki’si projeye bir adresle bağlanır. Sayfaların yalnız adı okunur, tıklanınca kendi yerinde açılır.
  import type { Project } from '../../core/model.ts';
  import { a } from '../lib/app.svelte.ts';
  import { api } from '../lib/bridge.ts';
  import { openLink } from '../lib/menus.ts';
  import Entry from '../parts/Entry.svelte';
  import Icon from '../parts/Icon.svelte';
  let { project }: { project: Project } = $props();

  const SHOWN = 5;
  const { id, wiki } = $derived(project);
  const connected = $derived(a.settings.gitlab.on && a.status.gitlab.ready);
  let pages = $state.raw<WikiPage[] | null>(null);
  let trouble = $state('');
  let entry = $state(false);
  let all = $state(false);

  $effect(() => {
    const address = wiki;
    pages = (address && seen.get(address)) || null;
    trouble = '';
    entry = all = false;
    if (!address || !connected || a.demo) return;
    let live = true;
    api.wikiPages(address).then(
      (found) => {
        if (found) seen.set(address, found);
        if (live) pages = found;
      },
      (error: Error) => { if (live) trouble = error.message; },
    );
    return () => (live = false);
  });
  const obsidian = $derived(!!wiki?.startsWith('obsidian:'));
  /** Hangi wiki’nin bağlı olduğu: “gitlab.sirket.com/ekip/proje”. */
  const place = $derived(obsidian ? 'Obsidian’daki notlar' : (wiki ?? '').replace(/^https?:\/\//, '').replace(/(\/-)?\/wikis(\/.*)?$/, ''));
  // Kod deposu tam yoluyla yazılıysa onun wiki’si hazır gelir.
  const guess = $derived.by(() => {
    const repo = project.repos.find((r) => r.includes('/'));
    return a.settings.gitlab.url && repo ? `${a.settings.gitlab.url}/${repo}/-/wikis/home` : '';
  });
  const save = async (text: string) => {
    const r = await a.run({ type: 'project.edit', id, wiki: text });
    if (r) entry = false;
    return r;
  };
</script>

<div class="stack remarks">
  <div class="pair">
    <span class="row"><Icon name="book" /> Wiki</span>
    {#if wiki && !entry}
      <span class="row">
        <button type="button" class="icon addin" aria-label="Wiki adresini değiştir" title="Adresi değiştir" onclick={() => (entry = true)}><Icon name="edit" /></button>
        <button type="button" class="link" aria-label="Wiki’yi aç" title={wiki} onclick={() => openLink(wiki)}>Aç <Icon name="out" /></button>
      </span>
    {/if}
  </div>
  {#if entry}
    <Entry hint="Wiki’nin adresini yapıştır" action="Bağla" limit={500} value={wiki ?? guess} oncancel={() => (entry = false)} onsave={save} />
  {:else if wiki}
    {#if pages?.length}
      <div class="pages">
        {#each all ? pages : pages.slice(0, SHOWN) as page (page.url)}
          <button type="button" class="summary linkline" title={page.title} onclick={() => openLink(page.url)}><span class="flex ell">{page.title}</span></button>
        {/each}
        {#if pages.length > SHOWN}
          <button type="button" class="link quietlink" aria-expanded={all} onclick={() => (all = !all)}>{all ? 'Daha az' : `${pages.length - SHOWN} sayfa daha`} <Icon name={all ? 'down' : 'right'} /></button>
        {/if}
      </div>
    {:else}
      <div class="summary muted ell">{place}</div>
    {/if}
    {#if trouble}
      <div class="summary warn">{trouble}</div>
    {:else if !a.settings.gitlab.on && !obsidian}
      <div class="summary muted">Sayfaları da görmek için Ayarlar’dan GitLab’ı bağla.</div>
    {/if}
  {:else}
    <div class="summary muted">Projenin wiki’sini bağla, sayfalarını buradan aç.</div>
    <div class="row"><button type="button" class="ghost" onclick={() => (entry = true)}>Wiki bağla</button></div>
  {/if}
</div>
