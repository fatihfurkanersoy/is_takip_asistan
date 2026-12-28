<script lang="ts">
  // Arama sonuçları, özetin yerinde ve en yeniden eskiye. Yalnız bu bilgisayardaki arşive bakar.
  import type { ChatHit } from '../../core/chat/box.ts';
  import { rangeText } from '../../core/chat/ask.ts';
  import { isImage, piecesOf } from '../../core/chat/message.ts';
  import { isEmpty, marksIn, soughtIn, type Part } from '../../core/chat/search.ts';
  import { dayAt, fmtFar } from '../../core/dates.ts';
  import { a } from '../lib/app.svelte.ts';
  import Icon from '../parts/Icon.svelte';
  import { desk, FILES } from './chat.svelte.ts';
  import HeadName from './HeadName.svelte';
  import PostActs from './PostActs.svelte';
  import { momentOf } from './said.ts';
  import Source from './Source.svelte';
  let { onretry }: {
    /** Geçmişi taratacak cümleyi hazırlar, göndermek kullanıcıya kalır. */
    onretry: () => void;
  } = $props();
  const q = $derived(desk.query), found = $derived(desk.found), words = $derived(soughtIn(q)), asked = $derived(desk.asked), best = $derived(found?.best ?? null);
  const names = (ids: string[], name: (id: string) => string) => ids.map(name).join(' ya da ');
  /** Aranan söz tırnak içinde yazılır. Kullanıcının tırnağı ikinci kez eklenmez. */
  const quoted = (words: string) => (/["“”]/.test(words) ? words.replace(/["“”]([^"“”]*)["“”]?/g, '“$1”') : `“${words}”`);
  /** Uygulanan koşullar. Her biri tek başına kalkar. */
  const parts = $derived(([
    q.quick && ['quick', q.quick === 'me' ? '@ben' : q.quick === 'all' ? '@all' : 'Özel'], q.text.trim() && ['text', quoted(q.text.trim())], q.any.length && ['any', q.any.map((g) => names(g, quoted)).join(' · ')],
    (q.not.length || q.notFrom.length || q.notRooms.length) && ['not', `Hariç: ${[...q.not.map(quoted), ...q.notFrom.map((x) => desk.nameOf(x)), ...q.notRooms.map((x) => desk.roomOf(x))].join(', ')}`], q.from.length && ['from', `Gönderen: ${names(q.from, (x) => desk.nameOf(x))}`], q.with.length && ['with', `Konuştuğum: ${names(q.with, (x) => desk.nameOf(x))}`],
    q.tagged.length && ['tagged', `Etiketlenen: ${names(q.tagged, (x) => desk.nameOf(x))}`], q.rooms.length && ['rooms', names(q.rooms, (x) => desk.roomOf(x))], q.heads.length && ['heads', `Başlık: ${names(q.heads, (x) => desk.book.get(x).name)}`],
    q.projects.length && ['projects', `Asistan: ${names(q.projects, (x) => a.project(x)?.name ?? 'Projesiz')}`], (q.since || q.until) && ['dates', q.since && q.until ? rangeText(q.since, q.until) : q.since ? `${fmtFar(q.since, desk.today)} ve sonrası` : `${fmtFar(q.until!, desk.today)} ve öncesi`],
    q.kept && ['kept', 'Yalnız sakladıklarım'],
    q.file && ['file', FILES.find(([id]) => id === q.file)?.[1] ?? `.${q.file.replace(/^\./, '')}`],
  ] as ([Part, string] | false | null | '' | 0)[]).filter((x) => !!x));
  const CLASH: Record<Part, string> = { quick: '', text: 'Yazılan metni kaldır', any: 'Seçenekleri kaldır', not: 'Hariç tutulanları kaldır', from: 'Göndereni kaldır', with: 'Konuştuğum kişiyi kaldır', tagged: 'Etiketleneni kaldır', rooms: 'Kanalı kaldır', heads: 'Başlığı kaldır', projects: 'Projeyi kaldır', dates: 'Tarihi kaldır', file: 'Ek türünü kaldır', kept: 'Saklananlar koşulunu kaldır' };
  const loosen = $derived(found?.clash ? (found.clash === 'quick' ? `${q.quick === 'me' ? '@ben' : q.quick === 'all' ? '@all' : 'Özel'} filtresini kaldır` : CLASH[found.clash]) : '');
  const idOf = (h: Extract<ChatHit, { kind: 'post' }>) => `${h.post.room}/${h.post.id}`;
  let why = $state(false);
</script>

