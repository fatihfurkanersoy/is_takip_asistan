<script lang="ts">
  // Üst çubuktaki zil: uygulamanın genel bildirimleri. Bekleyen GitLab farkları burada sayılmaz, onlar Çalışma Günlüğü’ndeki üçgendedir.
  import { tick } from 'svelte';
  import type { BellItem } from '../../core/protocol.ts';
  import { a, clockOf } from '../lib/app.svelte.ts';
  import { api } from '../lib/bridge.ts';
  import { times } from '../lib/times.svelte.ts';
  import Icon from './Icon.svelte';
  let panel: HTMLElement, open = $state(false);
  /** Açılınca görülmüş sayılır, yeniler kapanana kadar yine de belli durur. */
  let since = $state(0);
  const items = $derived(a.bell.items), fresh = $derived(items.filter((x) => x.at > a.bell.seen).length);
  function toggled(event: ToggleEvent) {
    if (event.newState !== 'open') return void (open = false);
    api.seeBell();
    void tick().then(() => panel.focus({ preventScroll: true }));
  }
  async function go(item: BellItem) {
    panel.hidePopover();
    if (item.go !== 'times') return;
    a.go('worklog');
    // Ekran geçişi bitince üçgen yerindedir.
    for (let i = 0; i < 20 && !document.querySelector('.warner'); i++) await new Promise((r) => setTimeout(r, 25));
    await times.open();
  }
</script>

<button
  type="button" class="search bell" popovertarget="bildirimler" aria-haspopup="dialog" aria-expanded={open} aria-label={fresh ? `Bildirimler, ${fresh} yeni` : 'Bildirimler'} title="Bildirimler">
  <Icon name="bell" />{#if fresh}<i class="freshdot"></i>{/if}
</button>
<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<div
  bind:this={panel} id="bildirimler" popover="auto" class="popbox bellpanel" role="dialog" aria-label="Bildirimler" tabindex="-1" ontoggle={toggled}
  onbeforetoggle={(e) => { if (e.newState === 'open') { since = a.bell.seen; open = true; } }} onkeydown={(e) => { if (e.key === 'Escape') e.stopPropagation(); }}>
  {#if open}
    <i class="underarrow" aria-hidden="true"></i>
    <div class="underhead"><h2>Bildirimler</h2><button type="button" class="icon" aria-label="Kapat" onclick={() => panel.hidePopover()}><Icon name="x" /></button></div>
    <div class="underbody">
      {#each items as item (item.id)}
        <button type="button" class={['bellrow', { fresh: item.at > since }]} onclick={() => go(item)}>
          <span class="badge plain"><Icon name={item.go === 'times' ? 'git' : 'bell'} /></span>
          <span class="underinfo"><b>{item.text}</b><span>{item.about}</span></span><time>{clockOf(item.at)}</time>
        </button>
      {:else}<p class="underempty"><Icon name="bell" />Yeni bildirim yok</p>{/each}
    </div>
    {#if items.length}<div class="underfoot"><button type="button" class="link" onclick={() => api.clearBell()}>Hepsini temizle</button></div>{/if}
  {/if}
</div>
