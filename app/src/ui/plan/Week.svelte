<script lang="ts">
  import { tick } from 'svelte';
  import { flip } from 'svelte/animate';
  import { dayLine } from '../../core/brief.ts';
  import type { Occurrence } from '../../core/calendar.ts';
  import { dayName, dayShort, diffDays, fmtNear, fmtRange, weekName, weekOf } from '../../core/dates.ts';
  import type { Id } from '../../core/model.ts';
  import { answeredWaits, blocks, canLeave, foremost, landing, openWaits, otherTasks, stepped, type Block, type PlannedTask } from '../../core/plan.ts';
  import { art } from '../design/cizim.ts';
  import { a, colorOf, headingOf, nameOf } from '../lib/app.svelte.ts';
  import { drag, type Cargo } from '../lib/drag.svelte.ts';
  import { ms, receive, send } from '../lib/motion.ts';
  import { land } from '../lib/moves.ts';
  import Fit from '../parts/Fit.svelte';
  import Icon from '../parts/Icon.svelte';
  import BlockHead from './BlockHead.svelte';
  import MeetLine from './MeetLine.svelte';
  import Offers from './Offers.svelte';
  import TaskLine from './TaskLine.svelte';
  import WaitLine from './WaitLine.svelte';

  const ART = art('hafta');
  const plan = $derived(a.plan);
  const focus = $derived(a.focus);
  const isToday = $derived(a.day === a.today);
  const title = $derived(isToday ? 'Bugün' : dayName(a.day));
  const waits = $derived(openWaits(a.state));
  const answered = $derived(answeredWaits(a.state, a.today));
  const others = $derived(otherTasks(a.state, a.today));
  const tab = $derived(a.tab === 'waits' && !a.settings.waits ? 'tasks' : a.tab);
  // Öneriler ve günün özeti yalnız içinde bulunulan haftada görünür.
  const current = $derived(weekOf(a.day) === weekOf(a.today));
  const said = $derived(current ? dayLine(a.state, a.today) : null);
  const offered = $derived(current && a.offers.fresh.length + a.offers.old.length + a.offers.skipped.length > 0);
  const heading = $derived(focus && headingOf(focus));
  type Place = 'late' | 'day' | 'pool';
  const lists = $derived<Record<Place, Block[]>>({ late: blocks(a.state, plan.late), day: blocks(a.state, plan.day), pool: blocks(a.state, plan.pool) });
  const few = $derived(foremost(lists.late));
  const move = { duration: () => ms(200) };

  /** Ekrandaki satırlar: iki ve daha çok görevi olan başlığın kendi satırı da vardır. */
  type Row = { key: string; block?: Block; task?: PlannedTask; meeting?: Occurrence; inside: boolean };
  const rowsOf = (list: readonly Block[]): Row[] => list.flatMap((block) => {
    const inside = !!block.section && block.tasks.length > 1;
    return [...(inside ? [{ key: `başlık ${block.section!.id}`, block, inside }] : []), ...block.tasks.map((task) => ({ key: task.id, block, task, inside }))];
  });
  /** Toplantılar o gün biten işlerin altındadır, günün öbür işlerinden önce gelir. */
  const dayRows = $derived.by(() => {
    const due = lists.day.findLastIndex((b) => b.tasks.some((t) => t.due && t.due <= a.day)) + 1;
    return [...rowsOf(lists.day.slice(0, due)), ...a.meets.map((meeting) => ({ key: meeting.id, meeting, inside: false })), ...rowsOf(lists.day.slice(due))];
  });
  /** Gelecek haftadaki işin günü ya da haftası. */
  const farOf = (t: PlannedTask) => (t.day ? `${dayShort(t.day)}, ${fmtNear(t.day, a.today)}` : diffDays(weekOf(a.today), t.week!) === 7 ? 'Gelecek hafta' : fmtRange(t.week!));

  /** Alt ve ok tuşlarıyla sıralama: sürüklemenin klavye karşılığı. */
  function reorder(event: KeyboardEvent, list: readonly Block[], id: Id) {
    const step = ({ ArrowUp: -1, ArrowDown: 1 } as const)[event.key as 'ArrowUp'], from = event.target as HTMLElement;
    if (!event.altKey || !step) return;
    event.preventDefault();
    const to = stepped(list, id, step);
    // Satır yer değiştirince tarayıcı odağı bırakır, geri verilir.
    if (to) void a.run({ type: 'task.plan', ...to }).then(tick).then(() => {
      from.focus({ preventScroll: true });
      from.scrollIntoView({ block: 'nearest' });
    });
  }
  const placeOf = (cargo: Cargo) => (['late', 'day', 'pool'] as const).find((x) => plan[x].some((t) => t.id === cargo.ids[0]));
  function drop(cargo: Cargo, place: Place, target: Id | null) {
    const to = landing(lists[place], cargo, target), from = placeOf(cargo);
    // Haftanın başka gününe konmuş iş, diğer işlerin içinde yer değiştirince gününü korur.
    if (to) void land(cargo, { ...to, ...(place === 'day' ? { day: a.day } : place === 'pool' && from && from !== 'pool' ? { day: null } : {}) });
  }
  const overdue = (id: Id) => (a.state.tasks[id]?.due ?? a.today) < a.today;
  /** Geçmişe iş konmaz, gecikenlerin yalnız sırası değişir. Son günü geçen ya da seçili gün olan iş, gününü bırakınca da yerindedir, diğer işlere girmez. */
  const zone = (key: string, place: Place, target: Id | null = null) => drag.zone(key, (cargo) => drop(cargo, place, target), (cargo) => {
    const from = placeOf(cargo), late = from === 'late';
    if (place !== 'pool') return place === 'day' || late;
    return from === 'day' ? plan.day.some((t) => cargo.ids.includes(t.id) && canLeave(t, a.day)) : !late || !cargo.ids.every(overdue);
  });
