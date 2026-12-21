<script lang="ts">
  import { addDays, weekOf } from '../../core/dates.ts';
  import { a } from '../lib/app.svelte.ts';
  import { drag } from '../lib/drag.svelte.ts';
  import Icon from './Icon.svelte';
  const moveTo = (n: number) => (id: string) => a.run({ type: 'task.plan', id, week: addDays(weekOf(a.day), n) });
</script>

<div class="arrows">
  {#if a.picked}<button type="button" class="mini" onclick={() => (a.picked = null)}>Bugün</button>{/if}
  <button type="button" class={['icon', { over: drag.over === 'prev' }]} aria-label="Önceki hafta" title="Önceki hafta" onclick={() => a.shiftDay(-7)} {...drag.zone('prev', moveTo(-7))}><Icon name="left" /></button>
  <button type="button" class={['icon', { over: drag.over === 'next' }]} aria-label="Sonraki hafta" title="Sonraki hafta" onclick={() => a.shiftDay(7)} {...drag.zone('next', moveTo(7))}><Icon name="right" /></button>
</div>
