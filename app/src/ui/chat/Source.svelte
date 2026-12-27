<script lang="ts">
  // Bir konunun kaynağı: solda ana mesaj, sağda yanıtları. Yalnız bu bilgisayardaki metin gösterilir, Rocket.Chat’te okundu sayılmaz.
  import type { ChatSource } from '../../core/chat/box.ts';
  import { wordsOf } from '../../core/chat/search.ts';
  import type { Post } from '../../core/chat/types.ts';
  import { a, attempt } from '../lib/app.svelte.ts';
  import { api } from '../lib/bridge.ts';
  import { openMenu, submenu } from '../lib/menus.ts';
  import type { MenuItem } from '../lib/app.svelte.ts';
  import type { IconName } from '../design/cizim.ts';
  import Icon from '../parts/Icon.svelte';
  import Acts from './Acts.svelte';
  import { desk } from './chat.svelte.ts';
  import HeadName from './HeadName.svelte';
  import Message from './Message.svelte';
  import PostActs from './PostActs.svelte';
  import { momentOf, VERBS } from './said.ts';
  import Source from './Source.svelte';
  let { room, topic, at, post = null, plain = false, closable = true, only = null }: {
    room: string; topic: string;
    /** Formun açılacağı yeri ayıran ad. */
    at: string;
    /** Aramadan gelinen mesaj. */
    post?: string | null;
    /** Üst kartın altında: başlık ve düğmeler kartta durduğu için yinelenmez. */
    plain?: boolean; closable?: boolean;
    /** Tablodan tek iş açıldıysa yalnız onun özeti yazar. */
    only?: string | null;
  } = $props();
  /** Bundan uzun konuşmada yalnız karara dayanak olan yorumlar görünür. */
  const LONG = 7, FEW = 4;
  let source = $state.raw<ChatSource | null>(null), problem = $state<string | null>(null), all = $state(false), near = $state<string | null>(null), checking = $state(false), turn = 0;
  const key = $derived(`${room}/${topic}`);
  // Konuşma ilerleyince yeniden okunur. Yanıt gelene kadar eskisi ekranda kalır, yer oynamaz.
  $effect(() => {
    void desk.rev;
    const mine = ++turn;
    api.chatSource(room, topic).then((got) => { if (mine === turn) [source, problem] = [got, null]; }, (error: Error) => { if (mine === turn) [source, problem] = [null, error.message]; });
    return () => { turn++; };
  });
  const main = $derived(source ? (source.posts.find((p) => p.id === source!.topic) ?? source.posts[0]) : undefined);
  const replies = $derived(source?.posts.filter((p) => p !== main) ?? []);
  const items = $derived(source?.items.filter((i) => !only || i.ref === only) ?? []);
  /** Yeniden adlandırma ve taşıma hemen görünsün diye başlık özetten okunur. */
  const head = $derived(desk.itemsIn(key)[0]?.head ?? source?.head ?? ''), words = $derived(a.chat.finding ? wordsOf(a.chat.query.text) : []);
  const keys = $derived(new Set([...(source?.items.flatMap((i) => i.sources) ?? []), ...replies.slice(-2).map((p) => p.id), ...(post ? [post] : [])]));
  const shown = $derived(all || replies.length <= LONG ? replies : replies.filter((p, n) => keys.has(p.id) || n < FEW - 2));
  const tie = $derived(source && desk.tieOf(room, source.choice, source.project, head));
  const settled = $derived(source?.items.find((i) => i.kind === 'meeting' && i.state === 'sure'));
  const noteOf = (p: Post) => (settled && settled.sources.at(-1) === p.id ? 'Saat kesinleşti' : null);
  const check = () => attempt(async () => {
    checking = true;
    try {
      await api.checkChat(room);
    } finally {
      checking = false;
    }
  });
  function move(event: MouseEvent) {
    if (!source) return;
    const { choice, auto } = source, to = (id: string) => void desk.choose(room, topic, { head: id });
    const projects: MenuItem[] = [
      { icon: choice.project ? 'spark' : 'check', label: 'Konuya göre', run: () => void desk.choose(room, topic, { drop: ['project'] }) },
      { icon: choice.project === 'none' ? 'check' : 'minus', label: 'Projesiz', run: () => void desk.choose(room, topic, { project: 'none' }) }, null,
      ...Object.values(a.state.projects).filter((p) => !p.archivedAt).map((p): MenuItem => ({ icon: choice.project === p.id ? 'check' : p.icon, label: p.name, run: () => void desk.choose(room, topic, { project: p.id }) })),
    ];
    openMenu(event, 'Yalnız bu konuyu taşı', [
      ...(choice.head ? [{ icon: 'undo', label: `Otomatiğe dön · ${desk.book.get(auto.head).name}`, run: () => void desk.choose(room, topic, { drop: ['head'] }) } as const, null] : []),
      ...desk.book.list.map((h): MenuItem => ({ icon: h.id === head ? 'check' : (h.icon as IconName), label: h.name, run: () => to(h.id) })), null,
      { icon: 'layers', label: 'Asistan projesi…', run: () => submenu('Asistan’a aktarırken', projects) },
      { icon: 'tune', label: 'Bütün kanalı taşı…', run: () => desk.tune('rooms') },
    ]);
  }
