<script lang="ts">
  // Kanal hangi Chat başlığında görünsün, oradan alınan iş hangi projeye gitsin? İkisi ayrı seçimdir.
  import { OTHER, type Why } from '../../core/chat/heads.ts';
  import type { ChatRoom } from '../../core/chat/box.ts';
  import { activeProjects } from '../../core/model.ts';
  import { fold } from '../../core/text.ts';
  import { tick } from 'svelte';
  import { a } from '../lib/app.svelte.ts';
  import type { IconName } from '../design/cizim.ts';
  import Icon from '../parts/Icon.svelte';
  import Switch from '../parts/Switch.svelte';
  import { desk } from './chat.svelte.ts';
  import type { Draft } from './draft.svelte.ts';
  let { draft }: { draft: Draft } = $props();
  const NEW = 'yeni', MIXED = 'karma', FEW = 12;
  const WHY: Record<Why, string> = { topic: 'elle seçildi', room: 'elle seçildi', text: 'konuşmada adı geçiyor', ai: 'AI önerisi', name: 'kanalın adından', none: 'karşılığı yok' };
  let text = $state(''), detail = $state<string | null>(null), naming = $state<{ room: string; name: string } | null>(null), renaming = $state<string | null>(null), wide = $state<string[]>([]);
  const counts = $derived.by(() => { const n = new Map<string, Set<string>>(); for (const i of desk.box!.items) n.set(i.room, (n.get(i.room) ?? new Set()).add(i.key)); return n; });
  /** Satırlar kayıtlı hâline göre gruplanır: seçim değişince satır elin altından kaçmaz. */
  const homeOf = (r: ChatRoom) => desk.prefs!.rooms[r.id]?.head ?? r.auto?.head ?? MIXED;
  const listed = $derived.by(() => {
    const t = fold(text.trim().replace(/^#/, '')), all = desk.box!.rooms.filter((r) => (t ? fold(`${r.name} ${r.alias ?? ''}`).includes(t) : r.kind !== 'dm'));
    const by = Map.groupBy(all, homeOf), order = [...desk.book.list.map((h) => h.id).filter((id) => id !== OTHER), MIXED, OTHER];
    return order.filter((id) => by.has(id)).map((id) => ({ id, rooms: by.get(id)!.sort((x, y) => (counts.get(y.id)?.size ?? 0) - (counts.get(x.id)?.size ?? 0) || x.name.localeCompare(y.name, 'tr')) }));
  });
  const total = $derived(desk.box!.rooms.filter((r) => r.kind !== 'dm').length), ruled = $derived(Object.values(draft.prefs.rooms).filter((r) => r.head).length);
  function whyOf(r: ChatRoom) {
    const rule = draft.ruleOf(r.id).head;
    if (rule) return 'Elle seçildi';
    if (!r.auto) return 'Birkaç konuya bölünüyor';
    return r.auto.head === OTHER ? 'Kesin karşılığı yok' : `${draft.book.get(r.auto.head).name}, ${WHY[r.auto.why]}`;
  }
  async function pickHead(room: string, value: string) {
    if (value !== NEW) return draft.rule(room, { head: value || undefined });
    naming = { room, name: '' };
    await tick();
    document.querySelector<HTMLInputElement>('.ch-newname input')?.focus();
  }
  function make(event: SubmitEvent) {
    event.preventDefault();
    if (naming?.name.trim()) draft.rule(naming.room, { head: draft.add(naming.name) });
    naming = null;
  }
</script>

<div class="ch-maphelp">
  <div class="ch-input"><Icon name="search" /><input class="field" type="text" placeholder="Kanal bul" aria-label="Kanal bul" autocomplete="off" spellcheck="false" bind:value={text}></div>
  <span>{total} kanal · {ruled} elle yerleştirildi</span>
  {#if draft.offers.length}<button type="button" class="ch-btn" onclick={() => draft.takeOffers(draft.offers.map((r) => r.id))}><Icon name="spark" />Önerilerin hepsini seç ({draft.offers.length})</button>{:else}<span class="ch-ok"><Icon name="check" />Bekleyen öneri yok</span>{/if}
</div>
{#if draft.moves.changed.length}
  <p class="ch-moves" role="status"><b>{draft.moves.moved} konu taşınacak.</b> {draft.moves.changed.map((c) => `${c.name} ${c.from} → ${c.to}`).join(' · ')}</p>
{/if}
<div class="ch-maps">
  {#each listed as g (g.id)}
    {const head = $derived(g.id === MIXED ? null : draft.book.get(g.id))}{const offers = $derived(g.rooms.filter((r) => draft.offers.includes(r)))}{const many = $derived(!text && g.rooms.length > FEW && !wide.includes(g.id))}
    <section class="ch-map" style:--pc={head?.color} aria-label={head?.name ?? 'Birkaç konulu kanallar'}>
      <div class="ch-row">
        {#if head && renaming === g.id}
          <form class="ch-newname" onsubmit={(e) => { e.preventDefault(); renaming = null; }}><input class="field" aria-label="Başlığın yeni adı" value={head.name} onchange={(e) => draft.rename(g.id, e.currentTarget.value)}><button type="submit" class="ch-btn">Tamam</button></form>
        {:else if head}
          <h3><span class="ch-head"><Icon name={head.icon as IconName} />{head.name}</span>{#if g.id !== OTHER}<button type="button" class="icon" aria-label="{head.name} başlığını yeniden adlandır" onclick={() => (renaming = g.id)}><Icon name="edit" /></button>{/if}</h3>
        {:else}<h3>Birkaç konulu kanallar</h3>{/if}
        {#if offers.length}<button type="button" class="ch-ghost on" onclick={() => draft.takeOffers(offers.map((r) => r.id))}><Icon name="spark" />Öneriyi seç{offers.length > 1 ? ` (${offers.length})` : ''}</button>{/if}
      </div>
      <div class="ch-maphead" aria-hidden="true"><span></span><span>Chat’te göster</span><span>Asistan’a aktarırken</span><span></span></div>
      {#each many ? g.rooms.slice(0, FEW) : g.rooms as r (r.id)}
        {const rule = $derived(draft.ruleOf(r.id))}{const saved = $derived(desk.prefs!.rooms[r.id] ?? {})}{const n = $derived(counts.get(r.id)?.size ?? 0)}
        <div class="ch-mapline" data-room={r.name}>
          <span class="ch-room"><b>{r.kind === 'dm' ? r.name : `#${r.name}`}</b><small>{rule.alias ? `${rule.alias} · ` : ''}{whyOf(r)}{n ? ` · ${n} konu` : ''}{rule.quiet ? ' · sessiz' : ''}</small></span>
          {#if naming?.room === r.id}
            <form class="ch-newname" onsubmit={make}><input class="field" aria-label="Yeni Chat başlığı" placeholder="Yeni başlığın adı" maxlength="60" bind:value={naming.name} onkeydown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); naming = null; } }}><button type="submit" class="ch-btn">Ekle</button></form>
          {:else}
            <select class={['field', { changed: rule.head !== saved.head }]} aria-label="{r.name}: Chat’te göster" value={rule.head ?? ''} onchange={(e) => pickHead(r.id, e.currentTarget.value)}>
              <option value="">Konuya göre</option>
              {#each draft.book.list as h (h.id)}<option value={h.id}>{h.name}</option>{/each}
              <option value={NEW}>Yeni Chat başlığı…</option>
            </select>
          {/if}
          <select class={['field', { changed: rule.project !== saved.project }]} aria-label="{r.name}: Asistan’a aktarırken" value={rule.project ?? ''} onchange={(e) => draft.rule(r.id, { project: e.currentTarget.value || undefined })}>
            <option value="">Konuya göre</option><option value="none">Projesiz</option>
            {#each activeProjects(a.state) as p (p.id)}<option value={p.id}>{p.name}</option>{/each}
          </select>
          <button type="button" class="icon" aria-label="{r.name}: ad, amaç ve sessize alma" aria-expanded={detail === r.id} onclick={() => (detail = detail === r.id ? null : r.id)}><Icon name="dots" /></button>
          {#if detail === r.id}
            <div class="ch-roommore">
              <label>Görünen ad<input class="field" placeholder={r.name} maxlength="60" value={rule.alias ?? ''} onchange={(e) => draft.rule(r.id, { alias: e.currentTarget.value.trim() })}></label>
              <label>Kanalın amacı<input class="field" placeholder="Yapay zekâya bağlam olarak gider" maxlength="200" value={rule.purpose ?? ''} onchange={(e) => draft.rule(r.id, { purpose: e.currentTarget.value.trim() })}></label>
              <span class="ch-quiet"><Switch on={!!rule.quiet} label="{r.name}: sessize al" onchange={(on) => draft.rule(r.id, { quiet: on ? true : undefined })} />Öne çıkarma, aramada kalsın</span>
            </div>
          {/if}
        </div>
      {/each}
      {#if many}<button type="button" class="ch-ghost" onclick={() => (wide = [...wide, g.id])}>{g.rooms.length - FEW} kanal daha</button>{/if}
    </section>
  {:else}<p class="ch-hint">{text ? 'Bu ada uyan kanal yok.' : 'Kanallar okununca burada görünür.'}</p>{/each}
</div>
<p class="ch-hint">“Konuya göre” her konuşmayı ayrı değerlendirir. Başlığı değiştirmek, daha önce aldığın görev ve notları taşımaz. Tek bir konuşma için konunun altındaki <b>Yalnız bu konuyu taşı</b>’yı kullan.</p>
