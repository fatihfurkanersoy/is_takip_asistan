<script lang="ts">
  // Haftanın seçili gün dışındaki toplantıları. Yarının toplantısı bugünden görünür.
  import { otherDays } from '../../core/calendar.ts';
  import { addDays, clock, dayName, fmtDay, type Day } from '../../core/dates.ts';
  import { a, colorOf, nameOf } from '../lib/app.svelte.ts';
  import { meetingMenu, openMenu } from '../lib/menus.ts';
  import { spoken } from '../lib/options.ts';
  const days = $derived(otherDays(a.state, a.day, a.today));
  const nameOfDay = (day: Day) => (day === a.today ? 'Bugün' : day === addDays(a.today, 1) ? 'Yarın' : dayName(day));
</script>

{#if days.length}
  <div class="later">
    <h3>Haftanın diğer toplantıları</h3>
    {#each days as { day, meetings } (day)}
      <button type="button" class="laterday" title="O güne geç" onclick={() => a.pick(day)}><b>{nameOfDay(day)}</b> {fmtDay(day)}</button>
      {#each meetings as m (m.id)}
        <button
          type="button" class="laterrow" style:--pc={colorOf(m.projectId)} aria-label={spoken(m)} onclick={() => a.show({ type: 'meeting', id: m.id, day })}
          oncontextmenu={(e) => openMenu(e, m.title, meetingMenu(m, day))}>
          <span class="time">{clock(m.start)}</span> <span class="ell">{m.title}</span> <span class="ell where">{[m.projectId && nameOf(m.projectId), m.place].filter(Boolean).join(' · ')}</span>
        </button>
      {/each}
    {/each}
  </div>
{/if}
