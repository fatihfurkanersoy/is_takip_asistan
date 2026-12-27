<script lang="ts">
  // Mesajdaki fotoğraf. Yalnız konuşma açılınca, oturumla ve bu pencere için okunur, diske yazılmaz.
  import type { Post, PostFile } from '../../core/chat/types.ts';
  import { api } from '../lib/bridge.ts';
  import Icon from '../parts/Icon.svelte';
  import { desk } from './chat.svelte.ts';
  import { momentOf } from './said.ts';
  import { viewer } from './viewer.svelte.ts';
  let { post, file }: { post: Post; file: PostFile } = $props();
  let src = $state<string | null>(null), problem = $state<string | null>(null), turn = 0;
  const key = $derived(file.id ?? file.name);
  async function load(room: string, id: string, name: string) {
    const mine = ++turn;
    src = problem = null;
    try {
      const got = await api.chatPhoto(room, id, name);
      if (mine === turn) src = got;
    } catch (error) {
      if (mine === turn) problem = (error as Error).message;
    }
  }
  $effect(() => void load(post.room, post.id, key));
</script>

{#if problem}
  <div class="ch-lost"><span class="ch-file"><Icon name="image" />{file.name}</span><span>{problem}</span><button type="button" class="ch-ghost" onclick={() => load(post.room, post.id, key)}>Yeniden dene</button></div>
{:else}
  <button
    type="button" class="ch-shot" aria-label="{file.name} fotoğrafını büyüt" aria-haspopup="dialog" disabled={!src}
    onclick={(e) => viewer.show({ src: src!, name: file.name, about: `${desk.nameOf(post.from)} · ${momentOf(post.at)} · ${desk.roomOf(post.room)}` }, e.currentTarget)}>
    <span class="ch-frame">{#if src}<img {src} alt="{desk.nameOf(post.from)} gönderdi: {file.name}" draggable="false" onerror={() => { problem = 'Bu görüntü açılamadı.'; }}><span class="ch-zoom"><Icon name="zoom" />Büyüt</span>{:else}<span class="ch-wait">Yükleniyor…</span>{/if}</span>
    <span class="ch-name"><Icon name="image" />{file.name}</span>
  </button>
{/if}
