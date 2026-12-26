<script lang="ts">
  // Teslim satırları: kaynağının simgesi, adı, projesi ve son günü.
  import { fmtNear } from '../../core/dates.ts';
  import type { Delivery } from '../../core/my-issues.ts';
  import { a, colorOf, iconOf } from '../lib/app.svelte.ts';
  import Icon from '../parts/Icon.svelte';
  import { menuDue, openDue, openTasks, projectIdOf, projectName, spokenDue, titleOf, toneOf } from './due.ts';
  /** `brief` seçili günün listesidir: gün zaten başlıktadır, yalnız geciken görevde yazar. */
  let { dues, brief = false }: { dues: readonly Delivery[]; brief?: boolean } = $props();
</script>

<ul class="duelist">
  {#each dues as d (d.id)}
    {const projectId = $derived(projectIdOf(d)), project = $derived(projectName(d)), tasks = $derived(d.mine ? d.tasks.map((t) => t.title).join(', ') : '')}
    <li class="duerow" data-tone={toneOf(d)}>
      <button type="button" class="dueopen" title={spokenDue(d)} aria-label={spokenDue(d)} onclick={() => openDue(d)} oncontextmenu={(e) => menuDue(e, d)}>
        <Icon name={d.mine ? 'git' : 'flag'} /><span>{d.mine ? `#${d.mine.issue.iid} · ` : ''}{titleOf(d)}</span>
      </button>
      {#if !brief && projectId}
        <button type="button" class="tag" style:--pc={colorOf(projectId)} onclick={() => a.go('projects', projectId)}><Icon name={iconOf(projectId)} /><span>{project}</span></button>
      {:else if !brief && project}<span class="duekind">{project}</span>{/if}
      {#if tasks}<button type="button" class="icon duetask" title="Görevin: {tasks}" aria-label="Görevini göster, {tasks}" onclick={(e) => openTasks(e, d)}><Icon name="flag" /></button>{/if}
      {#if !brief || d.day !== a.day}<span class="time">{fmtNear(d.day, a.today)}</span>{/if}
    </li>
  {/each}
</ul>
