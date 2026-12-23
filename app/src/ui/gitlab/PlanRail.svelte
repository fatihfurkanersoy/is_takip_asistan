<script lang="ts">
  // Çizelgenin yatay kaydırma çubuğu. En eski açılıştan en uzak son tarihe kadar uzanır.
  import Icon from '../parts/Icon.svelte';
  import { team } from './team.svelte.ts';
  let { controls }: { controls: string } = $props();
  const first = $derived(team.reach.from), last = $derived(team.reach.to - team.days);
  const share = $derived((team.days / (team.reach.to - first)) * 100), part = $derived((team.at - first) / (last - first));
  let rail: HTMLElement, thumb: HTMLElement;

  function grab(event: PointerEvent) {
    if (event.button !== 0) return;
    const box = rail.getBoundingClientRect(), own = thumb.getBoundingClientRect(), on = event.clientX >= own.left && event.clientX <= own.right;
    // Çubuğun dışına basılınca çizelge o yere gelir.
    const hold = on ? event.clientX - own.left : own.width / 2;
    const move = (e: PointerEvent) => team.move(Math.round(first + ((e.clientX - box.left - hold) / (box.width - own.width)) * (last - first)));
    const end = () => {
      rail.removeEventListener('pointermove', move);
      rail.removeEventListener('lostpointercapture', end);
    };
    rail.setPointerCapture(event.pointerId);
    rail.addEventListener('pointermove', move);
    rail.addEventListener('lostpointercapture', end);
    if (!on) move(event);
  }
  function key(event: KeyboardEvent) {
    if (event.ctrlKey || event.altKey || event.metaKey) return;
    const to = { ArrowLeft: team.at - 1, ArrowRight: team.at + 1, PageUp: team.at - team.days, PageDown: team.at + team.days, Home: first, End: last }[event.key];
    if (to === undefined) return;
    event.preventDefault();
    team.move(to);
  }
</script>

<div class="gl-foot">
  <span class="gl-footname"><Icon name="span" />Zaman çizelgesi</span>
  <button type="button" class="icon" aria-label="Çizelgeyi geriye kaydır" onclick={() => team.shift(-1)}><Icon name="left" /></button>
  <div
    bind:this={rail} class="gl-rail" role="scrollbar" tabindex="0" aria-label="Zaman çizelgesi" aria-controls={controls} aria-orientation="horizontal"
    aria-valuemin={0} aria-valuemax={last - first} aria-valuenow={Math.round(team.at - first)} aria-valuetext={team.spread} onpointerdown={grab} onkeydown={key}>
    <i bind:this={thumb} style:--share="{share}%" style:--part={part}></i>
  </div>
  <button type="button" class="icon" aria-label="Çizelgeyi ileriye kaydır" onclick={() => team.shift(1)}><Icon name="right" /></button>
</div>