{#snippet marked(text: string)}{#each piecesOf(text, marksIn(text, words)) as p, i (i)}{#if p.kind === 'mark'}<mark>{p.text}</mark>{:else if p.kind === 'tag'}<span class="ch-tag">{p.text}</span>{:else}{p.text}{/if}{/each}{/snippet}

<div class="ch-found">
  <div class="ch-title">
    <h4 role="status">{!found ? 'Aranıyor…' : isEmpty(q) ? `Tüm mesajlar · ${found.total.toLocaleString('tr-TR')}` : found.total ? `${found.total.toLocaleString('tr-TR')} mesaj` : asked?.asked.period ? `${asked.asked.period} bulunamadı` : 'Bu bilgisayardaki arşivde bulunamadı'}</h4>
    <div class="ch-tools">
      {#if !isEmpty(q)}<button type="button" class="ch-ghost" onclick={() => desk.keepSearch()}>Aramayı kaydet</button><button type="button" class="ch-ghost" onclick={() => desk.clear()}>Temizle</button>{/if}
    </div>
  </div>
  {#if parts.length}<div class="ch-chips" role="group" aria-label="Arama koşulları">{#each parts as [part, name] (part)}<button type="button" class="ch-chip" aria-label="{name}, kaldır" onclick={() => desk.drop(part)}>{name}<Icon name="x" /></button>{/each}</div>{/if}
  {#if asked?.problem}<p class="ch-hint">Yapay zekâ yanıt vermedi: {asked.problem} Soru kurallarla okundu, koşulları düzeltebilirsin.</p>{/if}
  {#if asked && asked.asked.choices.length > 1}
    <div class="ch-ask2"><span>Hangisi?</span>{#each asked.asked.choices as id (id)}<button type="button" class="ch-btn" onclick={() => desk.choosePerson(id)}>{desk.nameOf(id)}<small>@{desk.people.get(id)?.username}</small></button>{/each}</div>
  {/if}
  {#if best && found?.total}
    <div class="ch-best">
      <span class="ch-kind">{best.later ? 'Bulabildiğim geçerli sürüm' : 'Bulabildiğim son sürüm'}</span>
      <h3><Icon name="clip" />{best.file}</h3>
      <p>{desk.nameOf(best.from)} · {momentOf(best.at)} · {desk.roomOf(best.room)}</p>
      {#if why}<blockquote>{best.why}</blockquote>{/if}
      <div class="ch-tools"><button type="button" class="ch-act" onclick={() => desk.toggle('hit', `${best.room}/${best.post}`)}>Konuyu aç</button><button type="button" class="ch-ghost" aria-expanded={why} onclick={() => (why = !why)}>Neden bu sürüm?</button></div>
      {#if desk.isOpen('hit', `${best.room}/${best.post}`)}<div class="ch-panel" style:--pc={desk.book.get('').color}><Source room={best.room} topic={best.topic} post={best.post} at="best" /></div>{/if}
    </div>
  {/if}
  {#if found && !found.total}
    <div class="ch-empty">
      {#if found.clash}<p><b>Aynı mesajda eşleşme yok.</b> Koşulların hepsi tek mesajda aranır.</p><button type="button" class="ch-btn" onclick={() => desk.drop(found.clash!)}>{loosen}</button>{/if}
      <p class="ch-hint">{found.oldest ? `Arşivdeki en eski mesaj ${fmtFar(dayAt(found.oldest), desk.today)}.` : 'Arşivde henüz mesaj yok.'}{found.gaps ? ' Aradığın dönemin bir bölümü bu bilgisayarda yok.' : ''} Arama Rocket.Chat’e gitmez.</p>
      {#if !desk.box?.demo && desk.past?.state !== 'running'}<button type="button" class="ch-ghost" onclick={onretry}><Icon name="clock" />Eski mesajları AI’a tarat…</button>{/if}
    </div>
  {:else if found}
    {#if found.gaps && desk.past?.state !== 'running'}<p class="ch-hint">Seçtiğin dönemin bir bölümü bu bilgisayarda yok, sonuç eksik olabilir.</p>{/if}
    <ul class="ch-board ch-hits">
      {#each found.hits as h (h.kind === 'post' ? idOf(h) : h.id)}
        {#if h.kind === 'post'}
          {const id = $derived(idOf(h))}{const open = $derived(desk.isOpen('hit', id) && !(best && `${best.room}/${best.post}` === id))}
          <li class={['ch-hit', { open }]} style:--pc={desk.book.get(h.head).color} data-post={h.post.id}>
            <div class="ch-from"><b>{desk.nameOf(h.post.from)}</b><time datetime={new Date(h.post.at).toISOString()}>{momentOf(h.post.at)}</time><span class="ch-where"><Icon name={desk.rooms.get(h.post.room)?.kind === 'dm' ? 'person' : 'chat'} />{desk.roomOf(h.post.room)}{desk.rooms.get(h.post.room)?.kind === 'dm' ? ' · Özel mesaj' : ''}</span>{#if h.post.root}<span class="ch-dim">yorum</span>{/if}<HeadName id={h.head} /></div>
            <button type="button" class="ch-said" aria-expanded={open} aria-label="Konuyu aç: {h.post.text.slice(0, 80) || h.post.files[0]?.name}" onclick={() => desk.toggle('hit', id)}>
              {#if h.post.locked}<span class="ch-dim">Uçtan uca şifreli mesaj</span>{:else if h.post.text}<span class="ch-text">{@render marked(h.post.text)}</span>{/if}
              {#each h.post.files as f (f.id ?? f.name)}<span class="ch-file"><Icon name={isImage(f) ? 'image' : 'clip'} /><span>{@render marked(f.name)}</span></span>{/each}
            </button>
            <PostActs own={desk.takeable(h)} room={h.post.room} topic={h.topic} choice={h.choice} at="hit {id}" quiet><button type="button" class="ch-ghost on" aria-expanded={open} onclick={() => desk.toggle('hit', id)}>{open ? 'Kapat' : 'Konuyu aç'}</button></PostActs>
            {#if open}<div class="ch-panel"><Source room={h.post.room} topic={h.topic} post={h.post.id} at="src {id}" /></div>{/if}
          </li>
        {:else}
          <li class="ch-hit">
            <div class="ch-from"><b>{h.author || 'Saklanan mesaj'}</b><time>{fmtFar(h.day, desk.today)}</time><span class="ch-dim">Projede sakladığın mesaj · {a.project(h.projectId)?.name ?? ''}</span></div>
            <p class="ch-text">{@render marked(h.text)}</p>
            <div class="ch-tools"><button type="button" class="ch-ghost on" onclick={() => a.reveal('message', h.id)}>Projede göster</button></div>
          </li>
        {/if}
      {/each}
    </ul>
    {#if found.hits.length < found.total}<button type="button" class="ch-btn ch-next" onclick={() => desk.more()}>Daha fazla göster ({(found.total - found.hits.length).toLocaleString('tr-TR')} mesaj)</button>{/if}
  {/if}
</div>
