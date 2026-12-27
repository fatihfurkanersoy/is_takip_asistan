<script lang="ts">
  import type { ChatSpot } from '../lib/app.svelte.ts';
  import { isPast, linkState, type ChatItem } from '../../core/chat/view.ts';
  import { a } from '../lib/app.svelte.ts';
  import Icon from '../parts/Icon.svelte';
  import { desk } from './chat.svelte.ts';
  import { iconOf, metaOf } from './said.ts';
  /** Tablodaki ve listedeki tek iş. Basınca dayandığı konuşma açılır. */
  let { item, at }: { item: ChatItem; at: ChatSpot['at'] } = $props();
  const now = $derived(linkState(a.state, item)), meta = $derived(metaOf(item, now.state, now.link?.kind ?? null));
</script>

<button
  type="button" class={['ch-entry', { taken: now.state === 'kept', moved: now.state === 'changed' || now.state === 'off', gone: now.state === 'none' && isPast(item, desk.now) }]} data-ref={item.ref} aria-expanded={desk.isOpen(at, item.ref)}
  aria-label="{desk.book.get(item.head).name}, {item.title}{meta ? `, ${meta}` : ''}, {item.count} mesaj" onclick={() => desk.toggle(at, item.ref)}>
  <Icon name={now.state === 'kept' ? 'check' : iconOf(item)} /><span>{item.title}{#if meta}<span class="ch-gap">{' '}</span><em>{meta}</em>{/if}</span>
</button>
