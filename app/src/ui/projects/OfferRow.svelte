<script lang="ts">
  // Projenin kendi önerisi. Bir başlığa sürüklenir ya da düğmeyle projeye eklenir.
  import type { Suggestion } from '../../core/model.ts';
  import { a } from '../lib/app.svelte.ts';
  import { drag } from '../lib/drag.svelte.ts';
  import { offerMenu, openLink, openMenu } from '../lib/menus.ts';
  import Icon from '../parts/Icon.svelte';
  let { offer }: { offer: Suggestion } = $props();
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
  class={['task solo offer offerrow', { dragged: drag.has(offer.id) }]} title={offer.reason} draggable="true" oncontextmenu={(e) => openMenu(e, offer.title, offerMenu(offer))}
  ondragstart={(e) => drag.start(e, { kind: 'offer', ids: [offer.id], projectId: offer.projectId })} ondragend={drag.end}>
  <span class="offermark"><Icon name={offer.source === 'ai' ? 'spark' : 'git'} /></span>
  {#if offer.link}
    <button type="button" class="namebtn" title="GitLab’da aç" onclick={() => openLink(offer.link!.url)}>{offer.title}</button>
  {:else}
    <span class="flex">{offer.title}</span>
  {/if}
  <button type="button" class="mini" aria-label="Projeye ekle, {offer.title}" onclick={() => a.run({ type: 'suggestion.take', id: offer.id, week: null })}><Icon name="plus" />Projeye ekle</button>
</div>
