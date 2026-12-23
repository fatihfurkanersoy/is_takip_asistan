<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { IconName } from '../design/cizim.ts';
  import Icon from '../parts/Icon.svelte';
  /** Çizelgenin yerine geçen açıklama: bağlantı yok, iş yok, okunuyor. */
  let { icon, title, text, busy = false, children }: { icon: IconName; title: string; text: string; busy?: boolean; children?: Snippet } = $props();
</script>

<div class={['gl-blank', { busy }]} role="status">
  <Icon name={icon} />
  <h2>{title}</h2>
  <p>{text}</p>
  {#if children}<div class="row wrap">{@render children()}</div>{/if}
</div>
