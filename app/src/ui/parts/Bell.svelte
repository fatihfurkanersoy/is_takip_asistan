<script lang="ts">
  // Üst çubuktaki zil: uygulamanın genel bildirimleri. Bekleyen GitLab farkları burada sayılmaz, onlar Çalışma Günlüğü’ndeki üçgendedir.
  // Geçmiş, son 30 günün hepsidir: temizlenen bildirimler ve ekranın altında bir an görünüp giden uyarılar da orada durur.
  import { tick } from 'svelte';
  import { addDays, clock, dayAt, dayName, fmtFar, minutesAt, type Day } from '../../core/dates.ts';
  import type { BellItem } from '../../core/protocol.ts';
  import { a, clockOf } from '../lib/app.svelte.ts';
  import { api } from '../lib/bridge.ts';
  import { times } from '../lib/times.svelte.ts';
  import Icon from './Icon.svelte';
  let panel: HTMLElement, open = $state(false), past = $state(false);
  /** Açılınca görülmüş sayılır, yeniler kapanana kadar yine de belli durur. */
  let since = $state(0);
  const items = $derived(a.bell.items.filter((x) => !x.past)), fresh = $derived(items.filter((x) => x.at > a.bell.seen).length);
  const days = $derived([...Map.groupBy(a.bell.items, (x) => dayAt(x.at))]);
  const heading = (day: Day) => (day === a.today ? 'Bugün' : day === addDays(a.today, -1) ? 'Dün' : `${fmtFar(day, a.today)} ${dayName(day)}`);
  function toggled(event: ToggleEvent) {
    if (event.newState !== 'open') return void (open = false);
    api.seeBell();
    void focus();
  }
  async function focus() {
    await tick();
    panel.focus({ preventScroll: true });
  }
  function turn(to: boolean) {
    past = to;
    // Basılan düğme listeyle birlikte gitti.
    void focus();
  }
  async function go(item: BellItem) {
    panel.hidePopover();
    if (item.go === 'chat') return a.go('chat');
    if (item.go === 'task') return a.reveal('task', item.task!);
    if (item.go !== 'times') return;
    a.go('worklog');
    // Ekran geçişi bitince üçgen yerindedir.
    for (let i = 0; i < 20 && !document.querySelector('.warner'); i++) await new Promise((r) => setTimeout(r, 25));
    await times.open();
  }
</script>

{#snippet row(item: BellItem, time: string)}
  {#snippet inside()}
    <span class="badge plain"><Icon name={item.go === 'times' || item.go === 'task' ? 'git' : item.go === 'chat' ? 'chat' : 'bell'} /></span>
    <span class="underinfo"><b>{item.text}</b>{#if item.about}<span>{item.about}</span>{/if}</span><time>{time}</time>
  {/snippet}
  {#if item.go}<button type="button" class={['bellrow', { fresh: item.at > since && !item.past }]} onclick={() => go(item)}>{@render inside()}</button>
  {:else}<div class={['bellrow', { fresh: item.at > since && !item.past }]}>{@render inside()}</div>{/if}
{/snippet}

<button
  type="button" class="search bell" popovertarget="bildirimler" aria-haspopup="dialog" aria-expanded={open} aria-label={fresh ? `Bildirimler, ${fresh} yeni` : 'Bildirimler'} title="Bildirimler">
  <Icon name="bell" />{#if fresh}<i class="freshdot"></i>{/if}
</button>
<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<div
  bind:this={panel} id="bildirimler" popover="auto" class="popbox bellpanel" role="dialog" aria-label={past ? 'Geçmiş bildirimler' : 'Bildirimler'} tabindex="-1" ontoggle={toggled}
  onbeforetoggle={(e) => { if (e.newState === 'open') { since = a.bell.seen; past = false; open = true; } }} onkeydown={(e) => { if (e.key === 'Escape') e.stopPropagation(); }}>
  {#if open}
    <i class="underarrow" aria-hidden="true"></i>
    <div class="underhead">
      {#if past}<button type="button" class="icon" aria-label="Bildirimlere dön" title="Bildirimlere dön" onclick={() => turn(false)}><Icon name="left" /></button>{/if}
      <h2>{past ? 'Geçmiş bildirimler' : 'Bildirimler'}</h2><button type="button" class="icon" aria-label="Kapat" onclick={() => panel.hidePopover()}><Icon name="x" /></button>
    </div>
    <div class="underbody">
      {#if past}
        {#each days as [day, list] (day)}
          <h3 class="bellday">{heading(day)}</h3>
          {#each list as item (item.id)}{@render row(item, clock(minutesAt(item.at)))}{/each}
        {:else}<p class="underempty"><Icon name="history" />Son 30 günde bildirim yok</p>{/each}
      {:else}
        {#each items as item (item.id)}{@render row(item, clockOf(item.at))}
        {:else}<p class="underempty"><Icon name="bell" />Yeni bildirim yok</p>{/each}
      {/if}
    </div>
    <div class="underfoot bellfoot">
      {#if past}
        {#if days.length}<button type="button" class="link" onclick={() => { api.wipeBell(); void focus(); }}>Geçmişi sil</button>{/if}
      {:else}
        <button type="button" class="link" onclick={() => turn(true)}><Icon name="history" />Geçmiş bildirimler</button>
        {#if items.length}<button type="button" class="link" title="Geçmişte durur" onclick={() => { api.clearBell(); void focus(); }}>Hepsini temizle</button>{/if}
      {/if}
    </div>
  {/if}
</div>
