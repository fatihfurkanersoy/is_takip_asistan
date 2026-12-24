<script lang="ts">
  import { addDays, fmtDay, monthDays, monthName, monthOf, weekOf, yearOf } from '../../core/dates.ts';
  import { dueBetween } from '../../core/plan.ts';
  import { a, colorOf } from '../lib/app.svelte.ts';
  import Arrows from '../parts/Arrows.svelte';
  import Days from '../parts/Days.svelte';
  import Icon from '../parts/Icon.svelte';
  import Schedule from '../parts/Schedule.svelte';
  import MonthGrid from './MonthGrid.svelte';
  import WeekGrid from './WeekGrid.svelte';

  const first = $derived(weekOf(a.day));
  const now = $derived(a.month ? monthOf(a.day) === monthOf(a.today) && yearOf(a.day) === yearOf(a.today) : first === weekOf(a.today));
  /** Ay görünümünde sonraki ayın teslimleri de altta durur, seçili ayda teslim olmasa da görünür. */
  const deadlines = $derived([
    { of: `${now ? 'Bu' : 'Seçili'} ${a.month ? 'ayın' : 'haftanın'}`, tasks: a.month ? dueBetween(a.state, ...monthDays(a.day)) : dueBetween(a.state, first, addDays(first, 6)) },
    { of: 'Gelecek ayın', tasks: a.month ? dueBetween(a.state, ...monthDays(a.day, 1)) : [] },
  ].filter((x) => x.tasks.length));
</script>

<div class="pair wrap">
  <h1>Takvim</h1>
  <button type="button" class="ghost" onclick={() => a.add('meeting')}><Icon name="plus" />Toplantı ekle</button>
</div>
<div class="panel spaced">
  <div class="pair wrap">
    <h2>{a.month ? `${monthName(a.day)} ${yearOf(a.day)}` : `${fmtDay(first)} – ${fmtDay(addDays(first, 6))}`}</h2>
    <div class="row">
      <div class="row views" role="group" aria-label="Görünüm">
        <button type="button" class="mini" aria-pressed={!a.month} onclick={() => (a.month = false)}>Hafta</button>
        <button type="button" class="mini" aria-pressed={a.month} onclick={() => (a.month = true)}>Ay</button>
      </div>
      <Arrows month={a.month} />
    </div>
  </div>
  {#if a.month}
    <MonthGrid />
  {:else}
    <WeekGrid />
    <div class="alternates"><Days /><Schedule full /></div>
  {/if}
</div>
{#each deadlines as { of, tasks } (of)}
  <div class="panel spaced">
    <h2>{of} teslimleri</h2>
    <div>
      {#each tasks as t (t.id)}
        <button
          type="button" class="entry" style:--pc={colorOf(t.projectId)} onclick={() => (t.projectId ? a.go('projects', t.projectId) : a.reveal('task', t.id))}>
          <i class="dot"></i><span class="flex ell">{t.title}</span><span class={['time', { warn: t.due! <= a.today }]}>{fmtDay(t.due!)}</span><Icon name="right" />
        </button>
      {/each}
    </div>
  </div>
{/each}
