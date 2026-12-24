<script lang="ts">
  // Kabul edilenlerden kalan tercihler: aramak, sabitlemek, tek tek ya da topluca unutmak.
  import { onMount } from 'svelte';
  import { prefName, prefUse, searchPrefs, type Pref, type PrefKind } from '../../core/ai-memory.ts';
  import { a, attempt } from '../lib/app.svelte.ts';
  import { api } from '../lib/bridge.ts';
  import { openMenu } from '../lib/menus.ts';
  import Icon from '../parts/Icon.svelte';
  import Sure from '../parts/Sure.svelte';
  let { prefs = $bindable(), onclose }: { prefs: Pref[]; onclose: () => void } = $props();

  const PAGE = 8, KINDS: [PrefKind, string][] = [['issue', 'İş eşleştirme'], ['title', 'Başlık biçimi'], ['word', 'Yazım']];
  let text = $state(''), kind = $state<PrefKind | ''>(''), page = $state(0), input: HTMLInputElement;
  const found = $derived(searchPrefs(prefs, text, kind || null)), pages = $derived(Math.max(1, Math.ceil(found.length / PAGE)));
  const at = $derived(Math.min(page, pages - 1)), shown = $derived(found.slice(at * PAGE, (at + 1) * PAGE));
  const about = (p: Pref) => [a.project(p.projectId)?.name, prefUse(p), p.pinned && 'Sabitlendi'].filter(Boolean).join(' · ');
  const act = (work: () => Promise<Pref[]>) => attempt(async () => { prefs = await work(); });
  const menu = (e: MouseEvent, p: Pref) => openMenu(e, prefName(p), [
    { icon: 'pin', label: p.pinned ? 'Sabitlemeyi kaldır' : 'Sabitle', run: () => act(async () => api.pinMemory(p.id, !p.pinned)) },
    { icon: 'trash', label: 'Unut', danger: true, run: () => act(async () => api.forgetMemory(p.id)) },
  ]);
  onMount(() => input.focus({ preventScroll: true }));
</script>

<section class="panel spaced" aria-label="Kaydedilen tercihler">
  <div class="pair"><h2>Kaydedilen tercihler</h2><button type="button" class="link" onclick={onclose}><Icon name="x" />Kapat</button></div>
  <div class="pair wrap">
    <input class="field prefsearch" type="search" aria-label="Tercihlerde ara" placeholder="Tercihlerde ara" autocomplete="off" bind:this={input} bind:value={text} oninput={() => (page = 0)}>
    <select class="field preftype" aria-label="Tercih türü" bind:value={kind} onchange={() => (page = 0)}>
      <option value="">Tüm türler</option>
      {#each KINDS as [value, name] (value)}<option {value}>{name}</option>{/each}
    </select>
  </div>
  <ul class="prefrows">
    {#each shown as p (p.id)}
      <li class="setting" oncontextmenu={(e) => menu(e, p)}>
        <Icon name={p.pinned ? 'pin' : p.kind === 'issue' ? 'link' : p.kind === 'title' ? 'git' : 'edit'} />
        <div class="flex"><b>{prefName(p)}</b><span class="small">{about(p)}</span></div>
        <button type="button" class="icon" aria-label="Seçenekler, {prefName(p)}" aria-haspopup="menu" onclick={(e) => menu(e, p)}><Icon name="dots" /></button>
      </li>
    {:else}<li class="stub">{prefs.length ? 'Aramaya uyan tercih yok.' : 'Henüz tercih yok. Bir öneriyi bağlayınca ya da uygulayınca burada görünür.'}</li>{/each}
  </ul>
  <div class="pair wrap preffoot">
    <span class="small muted">{found.length > shown.length ? `${found.length} tercihten ${shown.length} tanesi gösteriliyor` : `${found.length} tercih`}</span>
    <div class="row wrap">
      <Sure label="Tümünü unut" question="{prefs.length} tercih silinsin mi? Kayıtların durur." action="Sil" disabled={!prefs.length} onsure={() => act(async () => api.clearMemory())} />
      {#if pages > 1}
        <button type="button" class="mini" aria-label="Önceki tercihler" disabled={!at} onclick={() => (page = at - 1)}><Icon name="left" /></button>
        <button type="button" class="mini" aria-label="Sonraki tercihler" disabled={at >= pages - 1} onclick={() => (page = at + 1)}>Sonraki<Icon name="right" /></button>
      {/if}
    </div>
  </div>
</section>
