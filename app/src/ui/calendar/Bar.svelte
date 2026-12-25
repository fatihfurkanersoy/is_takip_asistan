<script lang="ts">
  // Takvimdeki tek satırlık şerit: toplantı ya da teslim. Yerine sığmayanların sayısı sonunda durur.
  import type { Snippet } from 'svelte';
  import type { Id } from '../../core/model.ts';
  import { colorOf } from '../lib/app.svelte.ts';
  let { projectId, label, tone, more = 0, rest = '', onopen, onmenu, onmore, children }: {
    projectId: Id | null;
    /** Ekran okuyucunun okuduğu ve üzerine gelince çıkan tam metin. */
    label: string;
    tone?: string;
    /** Bu şeritten sonra sığmayanlar ve ne oldukları: “2 toplantı daha”. */
    more?: number; rest?: string;
    onopen: () => void; onmenu?: (event: MouseEvent) => void; onmore?: () => void; children: Snippet;
  } = $props();
</script>

<div class="calbar" data-tone={tone} style:--pc={colorOf(projectId)}>
  <button type="button" class="chip" title={label} aria-label={label} onclick={onopen} oncontextmenu={onmenu}>{@render children()}</button>
  {#if more}<button type="button" class="more" title={rest} aria-label={rest} onclick={onmore}>+{more}</button>{/if}
</div>
