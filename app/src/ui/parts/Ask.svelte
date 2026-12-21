<script lang="ts">
  // GitLab’da kapanan iş yerelde kendiliğinden bitmez, işin kendi satırında sorulur.
  import type { Id } from '../../core/model.ts';
  import { a } from '../lib/app.svelte.ts';
  import Icon from './Icon.svelte';
  let { taskId }: { taskId: Id } = $props();
  const ask = $derived(a.asks.get(taskId));
</script>

{#if ask}
  <span class="ask">
    <Icon name="git" /><span class="ell">{ask.reason}, bitti mi?</span>
    <button type="button" class="yes" aria-label="Bitir, {ask.title}" onclick={() => a.run({ type: 'suggestion.take', id: ask.id })}>Bitir</button>
    <button type="button" class="icon" aria-label="Açık kalsın, {ask.title}" title="Açık kalsın" onclick={() => a.run({ type: 'suggestion.skip', id: ask.id })}><Icon name="x" /></button>
  </span>
{/if}
