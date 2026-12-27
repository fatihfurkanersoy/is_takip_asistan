<script lang="ts">
  // Son kontrol ve eksikler. Sorun yoksa tek saat yazar, ayrıntı basınca açılır.
  import { a, clockOf } from '../lib/app.svelte.ts';
  import Icon from '../parts/Icon.svelte';
  import { desk } from './chat.svelte.ts';
  let menu: HTMLElement, open = $state(false);
  const s = $derived(desk.sync!), mind = $derived(desk.mind!), lost = $derived((desk.box?.rooms ?? []).filter((r) => r.problem)), first = $derived(s.ready + s.missing < s.total);
  const paused = $derived(desk.prefs?.pace === 'paused'), waiting = $derived(s.rest !== null && s.rest > a.now);
  const line = $derived(waiting ? `Sunucu bekletiyor · ${clockOf(s.rest!)}` : s.problem ? s.problem : first ? `${s.ready}/${s.total} konuşma okundu` : s.behind ? 'Eksik günler tamamlanıyor' : s.busy ? 'Kontrol ediliyor…' : s.at ? `Son kontrol ${desk.box?.demo ? '12:00' : clockOf(s.at)}` : 'Daha kontrol edilmedi');
</script>

<button type="button" class={['ch-ghost', 'ch-health', { warn: s.problem || waiting }]} popovertarget="ch-durum" aria-haspopup="dialog" aria-expanded={open} title="Eşitlemenin durumu">
  <Icon name={s.problem || waiting || s.missing ? 'caution' : 'check'} />{line}{#if s.missing} · {s.missing} kaynak eksik{/if}{#if paused} · duraklatıldı{/if}
</button>
<div bind:this={menu} id="ch-durum" popover="auto" class="ch-pop ch-hpop" role="dialog" aria-label="Eşitlemenin durumu" tabindex="-1" onbeforetoggle={(e) => { if (e.newState === 'open') open = true; }} ontoggle={(e) => { if (e.newState !== 'open') open = false; }} onkeydown={(e) => { if (e.key === 'Escape') e.stopPropagation(); }}>
  {#if open}
    <h3>Eşitleme</h3>
    <p>{s.ready} / {s.total} konuşma güncel.{waiting ? ` Sunucu bekletiyor, ${clockOf(s.rest!)} sonrasında sürecek.` : ''}{paused ? ' Kontrol duraklatıldı, Yenile çalışır.' : ''}</p>
    {#if s.behind}<p>Eksik günler tamamlanıyor. Hazır olanlar hemen aranabilir.</p>{/if}
    <p>{mind.state === 'none' ? 'Yapay zekâ bağlı değil, konular kurallarla gruplanıyor.' : mind.state === 'off' ? 'Yapay zekâ özeti Özelleştir’de kapalı.' : mind.state === 'ask' ? 'Yapay zekâ için iznin bekleniyor, konular kurallarla gruplanıyor.' : mind.waiting ? `${mind.waiting} konu yapay zekâyı bekliyor.${mind.problem ? ` ${mind.problem}` : ''}` : 'Konular yapay zekâyla incelendi.'}</p>
    {#if lost.length}
      <h4>Okunamayanlar</h4>
      <ul>{#each lost as r (r.id)}<li><b>{desk.roomOf(r.id)}</b> {r.problem}</li>{/each}</ul>
    {/if}
    <button type="button" class="ch-ghost" onclick={() => { menu.hidePopover(); desk.tune('data'); }}>Arşiv bilgisi</button>
  {/if}
</div>
