<script lang="ts">
  import type { IconName } from '../design/cizim.ts';
  import Icon from '../parts/Icon.svelte';
  import { desk } from './chat.svelte.ts';
  /** Chat başlığının adı, kendi rengi ve simgesiyle. */
  let { id }: { id: string } = $props();
  const head = $derived(desk.book.get(id));
</script>

<span class="ch-head" style:--pc={head.color}><Icon name={head.icon as IconName} />{head.name}</span>
