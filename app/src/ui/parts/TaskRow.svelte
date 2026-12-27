<script lang="ts">
  // Proje ekranlarındaki sade görev satırı.
  import { waitingSince, weekOf } from '../../core/dates.ts';
  import type { Task, Wait } from '../../core/model.ts';
  import { a, colorOf, nameOf } from '../lib/app.svelte.ts';
  import { drag, type Cargo } from '../lib/drag.svelte.ts';
  import { flash } from '../lib/flash.ts';
  import { logTask } from '../lib/logging.ts';
  import { openMenu, taskMenu, waitMenu } from '../lib/menus.ts';
  import Ask from './Ask.svelte';
  import Icon from './Icon.svelte';
  import IssueChip from './IssueChip.svelte';
  import LogForm from './LogForm.svelte';
  import Rival from './Rival.svelte';
  import RivalMark from './RivalMark.svelte';
  import Stamp from './Stamp.svelte';
  import TalkChip from './TalkChip.svelte';
  import Tick from './Tick.svelte';
  let { task, wait, ondropbefore }: {
    task?: Task; wait?: Wait;
    /** Verilirse satır tutulup taşınır, üstüne bırakılan da önüne girer. */
    ondropbefore?: (cargo: Cargo) => void;
  } = $props();
  const plan = () => a.run({ type: 'task.plan', id: task!.id, week: weekOf(a.today) });
  const pinned = $derived(!!task && a.focus?.id === task.id);
  const logging = $derived(!!task && !task.doneAt && a.logging?.id === task.id);
</script>

{#if wait}
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div class="task solo" data-flash={a.flash === wait.id || undefined} {@attach flash(wait.id)} oncontextmenu={(e) => openMenu(e, wait.title, waitMenu(wait))}>
    <Tick done={!!wait.doneAt} name={wait.title} onclick={() => a.run({ type: 'wait.done', id: wait.id, done: !wait.doneAt })} />
    <span class={['flex ell', { cross: wait.doneAt }]}>{wait.title}</span>
    {#if !wait.doneAt}<span class="time">{waitingSince(wait.since, a.now)}</span>{/if}
  </div>
{:else if task}
  {@render row(task)}
{/if}

{#snippet row(t: Task)}
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div
    class={['task solo', { logging, over: drag.over === t.id && !drag.has(t.id), dragged: drag.has(t.id) }]} data-flash={a.flash === t.id || undefined} {@attach flash(t.id)} oncontextmenu={(e) => openMenu(e, t.title, taskMenu(t))}
    {...ondropbefore ? { draggable: !logging, ondragstart: (e: DragEvent) => drag.start(e, { kind: 'task', ids: [t.id], projectId: t.projectId }), ondragend: drag.end, ...drag.zone(t.id, ondropbefore) } : {}}>
    <Tick
      done={!!t.doneAt} name={t.title} open={t.doneAt ? undefined : logging && a.logging!.finish}
      onclick={(e) => (t.doneAt ? a.run({ type: 'task.done', id: t.id, done: false }) : e.detail < 2 && logTask(t.id, true))} />
    {#if t.doneAt}
      <span class="flex ell cross">{t.title}</span>
    {:else}
      <button type="button" class="namebtn" onclick={() => (t.week ? a.open(t.id) : plan())}>
        {t.title}<Stamp task={t} />
        {#if t.due && t.due <= a.today}<span class="due"><Icon name="flag" />{t.due === a.today ? 'Bugün son gün' : 'Son günü geçti'}</span>{/if}
      </button>
      {#if ondropbefore && t.link}<IssueChip link={t.link} />{/if}
      <RivalMark task={t} /><TalkChip task={t} />
      <button type="button" class="icon timebtn" aria-label="Süre yaz, {t.title}" title="Süre yaz, görev açık kalır" aria-expanded={logging && !a.logging!.finish} onclick={() => logTask(t.id, false)}><Icon name="clock" /></button>
      {#if t.week}
        <button
          type="button" class="icon pin" style:--pc={colorOf(t.projectId)} aria-label={pinned ? 'Odağa dön' : `Odaklan, ${t.title}`}
          title={pinned ? 'Odağa dön' : `${nameOf(t.projectId)} · Odaklan`} aria-pressed={pinned} onclick={() => a.open(t.id)}><Icon name="target" /></button>
      {:else}
        <button type="button" class="mini" aria-label="Bu haftaya al, {t.title}" onclick={plan}><Icon name="plus" />Bu haftaya al</button>
      {/if}
    {/if}
    {#if logging}<LogForm title={t.title} />{/if}
  </div>
  {#if !t.doneAt && !logging}<Ask taskId={t.id} /><Rival task={t} />{/if}
{/snippet}
