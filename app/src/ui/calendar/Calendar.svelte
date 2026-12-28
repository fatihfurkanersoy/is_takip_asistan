<script lang="ts">
  import { addDays, dayName, fmtDay, fmtRange, monthDays, monthName, monthOf, weekOf, yearOf, type Day } from '../../core/dates.ts';
  import { a } from '../lib/app.svelte.ts';
  import { mine } from '../lib/mine.svelte.ts';
  import Arrows from '../parts/Arrows.svelte';
  import Days from '../parts/Days.svelte';
  import Icon from '../parts/Icon.svelte';
  import MineNote from '../parts/MineNote.svelte';
  import Schedule from '../parts/Schedule.svelte';
  import DueList from './DueList.svelte';
  import MonthGrid from './MonthGrid.svelte';
  import WeekGrid from './WeekGrid.svelte';

  /** Dar pencerede haftanın ilk görünen teslimleri, yaklaşık dört saatlik yer. */
  const FIRST = 6;
  const week = $derived(weekOf(a.day)), title = $derived(a.month ? `${monthName(a.day)} ${yearOf(a.day)}` : fmtRange(a.day));
  /** Seçili ayın ve sonrakinin GitLab işleri, son günlerine göre. Ay boş olsa da sonrakine buradan ulaşılır. Görevler günün altındadır. */
  const months = $derived([0, 1].map((ahead) => {
    const [first, last] = monthDays(a.day, ahead), near = monthOf(a.day) === monthOf(a.today) && yearOf(a.day) === yearOf(a.today);
    return { of: near ? ['Bu ayın', 'Gelecek ayın'][ahead]! : `${monthName(first)} ayının`, none: near ? ['Bu ay', 'Gelecek ay'][ahead]! : `${monthName(first)} ayında`, dues: a.month ? mine.issuesBetween(first, last) : [] };
  }));
  const own = $derived(a.month ? mine.on(a.day) : []), dues = $derived(a.month ? [] : mine.between(week, addDays(week, 6)));
  /** Ayın listesi neden boş? Okunamadıysa ya da okunuyorsa nedeni ilk listenin üstünde yazar. */
  const empty = (none: string) => (mine.state === 'ok' ? `${none} teslimi olan issue yok.` : mine.state === 'off' ? 'GitLab bağlanınca sana atanan açık işler son günlerine göre burada durur.' : mine.state === 'demo' ? 'Örnek verilerde GitLab bağlı değildir.' : '');
  /** Teslimlerinin tamamı açılan hafta. Başka haftaya geçince kısa hâli gelir. */
  let whole = $state<Day | null>(null);
  const all = $derived(whole === week), toggle = () => (whole = all ? null : week);
</script>

<div class="calhead">
  <h1 aria-label="Takvim, {title}">{title}</h1>
  <Arrows month={a.month} back />
  <div class="row caltools">
    <button type="button" class="ghost" onclick={() => a.add('meeting')}><Icon name="plus" />Toplantı ekle</button>
    <div class="row views" role="group" aria-label="Görünüm">
      <button type="button" class="mini" aria-pressed={a.month} onclick={() => (a.month = true)}>Ay</button>
      <button type="button" class="mini" aria-pressed={!a.month} onclick={() => (a.month = false)}>Hafta</button>
    </div>
  </div>
</div>
{#if a.month}
  <MonthGrid />
  <div class="monthfoot">
    <section class="panel daypanel" aria-label="Seçili gün">
      <h2>{fmtDay(a.day)} {dayName(a.day)}</h2>
      <Schedule bare />
      {#if own.length}<DueList dues={own} brief />{/if}
    </section>
    {#each months as { of, none, dues }, i (i)}
      <section class="panel duepanel" aria-label="{of} teslimleri">
        <h2>{of} teslimleri{#if mine.state === 'ok'} <span class="count">{dues.length}</span>{/if}</h2>
        {#if !i}<MineNote text={mine.note} />{/if}
        {#if dues.length}<DueList {dues} />{:else if empty(none)}<p class="none">{empty(none)}</p>{/if}
      </section>
    {/each}
  </div>
{:else}
  <MineNote text={mine.note} />
  <div class="panel weekpanel">
    <WeekGrid {dues} {all} {toggle} />
    <div class="alternates">
      <Days />
      {#if dues.length}
        <section aria-label="Haftanın teslimleri">
          <h3>Haftanın teslimleri <span class="count">{dues.length}</span></h3>
          <DueList dues={all ? dues : dues.slice(0, FIRST)} />
          {#if dues.length > FIRST}<button type="button" class="link" aria-expanded={all} onclick={toggle}>{all ? 'Daha az' : `${dues.length - FIRST} teslim daha`}</button>{/if}
        </section>
      {/if}
      <Schedule full />
    </div>
  </div>
{/if}
