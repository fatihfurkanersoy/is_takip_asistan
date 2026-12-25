<script lang="ts">
  import { shortTitle, type Delivery } from '../../core/my-issues.ts';
  import Bar from './Bar.svelte';
  import { menuDue, openDue, projectIdOf, spokenDue, titleOf, toneOf } from './due.ts';
  let { due, more = 0, onmore }: { due: Delivery; more?: number; onmore?: () => void } = $props();
</script>

<Bar projectId={projectIdOf(due)} label={spokenDue(due)} tone={toneOf(due)} {more} rest="{more} teslim daha" onopen={() => openDue(due)} onmenu={(e) => menuDue(e, due)} {onmore}>
  {#if due.mine}<b>#{due.mine.issue.iid}</b> <span>{shortTitle(titleOf(due))}</span>{:else}{titleOf(due)}{/if}
</Bar>
