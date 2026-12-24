<script lang="ts">
  import { meetingsOn } from '../../core/calendar.ts';
  import { clock, dayName, fmtDay } from '../../core/dates.ts';
  import { a } from '../lib/app.svelte.ts';
  import Event from './Event.svelte';
  import Icon from './Icon.svelte';
  /** `full` takvimin dar görünümüdür: takvime gitmek yerine toplantı ekler. */
  let { full = false }: { full?: boolean } = $props();
  /** Planım’da bu kadar toplantısı olan günde ekleme düğmesi yer kaplamaz. Toplantı sayısını sınırlamaz. */
  const PLENTY = 3;

  const list = $derived(meetingsOn(a.state, a.day));
  const isToday = $derived(a.day === a.today);
  const next = $derived(isToday ? list.findIndex((m) => m.start > a.minutes) : -1);
  /** Saat çizgisi, henüz başlamamış ilk toplantının önünde durur. */
  const line = $derived(!isToday ? -1 : next === -1 ? list.length : next);
  function badge(i: number) {
    const m = list[i]!, left = m.start - a.minutes;
    if (!isToday) return null;
    if (i === next && left <= 60) return `${left} dk`;
    return left <= 0 && left + m.duration > 0 ? 'sürüyor' : null;
  }
</script>

{#snippet now()}<div class="clock">{clock(a.minutes)} <span></span></div>{/snippet}
{#snippet add()}<button type="button" class="ghost" onclick={() => a.add('meeting', { day: a.day })}>Toplantı ekle</button>{/snippet}

<div class="schedule">
  <div class="pair">
    <h3>{isToday ? 'Günün akışı' : `${fmtDay(a.day)} · ${dayName(a.day)}`}</h3>
    {#if full}
      <button type="button" class="link" onclick={() => a.add('meeting', { day: a.day })}><Icon name="plus" />Toplantı</button>
    {:else}
      <button type="button" class="link" onclick={() => a.go('calendar')}>Takvim <Icon name="out" /></button>
    {/if}
  </div>
  {#if line === 0 || (isToday && !list.length)}{@render now()}{/if}
  <div class="slots">
    {#each list as m, i (m.id + m.day)}
      {#if i && i === line}{@render now()}{/if}
      <div class={['slot', { past: isToday && m.start + m.duration <= a.minutes }]}>
        <div class="time"><b>{clock(m.start)}</b>{clock(m.start + m.duration)}</div>
        <Event meeting={m} badge={badge(i)} />
      </div>
    {:else}
      <div class="empty">
        <Icon name="calendar" />Planlanmış toplantı yok
        {@render add()}
      </div>
    {/each}
    {#if list.length && line === list.length}{@render now()}{/if}
  </div>
  {#if !full && list.length && list.length < PLENTY}{@render add()}{/if}
</div>
