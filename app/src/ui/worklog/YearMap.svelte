<script lang="ts">
  // Yılın yoğunluk haritası: her sütun bir hafta, her kare bir gün. Koyuluk kayıtlı süreyi gösterir.
  import { tick } from 'svelte';
  import { addDays, dayName, DAYS_SHORT, diffDays, fmtDay, MONTHS, monthOf, type Day } from '../../core/dates.ts';
  import { dayStatus, shortSpan, type DayWork } from '../../core/work.ts';
  import { levelOf, yearGrid } from '../../core/work-stats.ts';
  let { year, today, days, onpick }: { year: number; today: Day; days: Map<Day, DayWork>; onpick: (day: Day) => void } = $props();

  const LEGEND = ['Kayıt yok', '3 saatten az', '3 – 6 sa', '6 – 9 sa', '9 sa ve üstü'];
  let grid: HTMLElement;
  let at = $state<Day | null>(null);
  /** Üzerinde durulan ya da odaktaki gün. */
  let hot = $state<{ day: Day; x: number; y: number; end: boolean } | null>(null);
  const weeks = $derived(yearGrid(year));
  const last = $derived(today < `${year}-12-31` ? today : `${year}-12-31`);
  const active = $derived(at && at.startsWith(String(year)) && at <= last ? at : last);
  const starts = $derived(MONTHS.map((name, i) => ({ name: name.slice(0, 3), column: weeks.findIndex((w) => w.some((d) => d && monthOf(d) === i + 1)) + 1 })));
  function facts(day: Day): string[] {
    const w = days.get(day);
    if (!w || (!w.hours && !w.entries.length)) return ['Kayıt yok'];
    return [w.known ? shortSpan(w.known) : w.unknown ? 'Süre yazılmadı' : '', dayStatus(w).text, w.unknown && w.known ? `${w.unknown} süresiz` : ''].filter((x, i, all) => x && all.indexOf(x) === i);
  }
  function show(event: Event) {
    const cell = (event.target as HTMLElement).closest<HTMLElement>('[data-day]');
    hot = cell && { day: cell.dataset.day!, x: cell.offsetLeft + cell.offsetWidth / 2, y: cell.offsetTop, end: cell.offsetLeft > grid.offsetWidth / 2 };
  }
  async function move(event: KeyboardEvent) {
    const step = { ArrowLeft: -7, ArrowRight: 7, ArrowUp: -1, ArrowDown: 1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const to = addDays(active, step);
    if (!to.startsWith(String(year)) || diffDays(to, last) < 0) return;
    at = to;
    await tick();
    grid.querySelector<HTMLElement>(`[data-day="${to}"]`)?.focus();
  }
</script>

<div class="yearmap">
  <div class="yearnames" aria-hidden="true">{#each DAYS_SHORT as name, i (name)}<span>{i % 2 ? '' : name}</span>{/each}</div>
  <!-- svelte-ignore a11y_no_static_element_interactions, a11y_mouse_events_have_key_events -->
  <div class="yeargrid" bind:this={grid} style:--weeks={weeks.length} onkeydown={move} onmouseover={show} onfocusin={show} onmouseleave={() => (hot = null)} onfocusout={() => (hot = null)}>
    {#each starts as m (m.name)}<span class="yearmonth" style:grid-column={m.column} aria-hidden="true">{m.name}</span>{/each}
    {#each weeks as week, x (x)}
      {#each week as day, y (y)}
        {#if day && day <= last}
          {const w = $derived(days.get(day))}
          <button
            type="button" class={['cell', { off: w?.hours && w.hours.kind !== 'work' }]} data-day={day} data-level={levelOf(w?.known ?? 0)} style:grid-area="{y + 2} / {x + 1}"
            tabindex={day === active ? 0 : -1} aria-label={[`${fmtDay(day)} ${dayName(day)}`, ...facts(day)].join(', ')} onclick={() => onpick(day)}></button>
        {:else if day}<i class="cell ahead" style:grid-area="{y + 2} / {x + 1}"></i>{/if}
      {/each}
    {/each}
    {#if hot}<span class={['tip', { end: hot.end }]} aria-hidden="true" style:left="{hot.x}px" style:top="{hot.y}px"><b>{fmtDay(hot.day)} {dayName(hot.day)}</b>{#each facts(hot.day) as fact (fact)}<span>{fact}</span>{/each}</span>{/if}
  </div>
</div>
<div class="row wrap legend small">
  {#each LEGEND as text, level (level)}<span><i class="cell" data-level={level}></i>{text}</span>{/each}
  <span><i class="cell off" data-level="0"></i>İzinli ya da tatil</span>
</div>
