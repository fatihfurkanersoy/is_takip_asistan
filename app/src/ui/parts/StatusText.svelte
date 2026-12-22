<script lang="ts">
  // Kullanıcının son cümlesi. Dışarıdan okunan bilgi ayrı satırda, kaynağıyla durur.
  import type { ProjectStatus } from '../../core/status.ts';
  import Icon from './Icon.svelte';
  let { status }: { status: ProjectStatus } = $props();
  const outside = $derived(['push', 'merge', 'issue', 'ai'].includes(status.source));
</script>

{#if outside}
  <span class="origin"><Icon name={status.source === 'ai' ? 'spark' : 'git'} /></span>{status.text}
{:else}
  {status.text || 'Nerede kaldığın henüz yazılmadı.'}{#if status.progress}<span class="origin">&nbsp;· {status.progress}</span>{/if}
{/if}
{#if status.aside}<span class="aside"><Icon name={status.aside.kind === 'ai' ? 'spark' : 'git'} />{status.aside.text}</span>{/if}
