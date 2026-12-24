<script lang="ts">
  // Ekip planı: solda kişiler, sağda günler. Sayfa dikey kayar, çizelgenin kendisi yana kayar ve yakınlaşır.
  import { onMount } from 'svelte';
  import { dayName, fmtDay, yearOf } from '../../core/dates.ts';
  import { axisOf } from '../../core/team-plan.ts';
  import type { TeamView } from '../../core/team.ts';
  import { a } from '../lib/app.svelte.ts';
  import JobTip, { type Spot } from './JobTip.svelte';
  import PlanGroup from './PlanGroup.svelte';
  import PlanRail from './PlanRail.svelte';
  import { team } from './team.svelte.ts';
  let { view }: { view: TeamView } = $props();
  const axis = $derived(axisOf(team.track, a.today)), step = $derived(team.width / team.days);
  const people = $derived(view.groups.filter((g) => g.person).length);

  let plan: HTMLElement, days: HTMLElement, scroller: HTMLElement, seen = $state(0), held = $state(false);
  /** Üzerine gelinen ya da klavyeyle seçilen iş. `job` yalnız klavyeyle seçilende doludur. */
  let tip = $state.raw<{ iid: number; spot: Spot; job?: HTMLElement } | null>(null);
  onMount(() => {
    scroller = plan.closest<HTMLElement>('.scroll')!;
    let last = scroller.scrollTop;
    const look = () => {
      // Klavyeyle seçilen iş ekrana kayarken kutusu da onunla gelir.
      tip = tip?.job ? { ...tip, spot: beside(tip.job) } : null;
      if (Math.abs(scroller.scrollTop - last) < 300) return;
      last = scroller.scrollTop;
      seen++;
    };
    const watch = new ResizeObserver(() => seen++);
    watch.observe(scroller);
    scroller.addEventListener('scroll', look, { passive: true });
    return () => { watch.disconnect(); scroller.removeEventListener('scroll', look); };
  });

  const told = $derived(tip && !held && team.shown?.iid !== tip.iid ? view.issues.find((i) => i.iid === tip!.iid) : undefined);
  const jobAt = (event: Event) => (event.target as Element).closest<HTMLElement>('.gl-job');
  function beside(job: HTMLElement): Spot {
    const { left, top, bottom } = job.getBoundingClientRect();
    return { x: left, top: top - 6, bottom: bottom + 6 };
  }
  function hover(event: PointerEvent) {
    const job = event.pointerType === 'mouse' && !event.buttons ? jobAt(event) : null;
    tip = job && { iid: Number(job.dataset.iid), spot: { x: event.clientX + 14, top: event.clientY - 12, bottom: event.clientY + 20 } };
  }
  /** Ayrıntı kapanınca odak çubuğa döner, aynı bilgi ikinci kez açılmaz. */
  function focus(event: FocusEvent) {
    const job = jobAt(event);
    if (job?.matches(':focus-visible') && !(event.relatedTarget as Element | null)?.closest('.gl-card')) tip = { iid: Number(job.dataset.iid), spot: beside(job), job };
  }
  // Çizelge kayınca ya da ölçek değişince kutunun altındaki iş değişmiş olabilir.
  $effect(() => {
    void team.track;
    tip = null;
  });

  /**
   * Günlerin üstünde tekerlek yakınlaştırır, imlecin altındaki gün yerinde durur. Shift ile ya da yana kayan farede çizelge kayar.
   * Kişilerin üstünde ve çizelgenin dışında sayfa kayar. Ctrl her yerde yazının boyudur.
   */
  let rolled = 0;
  function wheel(event: WheelEvent) {
    const aside = Math.abs(event.deltaX) > Math.abs(event.deltaY), across = aside || event.shiftKey;
    if (held || event.ctrlKey || (!across && (event.target as Element).closest('.gl-person,.gl-corner,.gl-foot'))) return;
    event.preventDefault();
    const amount = (aside ? event.deltaX : event.deltaY) * (event.deltaMode === WheelEvent.DOM_DELTA_PIXEL ? 1 : 33);
    if (!across) {
      const { left, width } = days.getBoundingClientRect();
      return team.zoom(Math.exp(amount * 0.0015), Math.max(0, Math.min((event.clientX - left) / width, 1)));
    }
    rolled += amount / step;
    const whole = Math.trunc(rolled);
    if (!whole) return;
    rolled -= whole;
    team.move(Math.round(team.at) + whole);
  }

  /** Günlerin alanından tutunca yana çekilen çizelge, aşağı yukarı çekilen sayfa gelir. Bir işin üstünden de tutulur, işin kendisi değişmez. */
  let dragged = false;
  function grab(event: PointerEvent) {
    tip = null;
    dragged = false;
    if (event.button !== 0 || (event.target as Element).closest('.gl-person,.gl-corner,.gl-foot')) return;
    const { clientX, clientY } = event, at = team.at, top = scroller.scrollTop, size = step, stop = new AbortController();
    let aside = false;
    const move = (e: PointerEvent) => {
      const x = e.clientX - clientX, y = e.clientY - clientY;
      if (!held) {
        if (Math.hypot(x, y) < 5) return;
        held = dragged = true;
        aside = Math.abs(x) >= Math.abs(y);
      }
      if (aside) team.move(at - x / size);
      else scroller.scrollTop = top - y;
    };
    const end = () => {
      stop.abort();
      if (held && aside) team.move(Math.round(team.at));
      held = false;
    };
    addEventListener('pointermove', move, { signal: stop.signal });
    for (const type of ['pointerup', 'pointercancel', 'blur'] as const) addEventListener(type, end, { signal: stop.signal });
  }
  /** Sürüklenip bırakılan işin ayrıntısı açılmaz. */
  function click(event: MouseEvent) {
    if (dragged && event.detail) event.stopPropagation();
    dragged = false;
  }
  /** Yukarı ve aşağı oklar işten işe geçer, Esc açık kutuyu kapatır. */
  function key(event: KeyboardEvent) {
    if (event.key === 'Escape' && tip) {
      tip = null;
      return event.stopPropagation();
    }
    const by = { ArrowDown: 1, ArrowUp: -1 }[event.key], job = jobAt(event);
    if (!by || !job || event.altKey || event.ctrlKey || event.metaKey) return;
    const all = [...plan.querySelectorAll<HTMLElement>('.gl-job')];
    all[all.indexOf(job) + by]?.focus();
    event.preventDefault();
  }
