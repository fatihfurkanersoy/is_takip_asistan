<script lang="ts">
  // Çalışma Günlüğü: günlerin akışı ve onun yerinde açılan dışa aktarma ile istatistikler.
  import { untrack } from 'svelte';
  import { monthsName } from '../../core/work-period.ts';
  import { aiOn } from '../lib/advice.svelte.ts';
  import { a, type LogView } from '../lib/app.svelte.ts';
  import Icon from '../parts/Icon.svelte';
  import Export from './Export.svelte';
  import LogFlow from './LogFlow.svelte';
  import Stats from './Stats.svelte';

  const mode = $derived(a.log.stats ? 'stats' : a.log.exporting ? 'export' : 'days');
  let head: HTMLElement, flow = $state<LogFlow>();
  const scroller = () => head.closest('.scroll')!;
  /** Günlükte kalınan yer saklanır, kayıtlara dönünce sayfa aynı yerden sürer. */
  const enter = (change: Partial<LogView>) => a.setLog({ ...change, review: null, ...(mode === 'days' && { top: scroller().scrollTop }) });
  /** İstatistikler günlükte bakılan dönemle açılır. */
  function openStats() {
    const { span, at, more } = a.log;
    enter({ exporting: false, stats: more ? { span: 'range', ...a.period } : { span, at } });
  }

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

<div class="pair wrap loghead" bind:this={head}>
  <div class="row weektitle"><h1>Çalışma Günlüğü</h1><span>{monthsName(a.statsPeriod)}</span></div>
  <div class="row">
    {#if mode === 'stats'}
      <button type="button" class="link" onclick={() => a.leaveLog()}><Icon name="book" />Kayıtlara dön</button>
    {:else}
      {#if mode === 'days' && aiOn()}<button type="button" class="link" data-opens="review" aria-expanded={!!a.log.review} onclick={() => flow?.review()}><Icon name="spark" />AI ile incele</button>{/if}
      <button type="button" class="link" data-opens="stats" onclick={openStats}><Icon name="chart" />İstatistikler</button>
      <button type="button" class="ghost" data-opens="export" aria-expanded={mode === 'export'} onclick={() => (mode === 'export' ? a.leaveLog() : enter({ exporting: true }))}><Icon name="down" />Dışa aktar</button>
    {/if}
  </div>
</div>
{#if mode === 'stats'}<Stats />{:else if mode === 'export'}<Export />{:else}<LogFlow bind:this={flow} />{/if}
