<script lang="ts">
  import { meetingsBetween } from '../../core/calendar.ts';
  import { dateOf, dayName, dayShort, fmtDay, weekDays } from '../../core/dates.ts';
  import { a } from '../lib/app.svelte.ts';
  import { drag } from '../lib/drag.svelte.ts';
  import { land } from '../lib/moves.ts';
  const days = $derived(weekDays(a.day));
  const busy = $derived(new Set(meetingsBetween(a.state, days[0]!, days[6]!).map((m) => m.day)));
</script>

<div class="days">
  {#each days as day (day)}
    <button
      type="button" class={['day', { now: day === a.today, over: drag.over === day }]} aria-label="{fmtDay(day)} {dayName(day)}"
      aria-pressed={a.day === day} onclick={() => a.pick(day)} {...drag.zone(day, (cargo) => land(cargo, { day }))}>
      {dayShort(day)}<b>{dateOf(day)}</b><i class={{ filled: busy.has(day) }}></i>
    </button>
  {/each}
</div>
