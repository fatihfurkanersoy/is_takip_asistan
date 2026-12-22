<script lang="ts">
  import { tick } from 'svelte';
  import { flip } from 'svelte/animate';
  import { dayName, fmtRange, weekName, weekOf } from '../../core/dates.ts';
  import type { Id } from '../../core/model.ts';
  import { answeredWaits, openWaits, type PlannedTask } from '../../core/plan.ts';
  import { art } from '../design/cizim.ts';
  import { a, nameOf } from '../lib/app.svelte.ts';
  import { drag } from '../lib/drag.svelte.ts';
  import { ms, receive, send } from '../lib/motion.ts';
  import Icon from '../parts/Icon.svelte';
  import Offer from './Offer.svelte';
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
  // Öneriler yalnız içinde bulunulan haftada görünür: en son değişen üçü, istenirse kalanı ve eskiler.
  const SHOWN = 3;
  const { fresh, old } = $derived(weekOf(a.day) === weekOf(a.today) ? a.offers : { fresh: [], old: [] });
  const move = { duration: () => ms(200) };

  /** Alt ve ok tuşlarıyla sıralama: sürüklemenin klavye karşılığı. */
  function reorder(event: KeyboardEvent, list: PlannedTask[], id: Id) {
    const step = { ArrowUp: -1, ArrowDown: 1 }[event.key], from = event.target as HTMLElement;
    if (!event.altKey || !step) return;
    event.preventDefault();
    const at = list.findIndex((t) => t.id === id) + step;
    if (at < 0 || at >= list.length) return;
    const before = step < 0 ? list[at]!.id : (list[at + 1]?.id ?? null);
    // Satır yer değiştirince tarayıcı odağı bırakır, geri verilir.
    void a.run({ type: 'task.plan', id, before }).then(tick).then(() => from.focus({ preventScroll: true }));
  }
  function drop(id: Id, toDay: boolean, before: Id | null) {
    if (id === before) return;
    const inDay = plan.day.some((t) => t.id === id);
    void a.run({ type: 'task.plan', id, before, ...(toDay ? { day: a.day } : inDay ? { day: null } : {}) });
  }
</script>

