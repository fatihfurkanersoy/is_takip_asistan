<script lang="ts">
  import { addDays, weekOf } from '../../core/dates.ts';
  import { a } from '../lib/app.svelte.ts';
  import { drag, type Cargo } from '../lib/drag.svelte.ts';
  import { land } from '../lib/moves.ts';
  import Icon from './Icon.svelte';
  let { month = false }: { month?: boolean } = $props();
  const moveTo = (n: number) => (cargo: Cargo) => land(cargo, { week: addDays(weekOf(a.day), n) });
</script>

<div class="arrows">
  {#if a.picked}<button type="button" class="mini" onclick={() => (a.picked = null)}>Bugün</button>{/if}
  {#each [-1, 1] as n (n)}
    <button
      type="button" class={['icon', { over: drag.over === 'hafta' + n }]} aria-label="{n < 0 ? 'Önceki' : 'Sonraki'} {month ? 'ay' : 'hafta'}"
      title="{n < 0 ? 'Önceki' : 'Sonraki'} {month ? 'ay' : 'hafta'}" onclick={() => (month ? a.shiftMonth(n) : a.shiftDay(n * 7))}
      {...drag.zone('hafta' + n, moveTo(n * 7))}><Icon name={n < 0 ? 'left' : 'right'} /></button>
  {/each}
</div>
