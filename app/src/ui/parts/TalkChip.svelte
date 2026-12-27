<script lang="ts">
  // Görevin kaynağı olan Chat konuşması. Basınca konuşma Chat’te açılır, birden çoksa hangisi olduğu seçilir.
  import type { Task } from '../../core/model.ts';
  import { openMenu, talksOf } from '../lib/menus.ts';
  import Icon from './Icon.svelte';
  let { task, plain = false }: { task: Pick<Task, 'id' | 'title'>; plain?: boolean } = $props();
  const talks = $derived(talksOf(task.id));
</script>

{#if talks.length}
  <button
    type="button" class={['issue', { plain }]} aria-label="Chat’teki {talks.length > 1 ? `${talks.length} konuşma` : 'konuşma'}, {task.title}" title="Chat’teki konuşmayı aç" aria-haspopup={talks.length > 1 ? 'menu' : undefined}
    onclick={(e) => (talks.length > 1 ? openMenu(e, `Chat’teki konuşmalar, ${task.title}`, talks) : talks[0]!.run())}><Icon name="chat" />{talks.length > 1 ? talks.length : ''}</button>
{/if}
