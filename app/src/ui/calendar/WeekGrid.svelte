<script lang="ts">
  // Saat ölçekli hafta. Boş yere tıklanır ya da sürüklenir: yeni toplantı.
  // Toplantı sürüklenir: gün ve saat değişir. Alt kenarından çekilir: süre değişir.
  // Teslimler saatlerin üstünde, kendi satırlarında durur. Teslim yoksa bu satırlar da yoktur.
  import { hourRange, lanes, meetingsBetween, roomy, type Occurrence } from '../../core/calendar.ts';
  import { clock, dateOf, dayShort, fmtDay, weekDays } from '../../core/dates.ts';
  import type { Delivery } from '../../core/my-issues.ts';
  import { a, colorOf, hasNote, nameOf } from '../lib/app.svelte.ts';
  import { meetingMenu, openMenu } from '../lib/menus.ts';
  import { spoken } from '../lib/options.ts';
  import Icon from '../parts/Icon.svelte';
  import DueBar from './DueBar.svelte';

  let { dues, all, toggle }: { dues: readonly Delivery[]; all: boolean; toggle: () => void } = $props();

  /** Pikseller: kutular arası boşluk, tek satırlık kutu, saatiyle başlığı rahat gösteren kutu ve bir satır yazı. */
  const GAP = 3, LEAST = 17, COMFY = 44, LINE = 16;
  const SNAP = 15;
  const days = $derived(weekDays(a.day));
  const list = $derived(meetingsBetween(a.state, days[0]!, days[6]!));
  const [first, last] = $derived(hourRange(list));
  const hours = $derived(Array.from({ length: last - first }, (_, i) => first + i));

  /** Sütunun ölçüsü. Hafta pencereyle uzar ve genişler, bir saatin kaç piksel olduğu buradan çıkar. */
  let tall = $state(0), wide = $state(0);
  const hour = $derived((tall || hours.length * 44) / hours.length);
  const minutes = (px: number) => (px / hour) * 60;
  const top = (start: number) => ((start - first * 60) / 60) * hour;
  const height = (duration: number) => (duration / 60) * hour - GAP;
  /** Kutunun içinde yazıya kalan genişlik. */
  const inner = (m: { of: number }) => wide / m.of - 20;
  /** Yer varsa başlığın tamamı görünür, en çok üç satır. */
  const need = (m: Occurrence & { of: number }) => minutes(COMFY + GAP + LINE * Math.min(2, Math.floor((m.title.length * 6.8) / Math.max(40, inner(m)))));
  const columns = $derived(days.map((day) =>
    roomy(lanes(list.filter((m) => m.day === day), Math.min(30, minutes(LEAST + GAP))), need, first * 60, last * 60).map((m) => {
      const px = Math.max(LEAST, height(m.end - m.top)), slim = px < 34, from = clock(m.start), till = clock(m.start + m.duration);
      const tight = inner(m) < 80, when = tight && slim ? '' : tight || slim ? from : [`${from} – ${till}`, m.place, m.projectId && nameOf(m.projectId)].filter(Boolean).join(' · ');
      return { ...m, px, slim, till, when, lines: Math.max(1, Math.floor((px - 24) / LINE)) };
    })));

  /** Bir teslimin satırı ve kapalıyken en çok kaç satır görüneceği: yaklaşık dört saatlik yer. Saatlerin boyu bu alana göre kısaldığı için ölçü pencereden gelir. */
  const DUE = 21;
  let high = $state(0);
  const most = $derived(Math.max(5, Math.floor((4 * Math.min(64, Math.max(40, (high - 200) / 13))) / DUE)));
  const byDay = $derived(Map.groupBy(dues, (d) => d.day));
  const ends = $derived(days.map((day) => {
    const list = byDay.get(day) ?? [], over = list.length > most;
    return { list: over && !all ? list.slice(0, most - 1) : list, over, more: list.length - most + 1 };
  }));
  const rows = $derived(Math.max(0, ...ends.map((x) => x.list.length + Number(x.over))));

  type Mode = 'move' | 'resize' | 'create';
  interface Hold { mode: Mode; m: Occurrence | null; column: number; start: number; duration: number; fromX: number; fromY: number; moved: boolean }
  let hold = $state<Hold | null>(null);
  let cells = $state<HTMLElement[]>([]);
  let justDragged = false;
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
    const { m, mode } = hold, shift = minutes(dy);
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
  function addAt(event: MouseEvent, column: number, at: number) {
    if (justDragged) return;
    a.add('meeting', { day: days[column]!, start: at * 60 + (event.detail > 0 && event.offsetY > hour / 2 ? 30 : 0) });
  }
