<script lang="ts">
  import { tick } from 'svelte';
  import { flip } from 'svelte/animate';
  import { dayName, fmtRange, weekName, weekOf } from '../../core/dates.ts';
  import type { Id } from '../../core/model.ts';
  import { answeredWaits, blocks, foremost, landing, openWaits, stepped, type Block, type PlannedTask } from '../../core/plan.ts';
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
  const tab = $derived(a.settings.waits ? a.tab : 'tasks');
  // Öneriler yalnız içinde bulunulan haftada görünür.
  const offered = $derived(weekOf(a.day) === weekOf(a.today) && a.offers.fresh.length + a.offers.old.length + a.offers.skipped.length > 0);
  const heading = $derived(focus && headingOf(focus));
  type Place = 'late' | 'day' | 'pool';
  const lists = $derived<Record<Place, Block[]>>({ late: blocks(a.state, plan.late), day: blocks(a.state, plan.day), pool: blocks(a.state, plan.pool) });
  const few = $derived(foremost(lists.late));
  const move = { duration: () => ms(200) };

  /** Ekrandaki satırlar: iki ve daha çok görevi olan başlığın kendi satırı da vardır. */
  type Row = { key: string; block: Block; task: PlannedTask | null; inside: boolean };
  const rowsOf = (list: readonly Block[]): Row[] => list.flatMap((block) => {
    const inside = !!block.section && block.tasks.length > 1;
    return [...(inside ? [{ key: `başlık ${block.section!.id}`, block, task: null, inside }] : []), ...block.tasks.map((task) => ({ key: task.id, block, task, inside }))];
  });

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
  /** Geçmişe iş konmaz, gecikenlerin yalnız sırası değişir. Son günü geçen iş gününü bırakınca da gecikmiştir, diğer işlere girmez. */
  const zone = (key: string, place: Place, target: Id | null = null) => drag.zone(key, (cargo) => drop(cargo, place, target), (cargo) => {
    const late = placeOf(cargo) === 'late';
    return place === 'late' ? late : place === 'day' || !late || !cargo.ids.every(overdue);
  });
</script>

{#snippet head(name: string, count: number)}<h3>{name}<span>{count}</span></h3>{/snippet}
{#snippet work(list: readonly Block[], place: Place)}
  {#each rowsOf(list) as { key, block, task, inside } (key)}
    <div class={['rowbox', { inblock: inside }]} style:--pc={inside ? colorOf(block.section!.projectId) : undefined} animate:flip={move} in:receive|local={{ key }} out:send|local={{ key }}>
      {#if task}
        <TaskLine {task} {inside} drops={zone(task.id, place, task.id)} onkeydown={(e) => reorder(e, list, task.id)} />
      {:else}
        <BlockHead section={block.section!} tasks={block.tasks} assigned={place === 'day'} over={drag.over === place + block.section!.id} drops={zone(place + block.section!.id, place, block.tasks[0]!.id)} />
      {/if}
    </div>
  {/each}
{/snippet}

<div class="panel weekwork">
  <div class="ribbon">
    {#if a.settings.drawing && !a.blank}<div class="drawing">{@html ART}</div>{/if}
    <div class="row weektitle"><h1>{weekName(a.day, a.today)}</h1><span>{fmtRange(a.day)}</span></div>
    <div class="workbar">
      <button type="button" aria-pressed={tab === 'tasks'} onclick={() => (a.tab = 'tasks')}>Görevler <span class="count">{plan.open.length + a.meets.length}</span></button>
      {#if a.settings.waits}
        <button type="button" aria-pressed={tab === 'waits'} onclick={() => (a.tab = 'waits')}>Bekleyenler <span class="count">{waits.length}</span></button>
      {/if}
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
          <button type="button" class="icon" aria-label="Bekleyen ekle" title="Bekleyen ekle" onclick={() => a.add('wait')}><Icon name="plus" /></button>
        </div>
        {#each [...waits, ...answered] as wait (wait.id)}<WaitLine {wait} />{:else}<div class="quiet">Yanıt beklediğin bir konu yok.</div>{/each}
      </div>
    {:else}
      {#if plan.late.length}
        <div class="group" data-group="late" role="group" aria-label="Gecikenler">
          <div class="pair grouphead">{@render head('Gecikenler', plan.late.length)}</div>
          {@render work(a.allLate ? lists.late : few.top, 'late')}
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
          {#if plan.day.length}
            <button type="button" class="link clear" title="Görevleri bu haftada tut, günlerini kaldır" onclick={() => a.run({ type: 'day.clear', day: a.day })}>Günü boşalt</button>
          {/if}
          <button type="button" class="icon" aria-label="{title} için görev ekle" title="Seçili güne ekle" onclick={() => a.add('task', { day: a.day })}><Icon name="plus" /></button>
        </div>
        {#each a.meets as meeting (meeting.id)}
          <div class="rowbox" animate:flip={move} in:receive|local={{ key: meeting.id }} out:send|local={{ key: meeting.id }}><MeetLine {meeting} /></div>
        {/each}
        {@render work(lists.day, 'day')}
        {#if !plan.day.length && !a.meets.length}<div class="quiet">{isToday ? 'Bugün için planlı görev yok.' : 'Seçili gün için planlı görev yok.'}</div>{/if}
      </div>
      <div class={['group', { over: drag.over === 'pool' }]} data-group="pool" {...zone('pool', 'pool')} role="group" aria-label="Haftanın diğer işleri">
        <div class="pair grouphead">
          {@render head('Haftanın diğer işleri', plan.pool.length)}
          <button type="button" class="icon" aria-label="Haftaya görev ekle" title="Gün seçmeden ekle" onclick={() => a.add('task', { week: a.day })}><Icon name="plus" /></button>
        </div>
        {@render work(lists.pool, 'pool')}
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
