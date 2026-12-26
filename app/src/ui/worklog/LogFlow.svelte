<script lang="ts">
  // Günlerin akışı. En yeni gün üsttedir, sağdaki özetten istenen güne geçilir.
  import { SvelteSet } from 'svelte/reactivity';
  import { addDays, weekOf, type Day } from '../../core/dates.ts';
  import { shortSpan, type DayWork } from '../../core/work.ts';
  import { periodName } from '../../core/work-period.ts';
  import { aiOn, hasProject } from '../lib/advice.svelte.ts';
  import { widthOf } from '../gitlab/measure.ts';
  import { a } from '../lib/app.svelte.ts';
  import { times } from '../lib/times.svelte.ts';
  import Icon from '../parts/Icon.svelte';
  import DayCard from './DayCard.svelte';
  import LogSide from './LogSide.svelte';
  import Review from './Review.svelte';

  /** Seçili dönemin günleri, en yenisi önce. */
  let { days }: { days: DayWork[] } = $props();
  const log = $derived(a.log);
  const waits = $derived(days.map((d) => d.entries.filter((e) => times.isDue(e) || times.work(e.id)).length));
  /** Açık formu olan günler. Son satırı işaretlense de yazılan metin süzgeçle birlikte gitmez. */
  const busy = new SvelteSet<Day>();
  const shown = $derived(log.waiting ? days.filter((d, i) => waits[i] || busy.has(d.day)) : days);
  /** Görünen kayıtlar, ekrandaki sırasıyla. */
  const listed = $derived(shown.flatMap((d) => (log.waiting ? d.entries.filter(times.isDue) : d.entries)));

  /** Süre sütunu en uzun süreye göre bütün günlerde birlikte genişler. Payı hücrenin kenarı ve eşit enli rakamlardır. */
  const wide = $derived(Math.max(...new Set(shown.flatMap((d) => d.entries.map((e) => (e.minutes === null ? 'Süre gir' : shortSpan(e.minutes))))).values().map((text) => widthOf(text, '590 13px') + 10), 0));

  let view = $state<HTMLElement>();
  /** Sayfanın görünen boyu: sağdaki özet kendi içinde kayar, hep erişilebilir kalır. */
  let height = $state(0);
  /** En üstte görünen gün. Listeden seçilen gün, görünüp gidene kadar seçili kalır. */
  let current = $state<Day | null>(null);
  let chosen: Day | null = null, arrived = false;

  $effect(() => {
    const scroller = view!.closest<HTMLElement>('.scroll')!;
    void shown;
    const look = () => {
      const top = scroller.getBoundingClientRect().top, end = top + scroller.clientHeight;
      const cards = [...view!.querySelectorAll<HTMLElement>('[data-day]')].map((x) => ({ day: x.dataset.day!, box: x.getBoundingClientRect() }));
      const seen = cards.filter(({ box }) => box.bottom > top + 60 && box.top < end - 40);
      if (seen.some((x) => x.day === chosen)) arrived = true;
      else if (arrived) chosen = null;
      current = chosen ?? seen[0]?.day ?? null;
    };
    const land = () => { arrived = true; look(); };
    const measure = () => { height = scroller.clientHeight; look(); };
    const watch = new ResizeObserver(measure);
    watch.observe(scroller);
    scroller.addEventListener('scroll', look, { passive: true });
    scroller.addEventListener('scrollend', land);
    return () => { watch.disconnect(); scroller.removeEventListener('scroll', look); scroller.removeEventListener('scrollend', land); };
  });

  /** Ekrandaki güne kayar, kapatılmışsa açar. Süzgeçte görünmeyen gün için süzgeç kalkar. */
  export function go(day: Day) {
    [chosen, arrived, current] = [day, false, day];
    if (!shown.some((d) => d.day === day)) return a.openLog(day);
    a.foldDay(day, false);
    a.light(day);
  }
  /** “AI ile incele” bakılan günün ilk kaydıyla açılır. O gün boşsa ondan önceki ilk kayda geçer. */
  export function review() {
    if (log.review) return a.setLog({ review: null });
    const from = current ?? a.today, first = listed.find((e) => e.day <= from) ?? listed[0];
    a.setLog({ review: { id: first?.id ?? null, tab: hasProject() || !a.settings.ai.wording ? 'issue' : 'text' } });
    if (first) a.foldDay(first.day, false);
  }
  /** Haftanın günlerinin üstünde tarih aralığı durur. */
  const weekName = (day: Day) => periodName({ from: weekOf(day), to: addDays(weekOf(day), 6) });
</script>

<div class="worklog" bind:this={view} style:--view="{height}px" style:--wide="{wide}px">
  <div class="logflow">
    {#each shown as work, i (work.day)}
      {#if !i || weekOf(work.day) !== weekOf(shown[i - 1]!.day)}<div class="weekmark"><span>{weekName(work.day)}</span></div>{/if}
      <DayCard {work} waiting={log.waiting} hold={(on) => (on ? busy.add(work.day) : busy.delete(work.day))} />
    {:else}
      <div class="panel empty"><Icon name="check" />Bu dönemde GitLab’a girilecek kayıt yok.<button type="button" class="ghost" onclick={() => a.setLog({ waiting: false })}>Bütün çalışmaları göster</button></div>
    {/each}
    <button type="button" class="link older" onclick={() => a.setLog({ more: log.more + 1 })}><Icon name="down" />Önceki günleri göster</button>
  </div>
  <aside class="logside" aria-label="Günlüğün özeti">
    {#if log.review && aiOn()}<Review list={listed} />{:else}<LogSide {days} {current} onpick={go} />{/if}
  </aside>
</div>
