<script lang="ts">
  // Arama koşulları. Hepsi aynı mesajda aranır, aynı alandaki birkaç seçimden biri yeter. Rocket.Chat’e istek göndermez.
  import { OTHER } from '../../core/chat/heads.ts';
  import { isEmpty } from '../../core/chat/search.ts';
  import type { ChatQuery } from '../../core/chat/types.ts';
  import type { Day } from '../../core/dates.ts';
  import { a } from '../lib/app.svelte.ts';
  import Icon from '../parts/Icon.svelte';
  import { desk, FILES } from './chat.svelte.ts';
  import Pick from './Pick.svelte';
  let menu: HTMLElement, open = $state(false);
  const q = $derived(desk.query), n = $derived([q.from.length, q.with.length, q.tagged.length, q.rooms.length, q.heads.length, q.projects.length, q.since || q.until, q.file, q.kept].filter(Boolean).length);
  const people = $derived([...desk.people.values()].filter((p) => p.id !== desk.box?.me?.id).sort((x, y) => x.name.localeCompare(y.name, 'tr')).map((p) => ({ id: p.id, name: desk.nameOf(p.id), hint: `@${p.username}` })));
  const me = $derived(desk.box?.me ? [{ id: desk.box.me.id, name: 'Sen', hint: `@${desk.box.me.username}` }] : []);
  const tags = [{ id: 'all', name: '@all' }, { id: 'here', name: '@here' }];
  const rooms = $derived((desk.box?.rooms ?? []).filter((r) => r.kind !== 'dm').map((r) => ({ id: r.id, name: desk.roomOf(r.id), ...(r.alias && { hint: `#${r.name}` }) })).sort((x, y) => x.name.localeCompare(y.name, 'tr')));
  const set = (change: Partial<ChatQuery>) => desk.seek(change);
  function toggled(event: ToggleEvent) {
    if (event.newState === 'open') menu.querySelector<HTMLElement>('input')?.focus({ preventScroll: true });
    else open = false;
  }
</script>

<button type="button" class={['ch-btn', { on: n }]} popovertarget="ch-suzgec" aria-haspopup="dialog" aria-expanded={open}><Icon name="tune" />Filtreler{n ? ` (${n})` : ''}</button>
<div
  bind:this={menu} id="ch-suzgec" popover="auto" class="ch-pop" role="dialog" aria-label="Filtreler" tabindex="-1"
  onbeforetoggle={(e) => { if (e.newState === 'open') open = true; }} ontoggle={toggled} onkeydown={(e) => { if (e.key === 'Escape') e.stopPropagation(); }}>
  {#if open}
    <div class="pair"><h3>Filtreler</h3><button type="button" class="ch-ghost" disabled={isEmpty(q)} onclick={() => desk.clear()}>Temizle</button></div>
    <div class="ch-fgrid">
      <Pick label="Gönderen" options={[...me, ...people]} chosen={q.from} onchange={(from) => set({ from })} />
      <Pick label="Konuştuğum kişi" options={people} chosen={q.with} onchange={(x) => set({ with: x })} />
      <Pick label="Etiketlenen" options={[...tags, ...me, ...people]} chosen={q.tagged} onchange={(tagged) => set({ tagged })} />
      <Pick label="Kanal" options={rooms} chosen={q.rooms} placeholder="Kanal adı yaz" onchange={(x) => set({ rooms: x })} />
      <Pick label="Chat başlığı" options={desk.book.list.map((h) => ({ id: h.id, name: h.id === OTHER ? 'Diğer' : h.name }))} chosen={q.heads} placeholder="Başlık yaz" onchange={(heads) => set({ heads })} />
      <Pick label="Asistan projesi" options={Object.values(a.state.projects).map((p) => ({ id: p.id, name: p.name }))} chosen={q.projects} placeholder="Proje yaz" onchange={(projects) => set({ projects })} />
      <div class="ch-dates"><label>Başlangıç<input class="field" type="date" value={q.since ?? ''} onchange={(e) => set({ since: (e.currentTarget.value as Day) || null })}></label><label>Bitiş<input class="field" type="date" value={q.until ?? ''} onchange={(e) => set({ until: (e.currentTarget.value as Day) || null })}></label></div>
      <label>Ek türü<select class="field" value={q.file ?? ''} onchange={(e) => set({ file: e.currentTarget.value || null })}><option value="">Hepsi</option>{#each FILES as [id, name] (id)}<option value={id}>{name}</option>{/each}{#if q.file && !FILES.some(([id]) => id === q.file)}<option value={q.file}>.{q.file}</option>{/if}</select></label>
      <label class="ch-tickrow"><input type="checkbox" checked={q.kept} onchange={(e) => set({ kept: e.currentTarget.checked })}>Yalnız sakladıklarım<small>İş açmadan, sonra bakmak için kenara ayırdığın konuşmalar</small></label>
    </div>
    {#if desk.prefs?.saved.length}
      <div class="ch-kept"><h4>Kayıtlı aramalar</h4><div class="ch-chips">{#each desk.prefs.saved as s (s.id)}<button type="button" class="ch-chip" onclick={() => { menu.hidePopover(); desk.open(s); }}>{s.name}</button>{/each}</div></div>
    {/if}
  {/if}
</div>
