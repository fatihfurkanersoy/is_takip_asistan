<script lang="ts">
  import type { Snippet } from 'svelte';
  let { title, hint = '', warn = false, children }: { title: string; hint?: string; warn?: boolean; children?: Snippet } = $props();
</script>

<div class="setting">
  <div class="flex"><b>{title}</b>{#if hint}<span class={['small ell', { warn }]}>{hint}</span>{/if}</div>
  {@render children?.()}
</div>
