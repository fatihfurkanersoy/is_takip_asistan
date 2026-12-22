<script lang="ts">
  import { meetingsBetween, monthGrid } from '../../core/calendar.ts';
  import { clock, dateOf, DAYS_SHORT, dayName, fmtDay, monthOf, type Day } from '../../core/dates.ts';
  import { dueBetween } from '../../core/plan.ts';
  import { a, colorOf } from '../lib/app.svelte.ts';
  import { meetingMenu, openMenu } from '../lib/menus.ts';
  import Icon from '../parts/Icon.svelte';
  const SHOWN = 3;
  const cells = $derived.by(() => {
    const days = monthGrid(a.day), from = days[0]!, to = days.at(-1)!;
    const meetings = Map.groupBy(meetingsBetween(a.state, from, to), (m) => m.day), due = Map.groupBy(dueBetween(a.state, from, to), (t) => t.due!);
    return days.map((day) => ({ day, list: meetings.get(day) ?? [], ends: due.get(day) ?? [] }));
  });
  function open(day: Day) {
    a.pick(day);
    a.month = false;
  }
</script>

<div class="month" style:--weeks={cells.length / 7}>
  {#each DAYS_SHORT as name (name)}<span class="monthhead">{name}</span>{/each}
  {#each cells as { day, list, ends } (day)}
    <div class={['monthday', { out: monthOf(day) !== monthOf(a.day), on: a.day === day }]}>
      <div class="pair">
        <button type="button" class={['daynum', { now: day === a.today }]} aria-label="{fmtDay(day)} {dayName(day)}" aria-current={day === a.today ? 'date' : undefined} onclick={() => open(day)}>{dateOf(day)}</button>
        <button type="button" class="icon addin" aria-label="{fmtDay(day)} toplantı ekle" onclick={() => a.add('meeting', { day })}><Icon name="plus" /></button>
      </div>
      {#each list.slice(0, SHOWN) as m (m.id)}
        <button
          type="button" class="chip" style:--pc={colorOf(m.projectId)} aria-label="{clock(m.start)} {m.title}" title="{clock(m.start)} {m.title}"
          onclick={() => a.show({ type: 'meeting', id: m.id, day })} oncontextmenu={(e) => openMenu(e, m.title, meetingMenu(m, day))}>
          <span>{clock(m.start)}</span> {m.title}
        </button>
      {/each}
      {#if list.length > SHOWN}<button type="button" class="chip more" onclick={() => open(day)}>{list.length - SHOWN} toplantı daha</button>{/if}
      {#each ends.slice(0, 2) as t (t.id)}
        <button type="button" class="chip deadline" title="Son gün: {t.title}" onclick={() => a.reveal('task', t.id)}><Icon name="flag" />{t.title}</button>
      {/each}
    </div>
  {/each}
</div>
