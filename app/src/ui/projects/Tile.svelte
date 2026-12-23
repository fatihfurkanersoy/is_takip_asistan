<script lang="ts">
  import { waitingSince } from '../../core/dates.ts';
  import type { Project } from '../../core/model.ts';
  import { nextTask, openWaits } from '../../core/plan.ts';
  import { projectStatus } from '../../core/status.ts';
  import { a } from '../lib/app.svelte.ts';
  import { drag, type Cargo } from '../lib/drag.svelte.ts';
  import { openMenu, projectMenu } from '../lib/menus.ts';
  import Icon from '../parts/Icon.svelte';
  import ProjectHead from '../parts/ProjectHead.svelte';
  import StatusText from '../parts/StatusText.svelte';
  import TaskRow from '../parts/TaskRow.svelte';
  let { project }: { project: Project } = $props();
  const id = $derived(project.id);
  const status = $derived(projectStatus(a.state, id, a.now));
  const next = $derived(nextTask(a.state, id, a.today));
  const wait = $derived(a.settings.waits ? openWaits(a.state).find((w) => w.projectId === id) : undefined);
  const open = () => a.go('projects', id);
  const drop = ({ ids: [moved] }: Cargo) => { if (moved !== id) void a.run({ type: 'project.move', id: moved!, before: id }); };
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
  class={['tile panel', { over: drag.over === id && !drag.has(id), dragged: drag.has(id) }]} style:--pc={project.color} draggable="true"
  ondragstart={(e) => drag.start(e, { kind: 'project', ids: [id], projectId: id })} ondragend={drag.end} {...drag.zone(id, drop, (cargo) => cargo.kind === 'project')} oncontextmenu={(e) => openMenu(e, project.name, projectMenu(project))}>
  <button type="button" class="phead" onclick={open}><ProjectHead {project} {status} /></button>
  <div class="summary"><span class="cap">Son durum</span><StatusText {status} /></div>
  <div class="tile-end">
    <div class="pair">
      <span class="cap">Sırada</span>
      {#if wait}
        <button type="button" class="link small" title={wait.title} onclick={open}><Icon name="wait" />{waitingSince(wait.since, a.now)} bekliyor</button>
      {/if}
    </div>
    {#if next}<TaskRow task={next} />{:else}<button type="button" class="link" onclick={open}>Projeyi aç <Icon name="arrow" /></button>{/if}
  </div>
</div>
