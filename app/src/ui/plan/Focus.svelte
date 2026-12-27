<script lang="ts">
  import { allSteps, type Task } from '../../core/model.ts';
  import { nextStep, progress } from '../../core/plan.ts';
  import { art } from '../design/cizim.ts';
  import { a, headingOf, iconOf, nameOf } from '../lib/app.svelte.ts';
  import { logTask } from '../lib/logging.ts';
  import { groupMenu, openMenu, stepMenu, taskMenu } from '../lib/menus.ts';
  import Ask from '../parts/Ask.svelte';
  import Entry from '../parts/Entry.svelte';
  import Icon from '../parts/Icon.svelte';
  import IssueChip from '../parts/IssueChip.svelte';
  import LogForm from '../parts/LogForm.svelte';
  import Rival from '../parts/Rival.svelte';
  import RivalMark from '../parts/RivalMark.svelte';
  import TalkChip from '../parts/TalkChip.svelte';
  let { task }: { task: Task } = $props();

  const ART = art('odak');
  const p = $derived(progress(task));
  const next = $derived(nextStep(task));
  const logging = $derived(a.logging?.id === task.id);
  const cancel = () => (a.entry = null);
  const done = (command: Parameters<typeof a.run>[0]) => a.run(command).then((r) => { if (r) a.entry = null; return r; });
  const addSteps = (group: string | null, titles: string[]) => a.run({ type: 'step.add', id: task.id, group, titles });
  async function addGroup(title: string) {
    const r = await a.run({ type: 'group.add', id: task.id, title });
    if (r) a.entry = r.created;
  }
  async function addFirst(titles: string[]) {
    await addSteps(null, titles);
    a.entry = a.state.tasks[task.id]?.steps.at(-1)?.id ?? null;
  }
</script>

<div class="panel closer">
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div class="zoomhead" oncontextmenu={(e) => openMenu(e, task.title, taskMenu(task))}>
    {#if a.settings.drawing}<div class="drawing">{@html ART}</div>{/if}
    <button type="button" class="link" onclick={() => a.leaveZoom()}><Icon name="back" />Hafta planı</button>
    <div class="eyebrow">
      <span class="focus-label"><Icon name="target" /> ODAKTA</span>
      <span class="project-label"><Icon name={iconOf(task.projectId)} />{nameOf(task.projectId)}</span>
      {#if headingOf(task)}<span class="under">{headingOf(task)}</span>{/if}
      {#if task.link}<IssueChip link={task.link} />{/if}
      <RivalMark {task} /><TalkChip {task} />
    </div>
    <h1>{task.title}</h1>
    <div class={['row wrap', { hiding: logging }]}>
      <button type="button" class="solid" aria-expanded={logging && a.logging!.finish} onclick={() => logTask(task.id, true)}><Icon name="check" />İşi bitir</button>
      <button type="button" class="ghost" title="Süre yaz, görev açık kalır" aria-expanded={logging && !a.logging!.finish} onclick={() => logTask(task.id, false)}><Icon name="clock" />Süre yaz</button>
      <button type="button" class="ghost" onclick={() => a.release()}>Odağı bırak</button>
    </div>
    {#if logging}<div class="logging"><LogForm title={task.title} ondone={() => a.leaveZoom()} /></div>{:else}<Ask taskId={task.id} /><Rival {task} />{/if}
  </div>
  <div class="inside zoominside">
    <div class="pair">
      <h2>Kaldığın yer</h2>
      <button type="button" class="icon" aria-label="Kaldığın yeri yaz" title="Kaldığın yeri yaz" onclick={() => (a.entry = 'memo')}><Icon name="edit" /></button>
    </div>
    {#if a.entry === 'memo'}
      <Entry
        hint="Tek cümleyle not bırak" action="Kaydet" value={task.memo?.text ?? ''} oncancel={cancel}
        onsave={(text) => done({ type: 'task.memo', id: task.id, text })} />
    {:else}
      <button type="button" class="memo" onclick={() => (a.entry = 'memo')}>
        {task.memo?.text ?? (next ? `Sonraki adım → ${next.title}` : 'Kısa bir not bırak…')}
      </button>
    {/if}
    <div class="pair sectionline"><h2>Alt adımlar</h2>{#if allSteps(task).length}<span class="count">{p.done}/{p.total}</span>{/if}</div>
    {#each task.steps as g (g.id)}
      <div class="stepgroup">
        {#if a.entry === 'edit:' + g.id}
          <Entry hint="Alt başlık adı" action="Kaydet" value={g.title} oncancel={cancel} onsave={(title) => done({ type: 'group.rename', id: task.id, group: g.id, title })} />
        {:else}
          <!-- svelte-ignore a11y_no_static_element_interactions -->
          <div class="pair" oncontextmenu={(e) => openMenu(e, g.title, groupMenu(task, g))}>
            <b class="ell">{g.title}</b>
            <button type="button" class="icon" aria-label="Adım ekle, {g.title}" title="Alt adım ekle" onclick={() => (a.entry = g.id)}><Icon name="plus" /></button>
          </div>
        {/if}
        {#each g.items as s (s.id)}
          {#if a.entry === 'edit:' + s.id}
            <Entry hint="Alt adım" action="Kaydet" value={s.title} oncancel={cancel} onsave={(title) => done({ type: 'step.edit', id: task.id, step: s.id, title })} />
          {:else}
            <button
              type="button" class={['step', { checked: s.doneAt }]} aria-pressed={!!s.doneAt} oncontextmenu={(e) => openMenu(e, s.title, stepMenu(task, s))}
              onclick={() => a.run({ type: 'step.done', id: task.id, step: s.id, done: !s.doneAt })}>
              <span class="circle">{#if s.doneAt}<Icon name="check" />{/if}</span><span class="copy ell">{s.title}</span>
            </button>
          {/if}
        {/each}
        {#if a.entry === g.id}
          <Entry hint="Yeni alt adım" action="Ekle" keep oncancel={cancel} onsave={(title) => addSteps(g.id, [title])} onlines={(titles) => addSteps(g.id, titles)} />
        {/if}
      </div>
    {/each}
    {#if a.entry === 'group'}
      <Entry hint="Alt başlık adı" action="Ekle" limit={80} oncancel={cancel} onsave={addGroup} />
    {:else if a.entry === 'single'}
      <Entry hint="Yeni alt adım" action="Ekle" oncancel={cancel} onsave={(title) => addFirst([title])} onlines={addFirst} />
    {:else}
      <div class="row wrap toolrow">
        <button type="button" class="link" onclick={() => (a.entry = 'group')}><Icon name="plus" />Alt başlık ekle</button>
        {#if !task.steps.length}<button type="button" class="link" onclick={() => (a.entry = 'single')}><Icon name="plus" />Adım ekle</button>{/if}
      </div>
    {/if}
  </div>
</div>
