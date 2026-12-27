<script lang="ts">
  // Son kontrol ve eksikler. Sorun yoksa tek saat yazar, ayrıntı basınca açılır. Beklenirken nedeni ve sonraki denemenin saati yazar (A78).
  import type { RestWhy } from '../../core/chat/box.ts';
  import { clockOf } from '../lib/app.svelte.ts';
  import Icon from '../parts/Icon.svelte';
  import { desk } from './chat.svelte.ts';
  let menu: HTMLElement, open = $state(false);
  const s = $derived(desk.sync!), mind = $derived(desk.mind!), lost = $derived((desk.box?.rooms ?? []).filter((r) => r.problem)), first = $derived(s.ready + s.missing < s.total);
  const paused = $derived(desk.prefs?.pace === 'paused'), rest = $derived(desk.rest);
  const REASONS: Record<RestWhy, string> = {
    busy: 'Kısa sürede çok istek gittiği için Rocket.Chat yeni istek almıyor.', error: 'Rocket.Chat’in sunucusu hata veriyor.', lost: 'Rocket.Chat’in sunucusu kapalı ya da ağ kesik olabilir.',
  };
  const line = $derived(rest ? `${rest.text}${paused ? '' : ` · sonraki deneme ${rest.at}`}` : s.problem ? s.problem : first ? `${s.ready}/${s.total} konuşma okundu` : s.behind ? 'Eksik günler tamamlanıyor' : s.busy ? 'Kontrol ediliyor…' : s.at ? `Son kontrol ${desk.box?.demo ? '12:00' : clockOf(s.at)}` : 'Daha kontrol edilmedi');
</script>

<button type="button" class={['ch-ghost', 'ch-health', { warn: s.problem || rest }]} popovertarget="ch-durum" aria-haspopup="dialog" aria-expanded={open} title="Eşitlemenin durumu">
  <Icon name={s.problem || rest || s.missing ? 'caution' : 'check'} />{line}{#if s.missing} · {s.missing} konuşma okunamadı{/if}{#if paused} · duraklatıldı{/if}
</button>
<div bind:this={menu} id="ch-durum" popover="auto" class="ch-pop ch-hpop" role="dialog" aria-label="Eşitlemenin durumu" tabindex="-1" onbeforetoggle={(e) => { if (e.newState === 'open') open = true; }} ontoggle={(e) => { if (e.newState !== 'open') open = false; }} onkeydown={(e) => { if (e.key === 'Escape') e.stopPropagation(); }}>
  {#if open}
    <h3>Eşitleme</h3>
    <p>{s.ready} / {s.total} konuşma {rest ? 'okundu' : 'güncel'}.{rest && s.at ? ` Son kontrol ${clockOf(s.at)}.` : ''}{paused ? ` Kontrol duraklatıldı, Yenile ${rest && rest.why !== 'lost' ? `${rest.at} olunca ` : ''}çalışır.` : ''}</p>
    {#if rest}<p>{REASONS[rest.why]}{paused ? '' : ` ${rest.at} olunca kendiliğinden yeniden bakılacak${rest.why === 'lost' ? ', beklemek istemezsen Yenile de' : ''}.`} Şimdiye kadar gelen mesajları okuyup arayabilirsin.</p>{/if}
    {#if s.behind}<p>Eksik günler tamamlanıyor. Hazır olanlar hemen aranabilir.</p>{/if}
    <p>{mind.state === 'none' ? 'Yapay zekâ bağlı değil, konular kurallarla gruplanıyor.' : mind.state === 'off' ? 'Yapay zekâ özeti Özelleştir’de kapalı.' : mind.state === 'ask' ? 'Yapay zekâ için iznin bekleniyor, konular kurallarla gruplanıyor.' : mind.waiting ? `${mind.waiting} konu yapay zekâyı bekliyor.${mind.problem ? ` ${mind.problem}` : ''}` : 'Konular yapay zekâyla incelendi.'}</p>
    {#if lost.length}
      <h4>Okunamayanlar</h4>
      <ul>{#each lost as r (r.id)}<li><b>{desk.roomOf(r.id)}</b> {r.problem}</li>{/each}</ul>
    {/if}
    <button type="button" class="ch-ghost" onclick={() => { menu.hidePopover(); desk.tune('data'); }}>Arşiv bilgisi</button>
  {/if}
</div>
