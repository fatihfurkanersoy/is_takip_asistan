<script lang="ts">
  // GitLab’da kapanan iş yerelde kendiliğinden bitmez, işin kendi satırında sorulur. “Bitir” de aynı süre formunu açar.
  import type { Id } from '../../core/model.ts';
  import { a } from '../lib/app.svelte.ts';
  import { logTask } from '../lib/logging.ts';
  import Icon from './Icon.svelte';
  let { taskId }: { taskId: Id } = $props();
  const ask = $derived(a.asks.get(taskId));
</script>

{#if ask}
  <span class="ask">
    <Icon name="git" /><span class="ell">{ask.reason}, bitti mi?</span>
    <button type="button" class="yes" aria-label="Bitir, {ask.title}" onclick={() => logTask(taskId, true)}>Bitir</button>
    <button type="button" class="icon" aria-label="Açık kalsın, {ask.title}" title="Açık kalsın" onclick={() => a.run({ type: 'suggestion.skip', id: ask.id })}><Icon name="x" /></button>
  </span>
{/if}
