<script lang="ts">
  import { ago } from '../../core/dates.ts';
  import type { Project } from '../../core/model.ts';
  import type { ProjectStatus } from '../../core/status.ts';
  import { a } from '../lib/app.svelte.ts';
  import Icon from './Icon.svelte';
  let { project, status }: { project: Project; status: ProjectStatus } = $props();
</script>

<span class="picon"><Icon name={project.icon} /></span>
<span class="flex"><b>{project.name}</b><span class={['time', { warn: status.stale }]}>{status.at === null ? 'Yeni' : ago(status.at, a.now)}</span></span>
<Icon name="out" />