</script>

<svelte:window
  bind:innerHeight={high} onpointermove={drag} onpointerup={drop} onpointercancel={() => (hold = null)}
  onkeydown={(e) => { if (hold && e.key === 'Escape') { hold = null; e.stopPropagation(); } }} />

<div class={['calendar', { holding: hold?.moved }]} style:--hours={hours.length} style:--dues="{rows ? rows * DUE + 9 : 0}px" style:--at={rows ? 3 : 2}>
  {#each days as day, j (day)}
    <button type="button" class={['day', { now: day === a.today }]} style:grid-area="1 / {j + 2}" aria-label={fmtDay(day)} aria-pressed={a.day === day} onclick={() => a.pick(day)}>
      {dayShort(day)} <b>{dateOf(day)}</b>
    </button>
  {/each}
  {#if rows}
    <div class="weekdues" role="group" aria-label="Haftanın teslimleri">
      <span class="time" title="Son günü gelen işler"><Icon name="flag" /></span>
      {#each ends as { list, over, more }, j (days[j])}
        <div>
          {#each list as due (due.id)}<DueBar {due} />{/each}
          {#if over}<button type="button" class="link" aria-expanded={all} onclick={toggle}>{all ? 'Daha az' : `${more} teslim daha`}</button>{/if}
        </div>
      {/each}
    </div>
  {/if}
  <div class="hours" bind:clientHeight={tall}>
    {#each hours as h (h)}{#if h % 2 === 0}<span class="time" style:top="{top(h * 60)}px">{clock(h * 60)}</span>{/if}{/each}
  </div>
  {#each columns as column, j (days[j])}
    <div class={['lane', { on: a.day === days[j] }]} bind:this={cells[j]} bind:clientWidth={wide} style:grid-column={j + 2}>
      {#each hours as h (h)}
        <button
          type="button" class="slot-add" aria-label="{fmtDay(days[j]!)} {clock(h * 60)} toplantı ekle" onclick={(e) => addAt(e, j, h)}
          onpointerdown={(e) => grab(e, 'create', j, null, h * 60 + (e.offsetY > hour / 2 ? 30 : 0), 30)}><Icon name="plus" /></button>
      {/each}
      {#if days[j] === a.today && a.minutes >= first * 60 && a.minutes <= last * 60}
        <div class="nowline" style:top="{top(a.minutes)}px"></div>
      {/if}
      {#each column as m (m.id + m.day)}
        <button
          type="button" class={['event', { slim: m.slim, ghosted: hold?.moved && hold.m?.id === m.id && hold.m.day === m.day }]}
          style:--pc={colorOf(m.projectId)} style:--lines={m.lines} style:--from="{top(m.start) - top(m.top)}px" style:--to="{top(m.start + m.duration) - top(m.top) - GAP}px" style:top="{top(m.top)}px" style:height="{m.px}px" style:left="{(100 / m.of) * m.lane}%"
          style:width="calc({100 / m.of}% - {m.of > 1 ? 2 : 0}px)" aria-label={spoken(m)} title="{clock(m.start)} – {m.till} {m.title}{m.place ? ` · ${m.place}` : ''}"
          onpointerdown={(e) => grab(e, 'move', j, m, m.start, m.duration)} oncontextmenu={(e) => openMenu(e, m.title, meetingMenu(m, m.day))}
          onclick={() => justDragged || a.show({ type: 'meeting', id: m.id, day: m.day })}>
          <b>{m.title}</b><span class="event-sub">{m.when}{#if hasNote(m)} <span class="notemark" title="Notu var"><Icon name="list" /></span>{/if}</span>
          <!-- svelte-ignore a11y_no_static_element_interactions -->
          <span class="stretch" onpointerdown={(e) => grab(e, 'resize', j, m, m.start, m.duration)}></span>
        </button>
      {/each}
      {#if hold?.moved && hold.column === j}
        <div class={['event ghost-event', { slim: height(hold.duration) < 34 }]} style:--pc={hold.m ? colorOf(hold.m.projectId) : 'var(--hi)'} style:top="{top(hold.start)}px" style:height="{Math.max(LEAST, height(hold.duration))}px">
          <b>{clock(hold.start)} – {clock(hold.start + hold.duration)}</b>
        </div>
      {/if}
    </div>
  {/each}
</div>
