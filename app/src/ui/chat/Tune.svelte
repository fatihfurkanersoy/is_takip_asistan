<script lang="ts">
  // Özelleştir: altı bölüm, tek taslak. Kaydet ve dön uygular, Vazgeç eskisini bırakır. Kaydedilmemişken sessizce ayrılınmaz.
  import { onMount } from 'svelte';
  import { a, type TunePage } from '../lib/app.svelte.ts';
  import type { IconName } from '../design/cizim.ts';
  import Icon from '../parts/Icon.svelte';
  import { desk } from './chat.svelte.ts';
  import { Draft } from './draft.svelte.ts';
  import TuneData from './TuneData.svelte';
  import TuneMore from './TuneMore.svelte';
  import TuneRooms from './TuneRooms.svelte';
  const draft = new Draft();
  const PAGES: [TunePage, IconName, string][] = [['rooms', 'layers', 'Gruplar ve projeler'], ['look', 'eye', 'Görünüm'], ['care', 'bell', 'İlgi ve takip'], ['find', 'search', 'Arama'], ['dates', 'calendar', 'Takvim ve uyarılar'], ['data', 'refresh', 'Eşitleme ve gizlilik']];
  const page = $derived(a.chat.tune!);
  let leaving = $state.raw<(() => void) | null>(null), asker = $state<HTMLDialogElement>(), busy = $state(false);
  // Kaydedilmemiş taslak varken başka ekrana geçiş önce buraya sorar.
  $effect(() => {
    a.hold = draft.dirty ? (go) => (leaving = go) : null;
    return () => (a.hold = null);
  });
  $effect(() => { if (leaving && asker && !asker.open) asker.showModal(); });
  onMount(() => document.querySelector<HTMLElement>('.ch-tunenav [aria-current]')?.focus({ preventScroll: true }));
  const back = () => desk.tune(null);
  async function save(then: () => void = back) {
    busy = true;
    const ok = await draft.save();
    busy = false;
    if (!ok) return;
    a.hold = null;
    then();
  }
  function part(go: () => void) {
    asker!.close();
    a.hold = null;
    go();
  }
  /** Bölüm değiştirmek taslağı bozmaz. */
  const open = (id: TunePage) => desk.set({ tune: id });
</script>

<div class="ch-tune">
  <header class="ch-tunehead">
    <div><h1>Özelleştir</h1><p class="ch-hint">Değişiklikler yalnız Asistan’daki görünümü etkiler. Rocket.Chat’teki kanallar değişmez.</p></div>
    <div class="ch-tools">
      <button type="button" class="ch-ghost" onclick={() => (draft.dirty ? (leaving = back) : back())}>Vazgeç</button>
      <button type="button" class="ch-act" disabled={busy} onclick={() => (draft.dirty ? save() : back())}><Icon name="check" />Kaydet ve dön</button>
    </div>
  </header>
  <div class="promptgrid">
    <nav class="panel promptnav ch-tunenav" aria-label="Özelleştir bölümleri">
      {#each PAGES as [id, icon, name] (id)}<button type="button" aria-current={page === id ? 'page' : undefined} onclick={() => open(id)}><Icon name={icon} />{name}</button>{/each}
    </nav>
    <section class="ch-tunebody" aria-label={PAGES.find(([id]) => id === page)![2]}>
      {#if page === 'rooms'}<TuneRooms {draft} />{:else if page === 'data'}<TuneData {draft} />{:else}<TuneMore {draft} {page} />{/if}
    </section>
  </div>
</div>

{#if leaving}
  <!-- svelte-ignore a11y_no_noninteractive_element_interactions, a11y_click_events_have_key_events -->
  <dialog bind:this={asker} class="asker" aria-labelledby="ch-ayril" onclose={() => (leaving = null)} onkeydown={(e) => e.stopPropagation()} onclick={(e) => { if (e.target === asker) asker!.close(); }}>
    <div class="askbody">
      <h2 id="ch-ayril">Değişiklikler kaydedilsin mi?</h2>
      <p>Özelleştir’de kaydetmediğin değişiklikler var.</p>
      <div class="askfoot">
        <button type="button" class="flat" onclick={() => asker!.close()}>Burada kal</button>
        <button type="button" class="ghost" onclick={() => part(leaving!)}>Kaydetmeden ayrıl</button>
        <!-- svelte-ignore a11y_autofocus -->
        <button type="button" class="solid" autofocus onclick={() => { const go = leaving!; asker!.close(); void save(go); }}>Kaydet ve ayrıl</button>
      </div>
    </div>
  </dialog>
{/if}