{#snippet head(name: string, count: number)}<h3>{name}<span>{count}</span></h3>{/snippet}

<div class="panel weekwork">
  <div class="ribbon">
    {#if a.settings.drawing && !a.blank}<div class="drawing">{@html ART}</div>{/if}
    <div class="row weektitle"><h1>{weekName(a.day, a.today)}</h1><span>{fmtRange(a.day)}</span></div>
    <div class="workbar">
      <button type="button" aria-pressed={tab === 'tasks'} onclick={() => (a.tab = 'tasks')}>Görevler <span class="count">{plan.open.length}</span></button>
      {#if a.settings.waits}
        <button type="button" aria-pressed={tab === 'waits'} onclick={() => (a.tab = 'waits')}>Bekleyenler <span class="count">{waits.length}</span></button>
      {/if}
    </div>
  </div>
  <div class="inside">
    {#if focus}
      <button type="button" class="resume" aria-label="Odağa dön, {focus.title}" onclick={() => a.open(focus.id)}>
        <span class="res-mark"><Icon name="target" /></span>
        <span class="res-copy flex ell"><span class="res-over">ODAKTA<span class="res-project">{nameOf(focus.projectId)}</span></span><b>{focus.title}</b></span>
        <span class="res-next"><span>Devam et</span><Icon name="arrow" /></span>
      </button>
    {/if}
    {#if tab === 'waits'}
      <div class="group" data-group="waiting">
        <div class="pair grouphead">
          {@render head('Yanıt beklediklerin', waits.length)}
          <button type="button" class="icon" aria-label="Bekleyen ekle" title="Bekleyen ekle" onclick={() => a.add('wait')}><Icon name="plus" /></button>
        </div>
        {#each [...waits, ...answered] as wait (wait.id)}<WaitLine {wait} />{:else}<div class="quiet">Yanıt beklediğin bir konu yok.</div>{/each}
      </div>
    {:else}
      <div class={['group', { over: drag.over === 'day' }]} data-group="day" {...drag.zone('day', (id) => drop(id, true, null))} role="group" aria-label={title}>
        <div class="pair grouphead">
          {@render head(title, plan.day.length)}
          {#if plan.day.length}
            <button type="button" class="link clear" title="Görevleri bu haftada tut, günlerini kaldır" onclick={() => a.run({ type: 'day.clear', day: a.day })}>Günü boşalt</button>
          {/if}
          <button type="button" class="icon" aria-label="{title} için görev ekle" title="Seçili güne ekle" onclick={() => a.add('task', { day: a.day })}><Icon name="plus" /></button>
        </div>
        {#each plan.day as task (task.id)}
          <div class="rowbox" animate:flip={move} in:receive|local={{ key: task.id }} out:send|local={{ key: task.id }}><TaskLine {task} ondropbefore={(id) => drop(id, true, task.id)} onkeydown={(e) => reorder(e, plan.day, task.id)} /></div>
        {:else}
          <div class="quiet">{isToday ? 'Bugün için planlı görev yok.' : 'Seçili gün için planlı görev yok.'}</div>
        {/each}
      </div>
      <div class={['group', { over: drag.over === 'pool' }]} data-group="pool" {...drag.zone('pool', (id) => drop(id, false, null))} role="group" aria-label="Haftanın diğer işleri">
        <div class="pair grouphead">
          {@render head('Haftanın diğer işleri', plan.pool.length)}
          <button type="button" class="icon" aria-label="Haftaya görev ekle" title="Gün seçmeden ekle" onclick={() => a.add('task', { week: a.day })}><Icon name="plus" /></button>
        </div>
        {#each plan.pool as task (task.id)}
          <div class="rowbox" animate:flip={move} in:receive|local={{ key: task.id }} out:send|local={{ key: task.id }}><TaskLine {task} ondropbefore={(id) => drop(id, false, task.id)} onkeydown={(e) => reorder(e, plan.pool, task.id)} /></div>
        {:else}
          <div class="quiet">{plan.open.length ? 'Bu haftaki tüm işler seçili günde.' : 'Açık iş yok.'}</div>
        {/each}
        {#each a.allOffers ? fresh : fresh.slice(0, SHOWN) as offer (offer.id)}<Offer {offer} />{/each}
        {#if fresh.length > SHOWN || old.length}
          <div class="moreoffers">
            {#if fresh.length > SHOWN}
              <button type="button" class="link" aria-expanded={a.allOffers} onclick={() => (a.allOffers = !a.allOffers)}>
                {a.allOffers ? 'Daha az öneri' : `${fresh.length - SHOWN} öneri daha`} <Icon name={a.allOffers ? 'down' : 'right'} />
              </button>
            {/if}
            {#if old.length}
              <button type="button" class="link" title="30 günden uzun süredir değişmeyen işler" aria-expanded={a.oldOffers} onclick={() => (a.oldOffers = !a.oldOffers)}>
                {old.length} eski öneri <Icon name={a.oldOffers ? 'down' : 'right'} />
              </button>
            {/if}
          </div>
        {/if}
        {#if a.oldOffers}{#each old as offer (offer.id)}<Offer {offer} />{/each}{/if}
      </div>
      {#if plan.done.length}
        <div class="completed" data-group="done">
          <button type="button" class="link" aria-expanded={a.showDone} onclick={() => (a.showDone = !a.showDone)}>
            <Icon name="check" />Tamamlananlar ({plan.done.length}) <Icon name={a.showDone ? 'down' : 'right'} />
          </button>
          {#if a.showDone}{#each plan.done as task (task.id)}<TaskLine {task} />{/each}{/if}
        </div>
      {/if}
    {/if}
  </div>
</div>
