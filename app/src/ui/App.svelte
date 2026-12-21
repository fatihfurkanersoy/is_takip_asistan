<script lang="ts">
  import { a } from './lib/app.svelte.ts';
  import Mast from './parts/Mast.svelte';
  import Menu from './parts/Menu.svelte';
  import Notice from './parts/Notice.svelte';
  import Today from './plan/Today.svelte';
  let scroller = $state<HTMLElement>();
  $effect(() => {
    void [a.nav, a.projectId, a.zoom];
    scroller?.scrollTo(0, 0);
  });
</script>

<div class="iz" style:--hi={a.settings.accent}>
  {#if a.ready}
    <div class="shell">
      <Mast />
      <main class="scroll" bind:this={scroller}>
        <div class="page">
          {#if a.nav === 'today'}<Today />{/if}
        </div>
      </main>
    </div>
    <Notice />
    <Menu />
  {/if}
</div>
