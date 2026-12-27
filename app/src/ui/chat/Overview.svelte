<script lang="ts">
  // Gün özeti: öncelikli işler, haftanın teslimleri ve projelerde son durum. Açılan konuşma basılan yerin hemen altındadır.
  import { linkState, pileText, stopText, type ChatItem } from '../../core/chat/view.ts';
  import { a, type ChatSpot } from '../lib/app.svelte.ts';
  import Icon from '../parts/Icon.svelte';
  import Card from './Card.svelte';
  import { desk } from './chat.svelte.ts';
  import Entry from './Entry.svelte';
  import HeadName from './HeadName.svelte';
  import Pile from './Pile.svelte';
  import { metaOf } from './said.ts';
  import Source from './Source.svelte';

  const view = $derived(desk.layout!), open = $derived(a.chat.open), items = $derived(desk.box!.items);
  /** Yenileme sırayı değiştirse de açık konuşma yerinde kalır. */
  const opened = $derived(open && open.at !== 'head' && open.at !== 'hit' ? (items.find((i) => i.ref === open.id) ?? null) : null);
  const at = (where: ChatSpot['at']) => (open?.at === where ? opened : null);
  const keysOf = (list: ChatItem[]) => [...new Map(list.map((i) => [i.key, i])).values()];
  const all = (row: (typeof view.rows)[number]) => [...row.mine, ...row.dates, ...row.news];
  const free = (kind: 'task' | 'meeting') => view.rows.flatMap(all).filter((i) => i.kind === kind && i.state !== 'off' && i.state !== 'done' && !(kind === 'meeting' && i.state !== 'sure') && linkState(a.state, i).state === 'none').length;
  const tasks = $derived(free('task')), meets = $derived(free('meeting'));
  /** Takvime eklenmiş ama katılımı daha bildirilmemiş toplantılar. */
  const rsvps = $derived(items.filter((i) => i.rsvp && i.kind === 'meeting' && i.when && i.when.day >= desk.today && linkState(a.state, i).state === 'kept'));
  /** Başlıktaki konuların Asistan’daki karşılığı. */
  function tieOf(row: (typeof view.rows)[number]) {
    const ties = keysOf(all(row)).map((i) => desk.tieOf(i.room, {}, i.project, i.head)), bound = ties.filter((t) => t.bound), same = new Set(ties.map((t) => t.text));
    return same.size === 1 ? ties[0]! : bound.length ? { text: `${bound.length} konu bağlı`, bound: true } : { text: ties.find((t) => t.text !== 'Yalnızca Chat')?.text ?? 'Yalnızca Chat', bound: false };
  }
  /** Kartların altında ilk bu kadar iş görünür. Tek iş için “daha” düğmesi çıkmaz. */
  const FIRST = 6, FEW = 4;
  const late = $derived(a.chat.late || view.late.length <= FIRST + 1 ? view.late : view.late.slice(0, FIRST));
  const listed = $derived([...late, ...(a.chat.more ? view.waiting : [])]);
  /** Tabloda tamamı açılan sütunlar. Kalabalık proje sayfayı doldurmasın diye önce ilk dördü görünür. */
  let whole = $state.raw<readonly string[]>([]);
  const flip = (cell: string) => (whole = whole.includes(cell) ? whole.filter((x) => x !== cell) : [...whole, cell]);
  const COLUMNS = [['mine', 'Benden beklenen'], ['dates', 'Toplantı ve tarihler'], ['news', 'Gelişmeler']] as const;
</script>

