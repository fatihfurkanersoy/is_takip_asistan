<script lang="ts">
  // GitLab’dan ve yapay zekâdan gelen öneriler. Kullanıcı ekleyene kadar görev değildir. Topluca gizlenebilir, geçilenler de silinmez.
  import type { Offers } from '../../core/plan.ts';
  import { a } from '../lib/app.svelte.ts';
  import Icon from '../parts/Icon.svelte';
  import Offer from './Offer.svelte';
  let { offers }: { offers: Offers } = $props();
  /** En son değişen üçü görünür, kalanı ve eskiler istenince açılır. */
  const SHOWN = 3;
  const { fresh, old, skipped } = $derived(offers);
  const on = $derived(a.settings.offers);
</script>

<div class="group" data-group="offers" role="group" aria-label="Öneriler">
  <div class="pair grouphead">
    <h3>Öneriler<span class="count">{fresh.length || old.length}</span></h3><i class="rule"></i>
    <button
      type="button" class="link clear" aria-label={on ? 'Önerileri gizle' : 'Önerileri göster'} title={on ? 'Hepsini gizle, hiçbiri silinmez' : 'Önerileri yeniden göster'}
      onclick={() => a.set({ offers: !on })}>{on ? 'Gizle' : 'Göster'}</button>
  </div>
  {#if on}
    {#each a.allOffers ? fresh : fresh.slice(0, SHOWN) as offer (offer.id)}<Offer {offer} />{/each}
    {#if fresh.length > SHOWN || old.length || skipped.length}
      <div class="morelines">
        {#if fresh.length > SHOWN}
          <button type="button" class="link" aria-expanded={a.allOffers} onclick={() => (a.allOffers = !a.allOffers)}>
            {a.allOffers ? 'Daha az öneri' : `${fresh.length - SHOWN} öneri daha`} <Icon name={a.allOffers ? 'down' : 'right'} />
          </button>
        {/if}
        {#if old.length}
          <button type="button" class="link" title="30 günden uzun süredir değişmeyen işler" aria-expanded={a.oldOffers} onclick={() => (a.oldOffers = !a.oldOffers)}>
            {old.length} eski öneri <Icon name={a.oldOffers ? 'down' : 'right'} />
          </button>
        {/if}
        {#if skipped.length}
          <button type="button" class="link" title="Geçtiğin öneriler burada bekler" aria-expanded={a.skippedOffers} onclick={() => (a.skippedOffers = !a.skippedOffers)}>
            {skipped.length} geçilen öneri <Icon name={a.skippedOffers ? 'down' : 'right'} />
          </button>
        {/if}
      </div>
    {/if}
    {#if a.oldOffers}{#each old as offer (offer.id)}<Offer {offer} />{/each}{/if}
    {#if a.skippedOffers}{#each skipped as offer (offer.id)}<Offer {offer} />{/each}{/if}
  {/if}
</div>