</script>

{#snippet head(name: string, count: number)}<h3>{name}<span class="count">{count}</span></h3><i class="rule"></i>{/snippet}
{#snippet work(rows: readonly Row[], list: readonly Block[], place: Place)}
  {#each rows as { key, block, task, meeting, inside } (key)}
    <div class={['rowbox', { inblock: inside }]} style:--pc={inside ? colorOf(block!.section!.projectId) : undefined} animate:flip={move} in:receive|local={{ key }} out:send|local={{ key }}>
      {#if meeting}
        <MeetLine {meeting} />
      {:else if task}
        <TaskLine {task} {inside} drops={zone(task.id, place, task.id)} onkeydown={(e) => reorder(e, list, task.id)} />
      {:else if block}
        <BlockHead section={block.section!} tasks={block.tasks} assigned={place === 'day'} over={drag.over === place + block.section!.id} drops={zone(place + block.section!.id, place, block.tasks[0]!.id)} />
      {/if}
    </div>
  {/each}
{/snippet}
{#snippet far(name: string, list: readonly PlannedTask[], when?: (t: PlannedTask) => string)}
  {#if list.length}
    <div class="group" role="group" aria-label={name}>
      <div class="pair grouphead">{@render head(name, list.length)}</div>
      {#each list as task (task.id)}<div class="rowbox"><TaskLine {task} when={when?.(task)} far={!!when} /></div>{/each}
    </div>
  {/if}
{/snippet}

<div class="panel weekwork">
  <div class="ribbon">
    {#if a.settings.drawing && !a.blank}<div class="drawing">{@html ART}</div>{/if}
    <div class="weektitle">
      <h1>{weekName(a.day, a.today)}</h1><span class="weekrange">{fmtRange(a.day)}</span>
      {#if said}<p class="dayline" title={said}><Icon name="spark" /><span>{said}</span></p>{/if}
    </div>
    <div class="workbar">
      <button type="button" aria-pressed={tab === 'tasks'} onclick={() => (a.tab = 'tasks')}>Görevler <span class="count">{plan.open.length + a.meets.length}</span></button>
      {#if a.settings.waits}
        <button type="button" aria-pressed={tab === 'waits'} onclick={() => (a.tab = 'waits')}>Bekleyenler <span class="count">{waits.length}</span></button>
      {/if}
      <button type="button" aria-pressed={tab === 'rest'} title="Gelecek haftalar, planlanmamışlar ve son günü olmayanlar" onclick={() => (a.tab = 'rest')}>Diğer işler <span class="count">{others.ahead.length + others.loose.length + others.undated.length}</span></button>
    </div>
  </div>
  <div class="inside">
    {#if focus}
      <button type="button" class="resume" aria-label="Odağa dön, {focus.title}" onclick={() => a.open(focus.id)}>
        <span class="res-mark"><Icon name="target" /></span>
        <span class="res-copy flex ell"><span class="res-over">ODAKTA<span class="res-project">{nameOf(focus.projectId)}</span>{#if heading}<span class="under">{heading}</span>{/if}</span><b>{focus.title}</b></span>
        <span class="res-next"><span>Devam et</span><Icon name="arrow" /></span>
      </button>
    {/if}
    <Fit rows={a.settings.rows} row=".line" what={tab === 'waits' ? 'konu' : 'iş'} place="{tab} {a.day}">
    {#if tab === 'waits'}
      <div class="group" data-group="waiting">
        <div class="pair grouphead">
          {@render head('Yanıt beklediklerin', waits.length)}
          <span class="headacts"><button type="button" class="icon" aria-label="Bekleyen ekle" title="Bekleyen ekle" onclick={() => a.add('wait')}><Icon name="plus" /></button></span>
        </div>
        {#each [...waits, ...answered] as wait (wait.id)}<WaitLine {wait} />{:else}<div class="quiet">Yanıt beklediğin bir konu yok.</div>{/each}
      </div>
    {:else if tab === 'rest'}
      {@render far('Gelecek haftalar', others.ahead, farOf)}
      {@render far('Planlanmamış', others.loose, () => '')}
      {@render far('Bu haftanın son günü olmayanları', others.undated)}
      {#if !others.ahead.length && !others.loose.length && !others.undated.length}<div class="quiet">Bu haftanın dışında bekleyen iş yok.</div>{/if}
    {:else}
      {#if plan.late.length}
        <div class="group" data-group="late" role="group" aria-label="Gecikenler">
          <div class="pair grouphead">{@render head('Gecikenler', plan.late.length)}</div>
          {@render work(rowsOf(a.allLate ? lists.late : few.top), a.allLate ? lists.late : few.top, 'late')}
          {#if few.more}
            <div class="morelines">
              <button type="button" class="link" aria-expanded={a.allLate} onclick={() => (a.allLate = !a.allLate)}>
                {a.allLate ? 'Daha az geciken' : `${few.more} geciken daha`} <Icon name={a.allLate ? 'down' : 'right'} />
              </button>
            </div>
          {/if}
        </div>
      {/if}
      <div class={['group', { over: drag.over === 'day' }]} data-group="day" {...zone('day', 'day')} role="group" aria-label={title}>
        <div class="pair grouphead">
          {@render head(title, plan.day.length + a.meets.length)}
          <span class="headacts">
            {#if plan.day.some((t) => canLeave(t, a.day))}
              <button type="button" class="link clear" title="Görevleri bu haftada tut, günlerini kaldır" onclick={() => a.run({ type: 'day.clear', day: a.day })}>Günü boşalt</button>
            {/if}
            <button type="button" class="icon" aria-label="{title} için görev ekle" title="Seçili güne ekle" onclick={() => a.add('task', { day: a.day })}><Icon name="plus" /></button>
          </span>
        </div>
        {@render work(dayRows, lists.day, 'day')}
        {#if !plan.day.length && !a.meets.length}<div class="quiet">{isToday ? 'Bugün için planlı görev yok.' : 'Seçili gün için planlı görev yok.'}</div>{/if}
      </div>
      <div class={['group', { over: drag.over === 'pool' }]} data-group="pool" {...zone('pool', 'pool')} role="group" aria-label="Haftanın diğer işleri">
        <div class="pair grouphead">
          {@render head('Haftanın diğer işleri', plan.pool.length)}
          <span class="headacts"><button type="button" class="icon" aria-label="Haftaya görev ekle" title="Gün seçmeden ekle" onclick={() => a.add('task', { week: a.day })}><Icon name="plus" /></button></span>
        </div>
        {@render work(rowsOf(lists.pool), lists.pool, 'pool')}
        {#if !plan.pool.length}<div class="quiet">{plan.late.length ? 'Başka iş yok.' : plan.open.length ? 'Bu haftaki tüm işler seçili günde.' : 'Açık iş yok.'}</div>{/if}
      </div>
      {#if offered}<Offers offers={a.offers} />{/if}
      {#if plan.done.length || a.met.length}
        <div class="completed" data-group="done">
          <button type="button" class="link" aria-expanded={a.showDone} onclick={() => (a.showDone = !a.showDone)}>
            <Icon name="check" />Tamamlananlar ({plan.done.length + a.met.length}) <Icon name={a.showDone ? 'down' : 'right'} />
          </button>
          {#if a.showDone}{#each plan.done as task (task.id)}<TaskLine {task} />{/each}{#each a.met as meeting (meeting.id + meeting.day)}<MeetLine {meeting} />{/each}{/if}
        </div>
      {/if}
    {/if}
    </Fit>
  </div>
</div>
