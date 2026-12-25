<script lang="ts">
  import { meetingsBetween } from '../../core/calendar.ts';
  import { dateOf, dayName, dayShort, fmtDay, weekDays, type Day } from '../../core/dates.ts';
  import { a } from '../lib/app.svelte.ts';
  import { drag } from '../lib/drag.svelte.ts';
  import { land } from '../lib/moves.ts';
  /** Her toplantı bir nokta. Bundan çoğu sayılamaz, sayı ekran okuyucuya ve üzerine gelene yazılır. */
  const DOTS = 4;
  const days = $derived(weekDays(a.day));
  const busy = $derived(Map.groupBy(meetingsBetween(a.state, days[0]!, days[6]!), (m) => m.day));
  const countOf = (day: Day) => busy.get(day)?.length ?? 0;
</script>

<div class="days">
  {#each days as day (day)}
    <button
      type="button" class={['day', { now: day === a.today, over: drag.over === day }]} aria-label="{fmtDay(day)} {dayName(day)}" title={countOf(day) ? `${countOf(day)} toplantı` : undefined}
      aria-pressed={a.day === day} onclick={() => a.pick(day)} {...drag.zone(day, (cargo) => land(cargo, { day }))}>
      {dayShort(day)}<b>{dateOf(day)}</b><span class="dots">{#each { length: Math.min(countOf(day), DOTS) } as _, i (i)}<i class="filled"></i>{/each}</span>
    </button>
  {/each}
</div>
