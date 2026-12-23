<script lang="ts">
  import { a } from '../lib/app.svelte.ts';
  import Agenda from './Agenda.svelte';
  import DayLog from './DayLog.svelte';
  import Focus from './Focus.svelte';
  import Recent from './Recent.svelte';
  import Switcher from './Switcher.svelte';
  import Week from './Week.svelte';
  import Welcome from './Welcome.svelte';
  const zoomed = $derived(a.zoom ? a.focus : undefined);
</script>

{#if a.blank}<Welcome />{/if}
<div class="two weekview">
  {#if zoomed}<Focus task={zoomed} />{:else}<Week />{/if}
  <div class="stack"><Agenda />{#if a.settings.daylog}<DayLog />{/if}{#if zoomed}<Switcher />{/if}</div>
</div>
{#if a.settings.recent}<Recent />{/if}
