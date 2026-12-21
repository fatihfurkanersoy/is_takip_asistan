<script lang="ts">
  import type { Task } from '../../core/model.ts';
  import { progress } from '../../core/plan.ts';
  import Icon from './Icon.svelte';
  let { task }: { task: Pick<Task, 'steps'> } = $props();
  const p = $derived(progress(task));
</script>

{#if p.total}<span class="stamp"><Icon name="steps" />{p.done}/{p.total}</span>{/if}
