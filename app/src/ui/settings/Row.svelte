<script lang="ts">
  import type { Snippet } from 'svelte';
  let { title, hint = '', warn = false, long = false, children }: {
    title: string; hint?: string; warn?: boolean;
    /** Açıklama tek satıra sığmıyor, kesilmeden alt alta yazılır. */
    long?: boolean; children?: Snippet;
  } = $props();
</script>

<div class="setting">
  <div class="flex"><b>{title}</b>{#if hint}<span class={['small', { ell: !long, warn }]}>{hint}</span>{/if}</div>
  {@render children?.()}
</div>
