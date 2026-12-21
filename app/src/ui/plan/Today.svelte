<script lang="ts">
  import { a } from '../lib/app.svelte.ts';
  import Agenda from './Agenda.svelte';
  import Focus from './Focus.svelte';
  import Recent from './Recent.svelte';
  import Switcher from './Switcher.svelte';
  import Week from './Week.svelte';
  const zoomed = $derived(a.zoom ? a.focus : undefined);
</script>

<div class="two weekview">
  {#if zoomed}<Focus task={zoomed} />{:else}<Week />{/if}
  <div class="stack"><Agenda />{#if zoomed}<Switcher />{/if}</div>
</div>
{#if a.settings.recent}<Recent />{/if}
