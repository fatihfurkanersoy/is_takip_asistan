<script lang="ts">
  // Tek mesaj ya da yorum: gönderen, saat, metin, dosyalar.
  import { isImage, piecesOf } from '../../core/chat/message.ts';
  import { marksIn } from '../../core/chat/search.ts';
  import type { Post } from '../../core/chat/types.ts';
  import { openLink } from '../lib/menus.ts';
  import Icon from '../parts/Icon.svelte';
  import { desk } from './chat.svelte.ts';
  import { momentOf, sizeOf } from './said.ts';
  import Shot from './Shot.svelte';
  let { post, words = [], reply = false, note = null, found = false }: {
    post: Post;
    /** Aramada bulunan sözcükler. */
    words?: readonly string[]; reply?: boolean;
    /** Gönderenin yanındaki kısa bilgi: “Saat kesinleşti”. */
    note?: string | null;
    /** Aramadan gelinen mesaj. */
    found?: boolean;
  } = $props();
  const TONES = 7;
  const name = $derived(desk.nameOf(post.from)), tone = $derived([...post.from].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 9973, 7) % TONES);
</script>

<div class={['ch-msg', { reply, found }]} data-post={post.id}>
  <span class="ch-initial" data-tone={tone} aria-hidden="true">{name[0]!.toLocaleUpperCase('tr-TR')}</span>
  <div>
    <div class="ch-from"><b>{name}</b><time datetime={new Date(post.at).toISOString()}>{momentOf(post.at)}</time>{#if post.edited - post.at > 60_000 && !post.locked}<span class="ch-dim">düzenlendi</span>{/if}{#if note}<span class="ch-ok">{note}</span>{/if}</div>
    {#if post.locked}<p class="ch-dim">Bu mesaj uçtan uca şifreli, Asistan okuyamaz.</p>
    {:else if post.text}<p class="ch-text">{#each piecesOf(post.text, marksIn(post.text, words)) as p, i (i)}{#if p.kind === 'link'}<button type="button" class="ch-link" title={p.text} onclick={() => openLink(p.text)}>{p.text}</button>{:else if p.kind === 'tag'}<span class="ch-tag">{p.text}</span>{:else if p.kind === 'mark'}<mark>{p.text}</mark>{:else}{p.text}{/if}{/each}</p>{/if}
    {#each post.files as f (f.id ?? f.name)}
      {#if isImage(f) && desk.prefs?.photos}<Shot {post} file={f} />
      {:else}<span class="ch-file" title={isImage(f) ? 'Fotoğraf yükleme Özelleştir’de kapalı' : 'Dosyanın içeriği bu bilgisayara alınmaz'}><Icon name={isImage(f) ? 'image' : 'clip'} /><span>{#each piecesOf(f.name, marksIn(f.name, words)) as p, i (i)}{#if p.kind === 'mark'}<mark>{p.text}</mark>{:else}{p.text}{/if}{/each}</span>{#if f.size}<small>{sizeOf(f.size)}</small>{/if}</span>{/if}
    {/each}
  </div>
</div>
