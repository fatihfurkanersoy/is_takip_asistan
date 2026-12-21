<script lang="ts">
  import { a, colorOf } from '../lib/app.svelte.ts';
  import Icon from '../parts/Icon.svelte';
  const list = $derived(a.plan.open.filter((t) => t.id !== a.focus?.id));
</script>

<div class="panel otherjobs">
  <div class="pair"><h2>İş değiştir</h2><button type="button" class="link" onclick={() => a.leaveZoom()}>Hafta planı <Icon name="arrow" /></button></div>
  {#each list as t (t.id)}
    <button type="button" class="other" style:--pc={colorOf(t.projectId)} onclick={() => a.open(t.id)}>
      <i class="dot"></i><span class="flex ell">{t.title}</span><Icon name="target" />
    </button>
  {:else}
    <div class="quiet">Başka açık iş yok.</div>
  {/each}
</div>
