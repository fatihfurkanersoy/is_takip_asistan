<script lang="ts">
  // Görevle aynı adı taşıyan başka bir GitLab işi var. Bağ değişmedi, basınca işler görevin altında açılır.
  import type { Task } from '../../core/model.ts';
  import { a } from '../lib/app.svelte.ts';
  import Icon from './Icon.svelte';
  let { task }: { task: Pick<Task, 'id' | 'title' | 'doneAt'> } = $props();
  const found = $derived(a.rivals.get(task.id)), numbers = $derived(found?.issues.map((x) => `#${x.link.iid}`).join(', '));
  const label = $derived(found?.link ? `${numbers} işi de eşleşiyor. Görev hâlâ #${found.link.iid} işine bağlı` : `Bu göreve ${found?.issues.length} GitLab işi uyuyor: ${numbers}`);
</script>

{#if found}
  <button type="button" class="rivalmark" aria-label="{label}, {task.title}" title={label} aria-expanded={a.rival === task.id} onclick={() => (a.rival = a.rival === task.id ? null : task.id)}><Icon name="git" />+{found.issues.length}</button>
{/if}