{#snippet panel(i: ChatItem, where: ChatSpot['at'], plain = false)}
  <div class="ch-panel" style:--pc={desk.book.get(i.head).color}><Source room={i.room} topic={i.topic} at={where} {plain} only={plain ? null : i.ref} /></div>
{/snippet}

{#snippet lateRest()}
  <button type="button" class="ch-ghost ch-rest" aria-expanded={a.chat.late} onclick={() => desk.set({ late: !a.chat.late })}><span class="ch-turn"><Icon name="fold" /></span>{a.chat.late ? 'Daha az göster' : `${view.late.length - FIRST} konu daha`}</button>
{/snippet}
{#snippet inList(i: ChatItem)}{@render panel(i, 'more')}{/snippet}

{#if view.cards.length}
  <div class="ch-cards">{#each view.cards as i (i.ref)}<Card item={i} />{/each}</div>
{/if}
{#if at('card')}{@render panel(at('card')!, 'card', view.cards.includes(at('card')!))}{/if}
{#each rsvps as i (i.ref)}
  <p class="ch-resolved"><span class="ch-ok"><Icon name="check" />{i.title} · Takvimde</span><span class="ch-dim">Katılım yanıtı bekleniyor</span><button type="button" class="ch-ghost" onclick={() => desk.toggle('more', i.ref)}>Konuşmayı aç</button></p>
{/each}
{#if view.late.length}
  <div class="ch-title ch-latehead"><h4>Dikkat isteyen {view.late.length} konu daha</h4><span>{pileText(view.late, { now: desk.now, state: a.state })}</span></div>
  <Pile items={late} opened={at('more')} panel={inList} rest={view.late.length > FIRST + 1 ? lateRest : undefined} />
{/if}
{#if view.waiting.length}
  <button type="button" class="ch-ghost ch-rest" aria-expanded={a.chat.more} onclick={() => desk.set({ more: !a.chat.more })}><span class="ch-turn"><Icon name="fold" /></span>Diğer bekleyenler ({view.waiting.length})</button>
  {#if a.chat.more}<Pile items={view.waiting} opened={at('more')} panel={inList} />{/if}
{/if}
{#if at('more') && !listed.some((i) => i.ref === at('more')!.ref)}{@render panel(at('more')!, 'more')}{/if}

{#if view.stops.length}
  <div class="ch-title"><h4>Haftanın teslimleri</h4>
    {#if view.dates.length > view.stops.length}<button type="button" class="ch-ghost" aria-expanded={a.chat.dates} onclick={() => desk.set({ dates: !a.chat.dates })}>{a.chat.dates ? 'Öne çıkanlar' : `Tüm tarihler (${view.dates.length})`}</button>{:else}<span>Öne çıkanlar</span>{/if}
  </div>
  {#if a.chat.dates}
    <ul class="ch-board ch-list">
      {#each view.dates as i (i.ref)}<li style:--pc={desk.book.get(i.head).color}><Entry item={i} at="date" /><HeadName id={i.head} /></li>{/each}
    </ul>
  {:else}
    <div class="ch-rail">
      {#each view.stops as i (i.ref)}
        {const w = $derived(stopText(i.when!))}{const link = $derived(linkState(a.state, i))}
        <button type="button" class="ch-stop" style:--pc={desk.book.get(i.head).color} aria-expanded={desk.isOpen('date', i.ref)} onclick={() => desk.toggle('date', i.ref)}>
          <span class="ch-date">{w.day} · {w.time}</span><span class="ch-track"><i></i></span>
          <b>{#if link.state === 'kept'}<Icon name="check" />{/if}{i.title}</b><HeadName id={i.head} />{#if link.state === 'changed'}<small>{metaOf(i, link.state, null)}</small>{/if}
        </button>
      {/each}
    </div>
  {/if}
{/if}
{#if at('date')}{@render panel(at('date')!, 'date')}{/if}

<div class="ch-title"><h4>Projelerde son durum</h4><span>{view.rows.length} proje · {tasks} görev ve {meets} toplantı önerisi</span></div>
{#if view.rows.length}
  <div class="ch-board">
    <div class="ch-grid ch-heads" aria-hidden="true"><span>Proje</span>{#each COLUMNS as [id, name] (id)}<span>{name}</span>{/each}</div>
    {#each view.rows as row (row.head.id)}
      {const topics = $derived(keysOf(all(row)))}{const tie = $derived(tieOf(row))}{const every = $derived(desk.isOpen('head', row.head.id))}{const one = $derived(at('row'))}
      <section class={['ch-grid', 'ch-project', { dense: desk.prefs?.dense, tall: COLUMNS.some(([id]) => row[id].length > FEW + 1) }]} style:--pc={row.head.color} aria-label={row.head.name}>
        <button type="button" class="ch-group" aria-expanded={every} onclick={() => desk.toggle('head', row.head.id)}>
          <HeadName id={row.head.id} /><span class="ch-sub">{topics.reduce((n, i) => n + i.count, 0)} mesaj · {topics.length} konu<span class="ch-turn"><Icon name="fold" /></span></span><span class={['ch-tie', { bound: tie.bound }]}>{tie.text}</span>
        </button>
        {#each COLUMNS as [id, name] (id)}
          {const list = $derived(row[id])}{const cell = $derived(`${row.head.id}/${id}`)}{const long = $derived(list.length > FEW + 1)}{const full = $derived(whole.includes(cell))}
          <div class={['ch-bucket', { none: !list.length }]}>
            <span class="ch-cap">{name}</span>{#each long && !full ? list.slice(0, FEW) : list as i (i.ref)}<Entry item={i} at="row" />{:else}<span class="ch-none" aria-label="Yok">—</span>{/each}
            {#if long}<button type="button" class="ch-ghost" aria-expanded={full} aria-label="{row.head.name}, {name}: {full ? 'daha az göster' : `${list.length - FEW} konu daha`}" onclick={() => flip(cell)}>{full ? 'Daha az' : `${list.length - FEW} konu daha`}</button>{/if}
          </div>
        {/each}
      </section>
      {#if every}
        <div class="ch-panel" style:--pc={row.head.color}>{#each topics as i (i.key)}<Source room={i.room} topic={i.topic} at="head {i.key}" closable={topics.length === 1} />{/each}{#if topics.length > 1}<div class="ch-fold"><button type="button" class="ch-ghost" onclick={() => desk.shut()}><span class="ch-turn up"><Icon name="fold" /></span>Kapat</button></div>{/if}</div>
      {:else if one && one.head === row.head.id}{@render panel(one, 'row')}{/if}
    {/each}
  </div>
{:else}<p class="ch-hint ch-clear">{desk.query.quick ? 'Bu seçime uyan konu yok.' : desk.sync?.at ? 'Dikkat isteyen konu yok. Bütün yazışmalar “Tüm mesajlar”da.' : 'İlk mesajlar okunuyor.'}</p>{/if}
