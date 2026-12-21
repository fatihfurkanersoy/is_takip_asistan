<script lang="ts">
  import { addDays, fmtDay, makeDay, monthName, monthOf, weekOf, yearOf, type Day } from '../../core/dates.ts';
  import { dueBetween } from '../../core/plan.ts';
  import { a, colorOf } from '../lib/app.svelte.ts';
  import Arrows from '../parts/Arrows.svelte';
  import Days from '../parts/Days.svelte';
  import Icon from '../parts/Icon.svelte';
  import Schedule from '../parts/Schedule.svelte';
  import MonthGrid from './MonthGrid.svelte';
  import WeekGrid from './WeekGrid.svelte';

  const first = $derived(weekOf(a.day));
  const monthStart = $derived(makeDay(yearOf(a.day), monthOf(a.day), 1));
  const range = $derived.by((): [Day, Day] =>
    a.month ? [monthStart, addDays(makeDay(yearOf(addDays(monthStart, 31)), monthOf(addDays(monthStart, 31)), 1), -1)] : [first, addDays(first, 6)]);
  const deadlines = $derived(dueBetween(a.state, ...range));
  const now = $derived(a.month ? monthOf(a.day) === monthOf(a.today) && yearOf(a.day) === yearOf(a.today) : first === weekOf(a.today));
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
{#if deadlines.length}
  <div class="panel spaced">
    <h2>{now ? 'Bu' : 'Seçili'} {a.month ? 'ayın' : 'haftanın'} teslimleri</h2>
    <div>
      {#each deadlines as t (t.id)}
        <button
          type="button" class="entry" style:--pc={colorOf(t.projectId)} onclick={() => (t.projectId ? a.go('projects', t.projectId) : a.reveal('task', t.id))}>
          <i class="dot"></i><span class="flex ell">{t.title}</span><span class={['time', { warn: t.due! <= a.today }]}>{fmtDay(t.due!)}</span><Icon name="right" />
        </button>
      {/each}
    </div>
  </div>
{/if}
