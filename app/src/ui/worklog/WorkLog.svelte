<script lang="ts">
  // Çalışma Günlüğü: günlerin akışı ve onun yerinde açılan dışa aktarma ile istatistikler.
  import { untrack } from 'svelte';
  import { FIRST_DAY } from '../../core/commands.ts';
  import { isDay } from '../../core/dates.ts';
  import { worksBetween } from '../../core/work.ts';
  import { monthsName, NEAR, periodName, type Span } from '../../core/work-period.ts';
  import { aiOn } from '../lib/advice.svelte.ts';
  import { a, type LogView } from '../lib/app.svelte.ts';
  import { api } from '../lib/bridge.ts';
  import { times } from '../lib/times.svelte.ts';
  import Icon from '../parts/Icon.svelte';
  import Export from './Export.svelte';
  import LogFlow from './LogFlow.svelte';
  import Stats from './Stats.svelte';
  import TimeAsk from './TimeAsk.svelte';
  import TimesPanel from './TimesPanel.svelte';

  /** Dönemler: düğmenin ve okların adı. “Bugün”, bugünle biten son günlerdir. */
  const SPANS: [Span, string, string][] = [['days', 'Bugün', `${NEAR} gün`], ['week', 'Hafta', 'hafta'], ['month', 'Ay', 'ay']];
  const mode = $derived(a.log.stats ? 'stats' : a.log.exporting ? 'export' : 'days');
  const period = $derived(a.period);
  const span = $derived(SPANS.find(([id]) => id === a.log.span)![2]);
  const days = $derived(worksBetween(a.state, period.from, period.to));
  /** Seçili dönemde GitLab’a girilecek kayıtlar. */
  const count = $derived(days.reduce((sum, d) => sum + d.entries.filter(times.isDue).length, 0));
  let head: HTMLElement, flow = $state<LogFlow>(), dateInput = $state<HTMLInputElement>();
  const scroller = () => head.closest('.scroll')!;
  /** Günlükte kalınan yer saklanır, kayıtlara dönünce sayfa aynı yerden sürer. */
  const enter = (change: Partial<LogView>) => a.setLog({ ...change, review: null, ...(mode === 'days' && { top: scroller().scrollTop }) });
  /** İstatistikler günlükte bakılan dönemle açılır. */
  function openStats() {
    const { span, at, more } = a.log;
    enter({ exporting: false, stats: more ? { span: 'range', ...a.period } : { span, at } });
  }

  function pickDate(value: string) {
    if (isDay(value) && value >= FIRST_DAY && value <= a.today) flow?.go(value);
  }
  /** Seçili döneme yeniden basmak bugünü içerenine döner. */
  function choose(id: Span) {
    const now = id === 'days' || id === a.log.span;
    a.setLog({ span: id, more: 0, ...(now && { at: null }) });
    if (now) scroller().scrollTo(0, 0);
  }

  // Günlüğe her girişte son günler yeniden okunur. Seçilen dönem eskidiyse sıranın önüne geçer.
  $effect(() => { if (times.on) api.enterTimes(); });
  const from = $derived(period.from), to = $derived(period.to);
  $effect(() => { if (times.on && from && to) untrack(() => times.look({ from, to })); });

  let was = untrack(() => mode);
  $effect(() => {
    if (mode === was) return;
    const back = mode === 'days', from = was;
    was = mode;
    scroller().scrollTo(0, back ? untrack(() => a.log.top) : 0);
    // Basılan düğme ekranla birlikte gittiyse odak karşılığına geçer.
    if (document.activeElement === document.body) head.querySelector<HTMLElement>(back ? `[data-opens=${from}]` : 'button')?.focus({ preventScroll: true });
  });
  // İnceleme kapanınca özet geri gelir, odak onu açan düğmeye döner. Panel listenin altındaysa sayfa da başa döner.
  let reviewed = false;
  $effect(() => {
    const open = !!a.log.review, side = document.querySelector('.logside');
    if (reviewed && !open && document.activeElement === document.body) head.querySelector<HTMLElement>('[data-opens=review]')?.focus({ preventScroll: !!side && getComputedStyle(side).position === 'sticky' });
    reviewed = open;
  });
</script>

<div class="loghead" bind:this={head}>
  <h1>Çalışma Günlüğü</h1>
  {#if mode === 'days'}
    <div class="row period">
      <button type="button" class="icon" aria-label="Önceki {span}" title="Önceki {span}" onclick={() => a.shiftLog(-1)}><Icon name="left" /></button>
      <button type="button" class="link" title="Tarih seç" aria-label="Tarih seç, {periodName(period)}" onclick={() => dateInput!.showPicker()}>{periodName(period)}</button>
      <input bind:this={dateInput} type="date" tabindex="-1" aria-hidden="true" min={FIRST_DAY} max={a.today} value={a.log.at ?? a.today} onchange={(e) => pickDate(e.currentTarget.value)}>
      <button type="button" class="icon" aria-label="Sonraki {span}" title="Sonraki {span}" disabled={!a.log.at} onclick={() => a.shiftLog(1)}><Icon name="right" /></button>
    </div>
    <div class="row views" role="group" aria-label="Dönem">
      {#each SPANS as [id, name] (id)}<button type="button" class="mini" aria-pressed={a.log.span === id && (id !== 'days' || !a.log.at)} title={id === 'days' ? `Son ${NEAR} gün` : undefined} onclick={() => choose(id)}>{name}</button>{/each}
    </div>
  {:else}<span class="weekrange">{monthsName(a.statsPeriod)}</span>{/if}
  <div class="row logtools">
    {#if mode === 'stats'}
      <button type="button" class="link" onclick={() => a.leaveLog()}><Icon name="book" /><span>Kayıtlara dön</span></button>
    {:else}
      {#if mode === 'days' && aiOn()}<button type="button" class="link" data-opens="review" title="AI ile incele" aria-expanded={!!a.log.review} onclick={() => flow?.review()}><Icon name="spark" /><span>AI ile incele</span></button>{/if}
      {#if times.on}<TimesPanel />{/if}
      <button type="button" class="link" data-opens="stats" title="İstatistikler" onclick={openStats}><Icon name="chart" /><span>İstatistikler</span></button>
      <button type="button" class="link" data-opens="export" title="Dışa aktar" aria-expanded={mode === 'export'} onclick={() => (mode === 'export' ? a.leaveLog() : enter({ exporting: true }))}><Icon name="down" /><span>Dışa aktar</span></button>
    {/if}
    {#if mode === 'days'}
      <button type="button" class="ghost sieve" aria-pressed={a.log.waiting} title={a.log.waiting ? 'Bütün çalışmaları göster' : 'Yalnız GitLab’a girilecekleri göster'} onclick={() => a.setLog({ waiting: !a.log.waiting })}>
        <Icon name="git" />GitLab’a girilecekler{#if a.log.waiting}<Icon name="x" />{/if}<span class="count">{count}</span>
      </button>
    {/if}
  </div>
</div>
{#if mode === 'stats'}<Stats />{:else if mode === 'export'}<Export />{:else}<LogFlow bind:this={flow} {days} />{/if}
{#if times.ask}<TimeAsk />{/if}
