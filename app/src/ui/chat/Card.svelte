<script lang="ts">
  // Öne çıkan tek iş: neden önde olduğu, kısa özeti ve en önemli eylemi.
  import { isPast, linkState, type ChatItem } from '../../core/chat/view.ts';
  import { a } from '../lib/app.svelte.ts';
  import Icon from '../parts/Icon.svelte';
  import Acts from './Acts.svelte';
  import { desk } from './chat.svelte.ts';
  import HeadName from './HeadName.svelte';
  import { iconOf, reasonOf, titleOf } from './said.ts';
  let { item }: { item: ChatItem } = $props();
  const open = $derived(desk.isOpen('card', item.ref)), replies = $derived(item.count - 1), state = $derived(linkState(a.state, item).state);
</script>

<article class={['ch-focus', { open }]} style:--pc={desk.book.get(item.head).color} data-ref={item.ref}>
  <div class="ch-row"><span class={['ch-kind', { gone: state === 'none' && isPast(item, desk.now) }]}><Icon name={state === 'changed' ? 'refresh' : iconOf(item)} />{reasonOf(item, state)}</span><HeadName id={item.head} /></div>
  <div><h3>{titleOf(item)}</h3><p>{item.summary}</p></div>
  <Acts {item} at="card {item.ref}">
    <button type="button" class="ch-ghost ch-more" aria-expanded={open} onclick={() => desk.toggle('card', item.ref)}>
      <Icon name={item.photo ? 'image' : 'chat'} />{item.photo ? 'Fotoğraf · ' : ''}{replies ? `${replies} yorum` : 'Kaynak'}<span class="ch-turn"><Icon name="fold" /></span>
    </button>
  </Acts>
</article>
