<script lang="ts">
  // Ekip planı: solda kişiler, sağda günler. Sayfa dikey kayar, çizelgenin kendisi yalnız yana.
  import { onMount } from 'svelte';
  import { dayName, fmtDay, yearOf } from '../../core/dates.ts';
  import { axisOf } from '../../core/team-plan.ts';
  import type { TeamView } from '../../core/team.ts';
  import { a } from '../lib/app.svelte.ts';
  import PlanGroup from './PlanGroup.svelte';
  import PlanRail from './PlanRail.svelte';
  import { team } from './team.svelte.ts';
  let { view }: { view: TeamView } = $props();
  const axis = $derived(axisOf(team.track, a.today));
  const people = $derived(view.groups.filter((g) => g.person).length);

  let plan: HTMLElement, seen = $state(0), held = $state(false);
  onMount(() => {
    const scroller = plan.closest<HTMLElement>('.scroll')!;
    let last = scroller.scrollTop;
    const look = () => {
      if (Math.abs(scroller.scrollTop - last) < 300) return;
      last = scroller.scrollTop;
      seen++;
    };
    const watch = new ResizeObserver(() => seen++);
    watch.observe(scroller);
    scroller.addEventListener('scroll', look, { passive: true });
    return () => { watch.disconnect(); scroller.removeEventListener('scroll', look); };
  });

  /** Shift ile ya da yana kaydıran farede çizelge kayar. Dikey kaydırma ve Ctrl ile yazı büyütme olduğu gibi kalır. */
  let rolled = 0;
  function wheel(event: WheelEvent) {
    const across = Math.abs(event.deltaX) > Math.abs(event.deltaY);
    if (event.ctrlKey || (!event.shiftKey && !across)) return;
    event.preventDefault();
    const unit = event.deltaMode === WheelEvent.DOM_DELTA_PIXEL ? 1 : 33;
    rolled += ((across ? event.deltaX : event.deltaY) * unit * team.days) / team.width;
    const whole = Math.trunc(rolled);
    if (!whole) return;
    rolled -= whole;
    team.move(Math.round(team.at) + whole);
  }
  /** Boş yerinden tutulan çizelge fareyle yana gelir. Bir işin üstünden başlayan hareket hiçbir şeyi değiştirmez. */
  let pressed = { x: 0, y: 0 };
  function grab(event: PointerEvent) {
    pressed = { x: event.clientX, y: event.clientY };
    if (event.button !== 0 || (event.target as Element).closest('button,.gl-person,.gl-foot')) return;
    const from = event.clientX, at = team.at, step = team.width / team.days;
    const move = (e: PointerEvent) => {
      if (!held && Math.abs(e.clientX - from) < 4) return;
      held = true;
      team.move(at - (e.clientX - from) / step);
    };
    const end = () => {
      plan.removeEventListener('pointermove', move);
      plan.removeEventListener('lostpointercapture', end);
      if (held) team.move(Math.round(team.at));
      held = false;
    };
    plan.setPointerCapture(event.pointerId);
    plan.addEventListener('pointermove', move);
    plan.addEventListener('lostpointercapture', end);
  }
  /** Sürüklenip bırakılan işin ayrıntısı açılmaz. */
  function click(event: MouseEvent) {
    if (event.detail && Math.hypot(event.clientX - pressed.x, event.clientY - pressed.y) > 6) event.stopPropagation();
  }
  /** Yukarı ve aşağı oklar işten işe geçer. */
  function key(event: KeyboardEvent) {
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key], job = (event.target as Element).closest<HTMLElement>('.gl-job');
    if (!step || !job || event.altKey || event.ctrlKey || event.metaKey) return;
    const all = [...plan.querySelectorAll<HTMLElement>('.gl-job')];
    all[all.indexOf(job) + step]?.focus();
    event.preventDefault();
  }
</script>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<div bind:this={plan} class={['gl-plan', { held }]} role="region" aria-label="Ekip planı" onwheel={wheel} onpointerdown={grab} onclickcapture={click} onkeydown={key}>
  <div class="gl-head">
    <div class="gl-corner"><b>{people === 1 && view.groups.length === 1 ? 'Kişi' : 'Ekip'}</b><span>{people} kişi</span></div>
    <div class={['gl-days', axis.unit, { tight: team.width / team.days < 46 }]} bind:clientWidth={team.width}>
      {#each axis.cells as cell (cell.key)}
        <div class={['gl-cell', { weekend: cell.weekend, now: cell.today, monday: axis.unit === 'week' || cell.key % 7 === 0 }]} style:left="{cell.left}px" style:width="{cell.width}px" title={cell.full}>
          <span class="gl-sr">{cell.full}</span>
          {#if cell.today && axis.unit === 'day'}<span class="gl-today">Bugün</span>{:else}<span aria-hidden="true">{cell.name}</span>{/if}
          <b aria-hidden="true">{cell.label}</b>
        </div>
      {/each}
      {#if axis.unit === 'week' && axis.now !== null}<span class="gl-today low" style:left="{axis.now}px">Bugün</span>{/if}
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
</div>
<div class="gl-legend">
  <ul aria-label="Renkler ve işaretler">
    <li><i class="gl-key ahead"></i>Devam ediyor</li>
    <li><i class="gl-key late"></i>Geciken</li>
    <li><i class="gl-key late lag"></i>Gecikme süresi</li>
    <li><i class="gl-key now"></i>Bugün</li>
    <li><b>@</b>Etiketlendi</li>
  </ul>
  <span>{fmtDay(a.today)} {yearOf(a.today)} · {dayName(a.today)}</span>
</div>