</script>

<article class="ch-proof" style:--pc={desk.book.get(head).color} data-key={key}>
  {#if problem}<p class="ch-hint warn">{problem}</p>
  {:else if source}
    <div class="ch-ptop">
      <div class="ch-ptitle">
        <HeadName id={head} />
        {#if !plain && items.length === 1}<h4>{items[0]!.title}</h4>{/if}
        <span class="ch-where"><Icon name={source.room.kind === 'dm' ? 'person' : 'chat'} />{source.room.kind === 'dm' ? `${source.room.name} · Özel mesaj` : desk.roomOf(room)}{#if source.room.alias && source.room.kind !== 'dm'}<small>#{source.room.name}</small>{/if}</span>
        {#if tie}<span class={['ch-tie', { bound: tie.bound }]}>{tie.text}</span>{/if}
      </div>
      {#if closable}<button type="button" class="icon ch-x" aria-label="Konuşmayı kapat" onclick={() => desk.shut()}><Icon name="x" /></button>{/if}
    </div>
    {#if source.problem || !main}<p class="ch-hint warn">{source.problem ?? 'Bu konuşma artık yok.'}</p>
    {:else}
      <div class={['ch-thread', { single: !replies.length }]}>
        <Message post={main} {words} found={main.id === post} note={noteOf(main)} />
        {#if replies.length}
          <section class="ch-replies" aria-label="Yorumlar">
            <h4>{replies.length} yorum</h4>
            {#each shown as p (p.id)}<Message post={p} {words} reply found={p.id === post} note={noteOf(p)} />{/each}
            {#if shown.length < replies.length}<button type="button" class="ch-ghost ch-all" onclick={() => (all = true)}>Tüm yorumları göster ({replies.length - shown.length} daha)</button>{/if}
          </section>
        {/if}
      </div>
      {#if !plain}
        {#each items as i (i.ref)}
          <div class="ch-take"><p><b>{VERBS[i.kind].name}</b> · {i.summary || i.title}</p><Acts item={i} at="{at} {i.ref}" full /></div>
        {:else}
          {const own = $derived(desk.takePost(source.posts.find((p) => p.id === post) ?? main, topic, source.version, source.project))}
          <div class="ch-take"><p class="ch-dim">{source.choice.state === 'skipped' ? 'Bu konuyu geçtin.' : source.choice.state === 'solved' ? 'Bu konuyu çözüldü saydın.' : source.choice.state === 'kept' ? 'Bu konuşmayı kaynak olarak sakladın.' : 'Bu konuşmadan özet çıkarılmadı.'}</p><PostActs {own} {room} {topic} choice={source.choice} at="{at} {own.ref}" /></div>
        {/each}
      {:else}
        {#each items as i (i.ref)}{#if i.followed || source.items.length > 1}<div class="ch-take"><p><b>{VERBS[i.kind].name}</b> · {i.summary || i.title}</p></div>{/if}{/each}
      {/if}
      {#if source.related.length}
        <section class="ch-near" aria-label="İlgili mesajlar">
          <h4>İlgili mesajlar</h4>
          {#each source.related as r (r.key)}
            <button type="button" class="ch-ghost" aria-expanded={near === r.key} onclick={() => (near = near === r.key ? null : r.key)}><span class="ch-turn"><Icon name="fold" /></span><b>{desk.roomOf(r.room)}</b>{r.title || desk.nameOf(r.from)}<time>{momentOf(r.at)}</time></button>
            {#if near === r.key}<Source room={r.room} topic={r.topic} at="{at} near" closable={false} />{/if}
          {/each}
        </section>
      {/if}
      <div class="ch-foot">
        <button type="button" class="ch-ghost" title="Tarayıcıda açılır. Rocket.Chat mesajı okundu sayabilir." onclick={() => attempt(() => api.openChatPost(room, post ?? main!.id))}><Icon name="out" />Rocket.Chat’te aç <small>okundu sayılabilir</small></button>
        {#if !desk.box?.demo}<button type="button" class="ch-ghost" disabled={checking} onclick={check}><Icon name="refresh" />{checking ? 'Bakılıyor…' : 'Son durumu kontrol et'}</button>{/if}
        <button type="button" class="ch-ghost" aria-haspopup="menu" onclick={move}><Icon name="layers" />Yalnız bu konuyu taşı</button>
      </div>
    {/if}
  {:else}<p class="ch-hint">Açılıyor…</p>{/if}
</article>
