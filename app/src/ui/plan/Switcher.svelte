<script lang="ts">
  import { a, colorOf, headingOf, iconOf, nameOf } from '../lib/app.svelte.ts';
  import Icon from '../parts/Icon.svelte';
  const list = $derived(a.plan.open.filter((t) => t.id !== a.focus?.id));
</script>

<div class="panel otherjobs switcher">
  <div class="pair"><h2>İş değiştir</h2><button type="button" class="link" onclick={() => a.leaveZoom()}>Hafta planı <Icon name="arrow" /></button></div>
  <div class="others">
  {#each list as t (t.id)}
    <button type="button" class="other" style:--pc={colorOf(t.projectId)} aria-label="{nameOf(t.projectId)}, {t.title}" onclick={() => a.open(t.id)}>
      <span class="project-chip"><Icon name={iconOf(t.projectId)} /><span>{nameOf(t.projectId)}</span></span><span class="flex ell">{t.title}{#if headingOf(t)}<span class="under">{headingOf(t)}</span>{/if}</span><Icon name="target" />
    </button>
  {:else}
    <div class="quiet">Başka açık iş yok.</div>
  {/each}
  </div>
</div>
