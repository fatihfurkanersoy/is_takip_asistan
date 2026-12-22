<script lang="ts">
  // Saklanan bir Rocket.Chat mesajı. Metni gelmediyse nedenini ve ne yapılacağını söyler.
  import { fmtDay } from '../../core/dates.ts';
  import type { Message } from '../../core/model.ts';
  import { messageLink, messageName } from '../../core/rocket.ts';
  import { webUrl } from '../../core/text.ts';
  import { a, attempt } from '../lib/app.svelte.ts';
  import { api } from '../lib/bridge.ts';
  import { flash } from '../lib/flash.ts';
  import { openLink, openMenu } from '../lib/menus.ts';
  let { m }: { m: Message } = $props();

  const status = $derived(a.status.rocket), connected = $derived(a.settings.rocket.on && status.ready);
  const link = $derived(messageLink(m.ref ?? '')), host = (url: string) => URL.parse(url)?.host ?? url;
  const long = $derived(m.text.length > 420 || m.text.split('\n').length > 8);
  let whole = $state(false);
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
  class="summary quote" data-flash={a.flash === m.id || undefined} {@attach flash(m.id)}
  oncontextmenu={(e) => openMenu(e, 'Mesaj', [{ icon: 'trash', label: 'Mesajı sil', danger: true, run: () => void a.run({ type: 'message.remove', id: m.id }) }])}>
  {#if m.text}
    <div class={['said', { clipped: long && !whole }]}>“{m.text}”</div>
    {#if long}<button type="button" class="inline" aria-expanded={whole} onclick={() => (whole = !whole)}>{whole ? 'Kısalt' : 'Devamını göster'}</button>{/if}
  {:else}
    {messageName(m)}
    {#if !a.demo}
      <div class="small muted">
        {#if !connected}
          Metni de gelsin istersen <button type="button" class="inline" onclick={() => a.go('settings')}>Rocket.Chat’i bağla</button>
        {:else if link?.url !== a.settings.rocket.url}
          Bu mesaj {host(link?.url ?? '')} adresinde, bağlı sunucun {host(a.settings.rocket.url)}.
        {:else if status.busy}
          Metni okunuyor…
        {:else}
          Metni okunamadı. {status.problem ?? 'Silinmiş olabilir ya da o odaya erişimin yok.'}
          <button type="button" class="inline" onclick={() => attempt(() => api.readRocket())}>Yeniden dene</button>
        {/if}
        {#if !status.busy}<button type="button" class="inline" onclick={() => a.show({ type: 'message', projectId: m.projectId, ref: m.ref! })}>Metnini yaz</button>{/if}
      </div>
    {/if}
  {/if}
  <div class="time">
    {[m.author, fmtDay(m.day), !webUrl(m.ref ?? '') && m.ref].filter(Boolean).join(' · ')}{#if webUrl(m.ref ?? '')}{' · '}<button type="button" class="inline" onclick={() => openLink(m.ref!)}>Mesaja git</button>{/if}
  </div>
</div>
