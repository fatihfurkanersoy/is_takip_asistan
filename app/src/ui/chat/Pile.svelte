<script lang="ts">
  // Kartlara sığmayan işlerin sık listesi. Geniş yerde iki sütundur, açılan konuşma basılan satırın hemen altına girer.
  import type { Snippet } from 'svelte';
  import type { ChatItem } from '../../core/chat/view.ts';
  import Icon from '../parts/Icon.svelte';
  import { desk } from './chat.svelte.ts';
  import Entry from './Entry.svelte';
  import HeadName from './HeadName.svelte';
  let { items, opened, panel, rest }: {
    items: ChatItem[];
    /** Listeden açılan iş. */
    opened: ChatItem | null; panel: Snippet<[ChatItem]>;
    /** Listenin sonundaki “8 konu daha” düğmesi. */
    rest?: Snippet;
  } = $props();
</script>

<ul class="ch-board ch-pile">
  {#each items as i (i.ref)}
    <li style:--pc={desk.book.get(i.head).color}>
      <Entry item={i} at="more" />
      {#if i.kind === 'task'}
        <span class="ch-quick">
          <button type="button" class="icon" aria-label="Çözüldü, {i.title}" title="Çözüldü" onclick={() => desk.put(i, 'solved')}><Icon name="check" /></button>
          <button type="button" class="icon" aria-label="Geç, {i.title}" title="Geç" onclick={() => desk.put(i, 'skipped')}><Icon name="x" /></button>
        </span>
      {/if}
      <HeadName id={i.head} />
    </li>
    {#if opened?.ref === i.ref}<li class="ch-under">{@render panel(i)}</li>{/if}
  {/each}
  {#if rest}<li class="ch-under">{@render rest()}</li>{/if}
</ul>
