<script lang="ts">
  // Ayın ızgarası. Güne basmak yalnız günü seçer, ay yerinde kalır. Günün bütün kayıtları alttaki paneldedir.
  import { meetingsBetween, monthGrid, share } from '../../core/calendar.ts';
  import { clock, dateOf, DAYS_SHORT, dayName, fmtDay, monthDays, monthOf } from '../../core/dates.ts';
  import { a } from '../lib/app.svelte.ts';
  import { meetingMenu, openMenu } from '../lib/menus.ts';
  import { mine } from '../lib/mine.svelte.ts';
  import { spoken } from '../lib/options.ts';
  import Icon from '../parts/Icon.svelte';
  import Bar from './Bar.svelte';
  import DueBar from './DueBar.svelte';

  /** Pikseller: gün adlarının satırı, hücrede numaranın satırı ve arasındaki boşlukla bir şerit. */
  const NAMES = 27, HEAD = 20, PITCH = 19.5;
  const days = $derived(monthGrid(a.day)), weeks = $derived(days.length / 7);
  let tall = $state(0);
  /** Hücreye sığan şerit. En küçük hücrede de bir toplantı ile bir teslim yan yana durur. */
  const room = $derived(Math.max(2, Math.floor(((tall - NAMES) / weeks - HEAD) / PITCH)));
  const cells = $derived.by(() => {
    const [from, to] = monthDays(a.day);
    const meetings = Map.groupBy(meetingsBetween(a.state, from, to), (m) => m.day), dues = Map.groupBy(mine.between(from, to), (d) => d.day);
    return days.map((day) => {
      const list = meetings.get(day) ?? [], ends = dues.get(day) ?? [], [m, d] = share(list.length, ends.length, room);
      return { day, meetings: list.slice(0, m), dues: ends.slice(0, d), moreMeetings: list.length - m, moreDues: ends.length - d };
    });
  });
</script>

<div class="month" style:--weeks={weeks} bind:clientHeight={tall}>
  {#each DAYS_SHORT as name (name)}<span class="monthhead">{name}</span>{/each}
  {#each cells as { day, meetings, dues, moreMeetings, moreDues } (day)}
    {#if monthOf(day) !== monthOf(a.day)}<div class="monthday out"></div>
    {:else}
      <div class={['monthday', { on: a.day === day }]}>
        <button
          type="button" class={['daynum', { now: day === a.today }]} aria-label="{fmtDay(day)} {dayName(day)}" aria-current={day === a.today ? 'date' : undefined} aria-pressed={a.day === day}
          onclick={() => a.pick(day)}>{dateOf(day)}</button>
        <button type="button" class="icon addin" title="Toplantı ekle" aria-label="{fmtDay(day)} toplantı ekle" onclick={() => a.add('meeting', { day })}><Icon name="plus" /></button>
        {#each meetings as m, j (m.id)}
          <Bar
            projectId={m.projectId} label={spoken(m)} more={j === meetings.length - 1 ? moreMeetings : 0} rest="{moreMeetings} toplantı daha" onopen={() => a.show({ type: 'meeting', id: m.id, day })}
            onmenu={(e) => openMenu(e, m.title, meetingMenu(m, day))} onmore={() => a.pick(day)}><b>{clock(m.start)}</b> <span>{m.title}</span></Bar>
        {/each}
        {#each dues as d, j (d.id)}<DueBar due={d} more={j === dues.length - 1 ? moreDues : 0} onmore={() => a.pick(day)} />{/each}
      </div>
    {/if}
  {/each}
</div>
