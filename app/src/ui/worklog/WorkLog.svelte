<script lang="ts">
  // Çalışma Günlüğü. En yeni gün üsttedir, sağdaki özetten istenen güne geçilir.
  import { FIRST_DAY } from '../../core/commands.ts';
  import { addDays, fmtDay, isDay, monthOf, weekOf, type Day } from '../../core/dates.ts';
  import { markOf, worksBetween } from '../../core/work.ts';
  import { monthsName, NEAR, periodName, type Span } from '../../core/work-period.ts';
  import { a } from '../lib/app.svelte.ts';
  import Icon from '../parts/Icon.svelte';
  import DayCard from './DayCard.svelte';
  import LogSide from './LogSide.svelte';

  const SPANS: [Span, string, string][] = [['days', `${NEAR} gün`, `${NEAR} gün`], ['week', 'Hafta', 'hafta'], ['month', 'Ay', 'ay']];
  const log = $derived(a.log);
  const period = $derived(a.period);
  const span = $derived(SPANS.find(([id]) => id === log.span)![2]);
  const days = $derived(worksBetween(a.state, period.from, period.to));
  const waits = $derived(days.map((d) => d.entries.filter((e) => markOf(e) !== 'done').length));
  const shown = $derived(log.waiting ? days.filter((_, i) => waits[i]) : days);
  const count = $derived(waits.reduce((sum, n) => sum + n, 0));

  let view = $state<HTMLElement>(), dateInput: HTMLInputElement;
  /** Sayfanın görünen boyu: sağdaki özet kendi içinde kayar, hep erişilebilir kalır. */
  let height = $state(0);
  /** En üstte görünen gün. Listeden seçilen gün göründüğü sürece seçili kalır. */
  let current = $state<Day | null>(null);
  let chosen: Day | null = null;

  $effect(() => {
    const scroller = view!.closest<HTMLElement>('.scroll')!;
    void shown;
    const look = () => {
      const top = scroller.getBoundingClientRect().top, end = top + scroller.clientHeight;
      const cards = [...view!.querySelectorAll<HTMLElement>('[data-day]')].map((x) => ({ day: x.dataset.day!, box: x.getBoundingClientRect() }));
      const seen = cards.filter(({ box }) => box.bottom > top + 60 && box.top < end - 40);
      if (!seen.some((x) => x.day === chosen)) chosen = null;
      current = chosen ?? seen[0]?.day ?? null;
    };
    const measure = () => { height = scroller.clientHeight; look(); };
    const watch = new ResizeObserver(measure);
    watch.observe(scroller);
    scroller.addEventListener('scroll', look, { passive: true });
    return () => { watch.disconnect(); scroller.removeEventListener('scroll', look); };
  });

  function go(day: Day) {
    chosen = day;
    a.openLog(day);
  }
  function pickDate(value: string) {
    if (isDay(value) && value >= FIRST_DAY && value <= a.today) go(value);
  }
  /** Hafta ya da ay değiştiğinde araya adı girer. */
  const divider = (day: Day, before: Day | undefined) => (!before || weekOf(day) === weekOf(before) ? null
    : `${monthOf(weekOf(day)) === monthOf(addDays(weekOf(day), 6)) ? periodName({ from: weekOf(day), to: addDays(weekOf(day), 6) }) : `${fmtDay(weekOf(day))} – ${fmtDay(addDays(weekOf(day), 6))}`}`);
</script>

<div class="pair wrap">
  <div class="row weektitle"><h1>Çalışma Günlüğü</h1><span>{monthsName(period)}</span></div>
</div>
<div class="worklog" bind:this={view} style:--view="{height}px">
  <div class="logflow">
    <div class="pair wrap logbar">
      <div class="row wrap">
        <div class="row period">
          <button type="button" class="icon" aria-label="Önceki {span}" title="Önceki {span}" onclick={() => a.shiftLog(-1)}><Icon name="left" /></button>
          <button type="button" class="link" title="Tarih seç" aria-label="Tarih seç, {periodName(period)}" onclick={() => dateInput.showPicker()}>{periodName(period)}</button>
          <input bind:this={dateInput} type="date" tabindex="-1" aria-hidden="true" min={FIRST_DAY} max={a.today} value={log.at ?? a.today} onchange={(e) => pickDate(e.currentTarget.value)}>
          <button type="button" class="icon" aria-label="Sonraki {span}" title="Sonraki {span}" disabled={!log.at} onclick={() => a.shiftLog(1)}><Icon name="right" /></button>
        </div>
        <button type="button" class="mini" aria-pressed={!log.at} onclick={() => { a.setLog({ at: null, more: 0 }); view?.closest('.scroll')?.scrollTo(0, 0); }}>Bugün</button>
        <div class="row views" role="group" aria-label="Dönem">
          {#each SPANS as [id, name] (id)}<button type="button" class="mini" aria-pressed={log.span === id} onclick={() => a.setLog({ span: id, more: 0 })}>{name}</button>{/each}
        </div>
      </div>
      <button type="button" class="ghost sieve" aria-pressed={log.waiting} title={log.waiting ? 'Bütün çalışmaları göster' : 'Yalnız GitLab’a girilecekleri göster'} onclick={() => a.setLog({ waiting: !log.waiting })}>
        <Icon name="git" />GitLab’a girilecekler{#if log.waiting}<Icon name="x" />{/if}<span class="count">{count}</span>
      </button>
    </div>
    {#each shown as work, i (work.day)}
      {const week = $derived(divider(work.day, shown[i - 1]?.day))}
      {#if week}<div class="weekmark"><span>{week}</span></div>{/if}
      <DayCard {work} waiting={log.waiting} />
    {:else}
      <div class="panel empty"><Icon name="check" />Bu dönemde GitLab’a girilecek kayıt yok.<button type="button" class="ghost" onclick={() => a.setLog({ waiting: false })}>Bütün çalışmaları göster</button></div>
    {/each}
    <button type="button" class="link older" onclick={() => a.setLog({ more: log.more + 1 })}><Icon name="down" />Önceki günleri göster</button>
  </div>
  <aside class="logside" aria-label="Günlüğün özeti"><LogSide {days} range={periodName(period).replace(/ \d{4}$/, '')} {current} onpick={go} /></aside>
</div>
