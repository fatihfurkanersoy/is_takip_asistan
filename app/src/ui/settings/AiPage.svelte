<script lang="ts">
  // Ayarlar → Yapay zekâ ve onun içindeki gelişmiş ayarlar. Hazır ayarlarla çalışır, gelişmiş bölüme girmek gerekmez.
  import { onMount, untrack } from 'svelte';
  import { a, type AiPage } from '../lib/app.svelte.ts';
  import Icon from '../parts/Icon.svelte';
  import AiHome from './AiHome.svelte';
  import AiHistory from './AiHistory.svelte';
  import AiMemory from './AiMemory.svelte';
  import AiPrompts from './AiPrompts.svelte';

  const id = $props.id();
  const TABS = [['prompts', 'Promptlar'], ['memory', 'Hafıza ve bağlam'], ['log', 'İşlem geçmişi']] as const;
  const page = $derived(a.aiPage ?? 'home'), status = $derived(a.status.ai);
  const link = $derived(!a.settings.ai.on ? null : status.problem || !status.ready ? ['bad', 'Yanıt alınamıyor'] : ['good', 'Bağlı']);
  let head: HTMLElement, last = untrack(() => page);

  /** Bağlantı kapalıyken yalnız hafıza ve geçmiş açılır, dönüşü ayarların kendisidir. */
  const open = (to: AiPage) => void (a.aiPage = to === 'home' && !a.settings.ai.on ? null : to);
  // Basılan düğme ekranla birlikte gidince odak açılan sekmeye, dönüşte açan düğmeye geçer. Esc ile dönünce de öyledir.
  $effect(() => {
    const from = last;
    if (page === from) return;
    last = page;
    head.parentElement!.querySelector<HTMLElement>(page === 'home' ? `[data-opens=${from}]` : '[role=tab][aria-selected=true]')?.focus({ preventScroll: true });
  });
  function key(event: KeyboardEvent) {
    const n = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (!n) return;
    event.preventDefault();
    open(TABS[(TABS.findIndex(([x]) => x === page) + n + TABS.length) % TABS.length]![0]);
  }
  onMount(() => head.querySelector<HTMLElement>('button')!.focus({ preventScroll: true }));
</script>

<div class="pair wrap aihead" bind:this={head}>
  <div class="row">
    <button type="button" class="ghost goback" aria-label={page === 'home' || !a.settings.ai.on ? 'Ayarlara dön' : 'Yapay zekâ ayarlarına dön'} title="Geri" onclick={() => (page === 'home' ? (a.aiPage = null) : open('home'))}><Icon name="left" /></button>
    <h1>{page === 'home' ? 'Yapay zekâ' : 'Gelişmiş AI ayarları'}</h1>
  </div>
  {#if link}<span class="row small linkstate" data-state={link[0]}><i></i>{link[1]}</span>{:else}<span class="small muted">Bağlı değil</span>{/if}
</div>
{#if page === 'home'}<AiHome onopen={open} />
{:else}
  <div class="linetabs" role="tablist" aria-label="Gelişmiş ayarlar" tabindex="-1" onkeydown={key}>
    {#each TABS as [what, name] (what)}
      <button type="button" role="tab" id="{id}-{what}" aria-selected={page === what} aria-controls="{id}-alan" tabindex={page === what ? 0 : -1} onclick={() => open(what)}>{name}</button>
    {/each}
  </div>
  <div class="aibody" role="tabpanel" id="{id}-alan" aria-labelledby="{id}-{page}">
    {#if page === 'prompts'}<AiPrompts />{:else if page === 'memory'}<AiMemory />{:else}<AiHistory />{/if}
  </div>
{/if}
