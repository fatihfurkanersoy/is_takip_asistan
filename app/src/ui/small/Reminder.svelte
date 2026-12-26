<script lang="ts">
  // Sağ alttaki hatırlatma kartı. Kapatılana ya da toplantı bitene kadar durur.
  import { onMount } from 'svelte';
  import { clock, instant } from '../../core/dates.ts';
  import type { Card, CardAction, CardView } from '../../core/protocol.ts';
  import { LOGO } from '../design/cizim.ts';
  import { api } from '../lib/bridge.ts';
  import { wear } from '../lib/look.svelte.ts';
  import Icon from '../parts/Icon.svelte';
  import { chime } from './chime.ts';
  import { fit } from './fit.ts';

  let view = $state.raw<CardView | null>(null);
  let now = $state(Date.now());
  let heard = new Set<string>();

  function receive(next: CardView) {
    const fresh = next.cards.some((c) => c.kind === 'meeting' && !heard.has(c.key));
    heard = new Set(next.cards.map((c) => c.key));
    view = next;
    wear(next);
    touch();
    if (fresh && next.sound) chime();
  }
  const touch = () => (now = Date.now() + (view?.shift ?? 0));
  function tick() {
    touch();
    return setTimeout(() => (timer = tick()), 60_000 - (now % 60_000) + 20);
  }
  let timer: ReturnType<typeof setTimeout> | undefined;
  onMount(() => {
    window.asistan.on((event) => event.type === 'cards' && receive(event.view));
    void api.cards().then((first) => {
      receive(first);
      timer = tick();
    });
    return () => clearTimeout(timer);
  });
  const act = (card: Card, action: CardAction) => void api.card(card.key, action);
  function when(card: Extract<Card, { kind: 'meeting' }>) {
    const left = Math.ceil((instant(card.day, card.start) - now) / 60_000);
    return left > 0 ? `${left} dk sonra` : left === 0 ? 'Şimdi başlıyor' : `${-left} dk önce başladı`;
  }
</script>

<div class="iz small-window" style:--steel={view?.accent}>
  {#if view}
    <div class="pings" {@attach fit}>
      {#each view.cards as card (card.key)}
        {#if card.kind === 'meeting'}
          <div class="ping" style:--pc={card.color} role="alertdialog" aria-label="Toplantı hatırlatması: {card.title}">
            <button type="button" class="pinghead" title="Takvimde aç" onclick={() => act(card, 'open')}>
              <span class="row pingtime"><Icon name="bell" />{when(card)}</span>
              <b>{card.title}</b>
              <span class="time">{clock(card.start)} – {clock(card.start + card.duration)}{card.project && ` · ${card.project}`}</span>
              {#if card.place}<span class="row time"><Icon name="pin" />{card.place}</span>{/if}
            </button>
            <div class="row">
              <button type="button" class="solid" onclick={() => act(card, 'ok')}>Tamam</button>
              <button type="button" class="ghost" onclick={() => act(card, 'later')}>5 dk sonra</button>
            </div>
          </div>
        {:else}
          <div class="ping" style:--pc={view.accent}>
            <div class="pinghead">
              <span class="row pingmark">{@html LOGO}<b>Asistan açık kaldı</b></span>
              <span class="summary">Toplantılarını hatırlatmak için saatin yanında bekliyor.</span>
            </div>
            <div class="row">
              <button type="button" class="solid" onclick={() => act(card, 'ok')}>Tamam</button>
              <button type="button" class="ghost" onclick={() => act(card, 'quit')}>Tamamen kapat</button>
            </div>
          </div>
        {/if}
      {/each}
    </div>
  {/if}
</div>
