<script lang="ts">
  // Aynı başlığın görevlerini bir arada tutan satır. Tutulunca bütün görevleri birlikte taşınır.
  import { dayName, fmtShort } from '../../core/dates.ts';
  import type { Section } from '../../core/model.ts';
  import { canLeave, type PlannedTask } from '../../core/plan.ts';
  import { a, iconOf, nameOf } from '../lib/app.svelte.ts';
  import { drag, type Cargo, type Zone } from '../lib/drag.svelte.ts';
  import { land } from '../lib/moves.ts';
  import Icon from '../parts/Icon.svelte';
  import IssueChip from '../parts/IssueChip.svelte';
  let { section, tasks, assigned, over, drops }: { section: Section; tasks: PlannedTask[]; assigned: boolean; over: boolean; drops: Zone } = $props();
  const isToday = $derived(a.day === a.today);
  const move = $derived(assigned ? 'Hafta listesine bırak' : isToday ? 'Bugüne al' : `${dayName(a.day)} gününe al`);
  const cargo = $derived<Cargo>({ kind: 'section', ids: tasks.map((t) => t.id), projectId: section.projectId });
</script>

<div
  class={['blockhead', { over: over && !drag.has(tasks[0]!.id), dragged: drag.cargo?.kind === 'section' && drag.has(tasks[0]!.id) }]} draggable="true" role="group" aria-label={section.title}
  ondragstart={(e) => drag.start(e, cargo)} ondragend={drag.end} {...drops}>
  <Icon name="layers" />
  <span class="blockname"><b class="ell">{section.title}</b><span class="count">{tasks.length}</span>{#if section.link}<IssueChip link={section.link} />{/if}</span>
  {#if !assigned || tasks.some((t) => canLeave(t, a.day))}
    <button
      type="button" class="movejob" aria-label="{move}, {section.title} başlığının işleri" title="{move}, {tasks.length} iş"
      onclick={() => land(cargo, { day: assigned ? null : a.day })}>
      <Icon name={assigned ? 'down' : 'up'} /><span>{assigned ? 'Günü kaldır' : isToday ? 'Bugüne al' : fmtShort(a.day)}</span>
    </button>
  {/if}
  <button type="button" class="tag" onclick={() => a.go('projects', section.projectId)}><Icon name={iconOf(section.projectId)} /><span>{nameOf(section.projectId)}</span></button>
</div>