</script>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<div
  bind:this={plan} class={['gl-plan', { held }]} role="region" aria-label="Ekip planı" onwheel={wheel} onpointerdown={grab} onclickcapture={click} onkeydown={key}
  onpointermove={hover} onpointerleave={() => (tip = null)} onfocusin={focus} onfocusout={() => (tip = null)}>
  <div class="gl-head">
    <div class="gl-corner"><b>{people === 1 && view.groups.length === 1 ? 'Kişi' : 'Ekip'}</b><span>{people} kişi</span></div>
    <div bind:this={days} class={['gl-days', axis.unit, { tight: axis.tight }]} bind:clientWidth={team.width}>
      {#each axis.cells as cell (cell.key)}
        <div class={['gl-cell', { weekend: cell.weekend, now: cell.today, monday: axis.unit !== 'day' || cell.key % 7 === 0, opens: axis.tight && cell.label === '1' }]} style:left="{cell.left}px" style:width="{cell.width}px" title={cell.full}>
          <span class="gl-sr">{cell.full}</span>
          <!-- “Bugün” dar güne sığmaz, orada günün numarası sarıdır. -->
          {#if cell.today && axis.unit === 'day' && !axis.tight}<span class="gl-today">Bugün</span>{:else if cell.name}<span aria-hidden="true">{cell.name}</span>{/if}
          <b aria-hidden="true">{cell.label}</b>
        </div>
      {/each}
      {#if axis.unit !== 'day' && axis.now !== null}<span class="gl-today low" style:left="{axis.now}px">Bugün</span>{/if}
    </div>
  </div>
  <div class="gl-body" id="gl-cizelge">
    <div class="gl-back" aria-hidden="true">
      {#each axis.weekends as w, i (i)}<i class="weekend" style:left="{w.left}px" style:width="{w.width}px"></i>{/each}
      {#each axis.lines as left, i (i)}<i class="day-line" style:left="{left}px"></i>{/each}
      {#each axis.weeks as left, i (i)}<i class="week-line" style:left="{left}px"></i>{/each}
      {#if axis.now !== null}<i class="now-line" style:left="{axis.now}px"></i>{/if}
    </div>
    {#each view.groups as group (group.who)}<PlanGroup {group} {seen} />{/each}
  </div>
  <PlanRail controls="gl-cizelge" />
  {#if tip && told}<JobTip issue={told} spot={tip.spot} />{/if}
</div>
<div class="gl-legend">
  <ul aria-label="Renkler ve işaretler">
    <li><i class="gl-key ahead"></i>Devam ediyor</li>
    <li><i class="gl-key late"></i>Geciken</li>
    <li><i class="gl-key late lag"></i>Gecikme süresi</li>
    <li><i class="gl-key now"></i>Bugün</li>
    {#if team.mentions}<li><b>@</b>Etiketlendi</li>{/if}
  </ul>
  <span class="gl-hint">Tekerlek yakınlaştırır, Shift ile ya da tutup çekince çizelge kayar</span>
  <span>{fmtDay(a.today)} {yearOf(a.today)} · {dayName(a.today)}</span>
</div>
