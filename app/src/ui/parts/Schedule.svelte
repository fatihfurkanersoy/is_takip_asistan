<script lang="ts">
  import { meetingsOn } from '../../core/calendar.ts';
  import { clock, dayName, fmtDay } from '../../core/dates.ts';
  import { a } from '../lib/app.svelte.ts';
  import Event from './Event.svelte';
  import Icon from './Icon.svelte';
  /** `full` haftanın dar görünümüdür: gün başlığı ve toplantının bitişi de burada yazar. `bare` ayın altındaki paneldir, başlığı ve düğmesi yoktur. */
  let { full = false, bare = false }: { full?: boolean; bare?: boolean } = $props();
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

<div class={['schedule', { slim: !full }]}>
  {#if !bare}
    <div class="pair">
      <h3>{isToday || !full ? 'Günün akışı' : `${fmtDay(a.day)} · ${dayName(a.day)}`}</h3>
      {#if full || list.length < PLENTY}
        <button type="button" class="link" onclick={() => a.add('meeting', { day: a.day })}><Icon name="plus" />{full ? 'Toplantı' : 'Toplantı ekle'}</button>
      {/if}
    </div>
  {/if}
  <div class="slots">
    {#each list as m, i (m.id + m.day)}
      {#if i === line}{@render now()}{/if}
      <div class={['slot', { past: isToday && m.start + m.duration <= a.minutes }]}>
        <div class="time" title={full ? undefined : `${clock(m.start)} – ${clock(m.start + m.duration)}`}><b>{clock(m.start)}</b>{#if full}{clock(m.start + m.duration)}{/if}</div>
        <Event meeting={m} slim={!full} badge={badge(i)} />
      </div>
    {:else}
      <div class="none"><Icon name="calendar" />Planlanmış toplantı yok</div>
    {/each}
    {#if list.length && line === list.length}{@render now()}{/if}
  </div>
</div>
