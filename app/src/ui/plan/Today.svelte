<script lang="ts">
  // Solda hafta ve proje kartları, sağda ajanda ve GitLab işleri. Geniş ekranda iki sütun altta aynı hizada biter, dar pencerede alt alta gelir.
  import { a } from '../lib/app.svelte.ts';
  import Agenda from './Agenda.svelte';
  import Focus from './Focus.svelte';
  import MyIssues from './MyIssues.svelte';
  import Recent from './Recent.svelte';
  import Switcher from './Switcher.svelte';
  import Week from './Week.svelte';
  import Welcome from './Welcome.svelte';
  const zoomed = $derived(a.zoom ? a.focus : undefined);
</script>

{#if a.blank}<Welcome />{/if}
<div class="two weekview">
  <div class="stack">
    {#if zoomed}<Focus task={zoomed} />{:else}<Week />{/if}
    {#if a.settings.recent}<Recent />{/if}
  </div>
  <!-- Boyunu soldaki sütun belirler: az toplantıda kalan yer GitLab işlerinindir. -->
  <div class="stack side"><div class="sidein"><Agenda />{#if zoomed}<Switcher />{/if}<MyIssues /></div></div>
</div>
