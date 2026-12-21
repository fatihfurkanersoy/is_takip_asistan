<script lang="ts">
  // Gerçek saat ölçekli hafta. Boş yere tıklanır ya da sürüklenir: yeni toplantı.
  // Toplantı sürüklenir: gün ve saat değişir. Alt kenarından çekilir: süre değişir.
  import { lanes, meetingsBetween, type Occurrence } from '../../core/calendar.ts';
  import { clock, dateOf, dayShort, fmtDay, fmtSpan, weekDays } from '../../core/dates.ts';
  import { a, colorOf } from '../lib/app.svelte.ts';
  import { meetingMenu, openMenu } from '../lib/menus.ts';
  import Icon from '../parts/Icon.svelte';

  /** Saat satırı ve aralığı, tasarımdaki hücre ölçüsü (52 + 4). */
  const HOUR = 56, GAP = 4, SNAP = 15;
  const days = $derived(weekDays(a.day));
  const list = $derived(meetingsBetween(a.state, days[0]!, days[6]!));
  const firstHour = $derived(Math.min(9, ...list.map((m) => Math.floor(m.start / 60))));
  const lastHour = $derived(Math.min(24, Math.max(18, ...list.map((m) => Math.ceil((m.start + m.duration) / 60)))));
  const hours = $derived(Array.from({ length: lastHour - firstHour }, (_, i) => firstHour + i));
  const columns = $derived(days.map((day) => lanes(list.filter((m) => m.day === day))));

  type Mode = 'move' | 'resize' | 'create';
  interface Hold { mode: Mode; m: Occurrence | null; column: number; start: number; duration: number; fromX: number; fromY: number; moved: boolean }
  let hold = $state<Hold | null>(null);
  let cells = $state<HTMLElement[]>([]);
  let justDragged = false;

  const top = (start: number) => ((start - firstHour * 60) / 60) * HOUR;
  const height = (duration: number) => Math.max(24, (duration / 60) * HOUR - GAP);
  const snap = (n: number) => Math.round(n / SNAP) * SNAP;

  function grab(event: PointerEvent, mode: Mode, column: number, m: Occurrence | null, start: number, duration: number) {
    if (event.button !== 0 || event.pointerType === 'touch') return;
    if (mode === 'resize') event.stopPropagation();
    hold = { mode, m, column, start, duration, fromX: event.clientX, fromY: event.clientY, moved: false };
  }
  function drag(event: PointerEvent) {
    if (!hold) return;
    const dy = event.clientY - hold.fromY;
    if (!hold.moved && Math.hypot(event.clientX - hold.fromX, dy) < 5) return;
    const { m, mode } = hold, shift = (dy / HOUR) * 60;
    let { column, start, duration } = hold;
    if (mode === 'move') {
      const over = cells.findIndex((c) => { const r = c.getBoundingClientRect(); return event.clientX >= r.left && event.clientX <= r.right; });
      if (over >= 0) column = over;
      start = Math.max(0, Math.min(1440 - SNAP, snap(m!.start + shift)));
    } else if (mode === 'resize') duration = Math.max(SNAP, Math.min(1440 - m!.start, snap(m!.duration + shift)));
    else duration = Math.max(30, snap(shift + 15));
    hold = { ...hold, column, start, duration, moved: true };
  }
  function drop() {
    const h = hold;
    hold = null;
    if (!h?.moved) return;
    justDragged = true;
    setTimeout(() => (justDragged = false));
    const day = days[h.column]!, { m, start, duration } = h;
    if (!m) return a.add('meeting', { day, start, duration });
    if (day === m.day && start === m.start && duration === m.duration) return;
    // Tekrarlanan toplantıda sürükleme yalnız o günü değiştirir.
    void a.run({ type: 'meeting.edit', id: m.id, day, start, duration, from: m.day, ...(m.repeat && { only: true }) });
  }
  function addAt(event: MouseEvent, column: number, hour: number) {
    if (justDragged) return;
    const half = event.detail > 0 && event.offsetY > HOUR / 2 ? 30 : 0;
    a.add('meeting', { day: days[column]!, start: hour * 60 + half });
  }
</script>

<svelte:window
  onpointermove={drag} onpointerup={drop} onpointercancel={() => (hold = null)}
  onkeydown={(e) => { if (hold && e.key === 'Escape') { hold = null; e.stopPropagation(); } }} />

<div class={['calendar', { holding: hold?.moved }]} style:grid-template-rows="auto repeat({hours.length},{HOUR - GAP}px)">
  {#each days as day, j (day)}
    <button type="button" class={['day', { now: day === a.today }]} style:grid-area="1 / {j + 2}" aria-label={fmtDay(day)} aria-pressed={a.day === day} onclick={() => a.pick(day)}>
      {dayShort(day)} <b>{dateOf(day)}</b>
    </button>
  {/each}
  {#each hours as hour, row (hour)}
    <div class="time" style:grid-area="{row + 2} / 1">{clock(hour * 60)}</div>
    {#each days as day, j (day)}
      <div class={['calday', { on: a.day === day }]} style:grid-area="{row + 2} / {j + 2}">
        <button
          type="button" class="slot-add" aria-label="{fmtDay(day)} {clock(hour * 60)} toplantı ekle" onclick={(e) => addAt(e, j, hour)}
          onpointerdown={(e) => grab(e, 'create', j, null, hour * 60 + (e.offsetY > HOUR / 2 ? 30 : 0), 30)}><Icon name="plus" /></button>
      </div>
    {/each}
  {/each}
  {#each columns as column, j (days[j])}
    <div class="lane" bind:this={cells[j]} style:grid-area="2 / {j + 2} / span {hours.length}">
      {#if days[j] === a.today && a.minutes >= firstHour * 60 && a.minutes <= lastHour * 60}
        <div class="nowline" style:top="{top(a.minutes) - GAP / 2}px"></div>
      {/if}
      {#each column as m (m.id + m.day)}
        <button
          type="button" class={['event', { slim: m.duration < 45, ghosted: hold?.moved && hold.m?.id === m.id && hold.m.day === m.day }]}
          style:--pc={colorOf(m.projectId)} style:top="{top(m.start)}px" style:height="{height(m.duration)}px" style:left="{(100 / m.of) * m.lane}%"
          style:width="calc({100 / m.of}% - {m.of > 1 ? 2 : 0}px)" aria-label="{clock(m.start)} {m.title}" title="{clock(m.start)} – {clock(m.start + m.duration)} {m.title}"
          onpointerdown={(e) => grab(e, 'move', j, m, m.start, m.duration)} oncontextmenu={(e) => openMenu(e, m.title, meetingMenu(m, m.day))}
          onclick={() => justDragged || a.show({ type: 'meeting', id: m.id, day: m.day })}>
          <b>{m.title}</b><span class="event-sub">{m.duration <= 90 ? `${m.duration} dk` : fmtSpan(m.duration)}</span>
          <!-- svelte-ignore a11y_no_static_element_interactions -->
          <span class="stretch" onpointerdown={(e) => grab(e, 'resize', j, m, m.start, m.duration)}></span>
        </button>
      {/each}
      {#if hold?.moved && hold.column === j}
        <div class="event ghost-event" style:--pc={hold.m ? colorOf(hold.m.projectId) : 'var(--hi)'} style:top="{top(hold.start)}px" style:height="{height(hold.duration)}px">
          <b>{clock(hold.start)} – {clock(hold.start + hold.duration)}</b>
        </div>
      {/if}
    </div>
  {/each}
</div>
