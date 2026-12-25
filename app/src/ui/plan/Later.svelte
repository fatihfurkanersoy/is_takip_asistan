<script lang="ts">
  // Haftanın seçili gün dışındaki günleri. Yarının toplantısı bugünden görünür, toplantısı olmayan gün de yazar.
  import { otherDays } from '../../core/calendar.ts';
  import { addDays, clock, dayName, fmtShort, type Day } from '../../core/dates.ts';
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
      <div class="laterday">
        <button type="button" title="O güne geç" onclick={() => a.pick(day)}>{nameOfDay(day)} · {fmtShort(day)}</button>
        <div>
          {#each meetings as m (m.id)}
            <button
              type="button" class="laterrow" style:--pc={colorOf(m.projectId)} aria-label={spoken(m)} title={[m.title, m.projectId && nameOf(m.projectId), m.place].filter(Boolean).join(' · ')}
              onclick={() => a.show({ type: 'meeting', id: m.id, day })} oncontextmenu={(e) => openMenu(e, m.title, meetingMenu(m, day))}>
              <span class="time">{clock(m.start)}</span><b>{m.title}</b>{#if m.place}<span class="where">{m.place}</span>{/if}
            </button>
          {:else}<span class="none">Toplantı yok</span>{/each}
        </div>
      </div>
    {/each}
  </div>
{/if}
