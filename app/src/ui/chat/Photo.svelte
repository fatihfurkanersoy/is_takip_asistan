<script lang="ts">
  // Fotoğraf penceresi: tekerlek, çift tık, artı ve eksi yakınlaştırır; sürüklemek ve oklar gezdirir; Sığdır, Esc ve kapat vardır.
  import { onMount } from 'svelte';
  import Icon from '../parts/Icon.svelte';
  import { viewer, type Shown } from './viewer.svelte.ts';
  let { photo }: { photo: Shown } = $props();
  const MOST = 4, STEP = 0.25, MOVE = 35;
  let box: HTMLDialogElement, crop: HTMLElement;
  let zoom = $state(1), x = $state(0), y = $state(0);
  let drag: { id: number; x: number; y: number } | null = null;
  const held = (n: number, size: number) => { const most = (size * (zoom - 1)) / 2; return Math.min(most, Math.max(-most, n)); };
  function pan(toX: number, toY: number) {
    x = held(toX, crop.clientWidth);
    y = held(toY, crop.clientHeight);
  }
  /** `px`, `py`: ortadan uzaklık. O nokta yerinde kalır. */
  function scale(to: number, px = 0, py = 0) {
    const next = Math.min(MOST, Math.max(1, Math.round(to * 100) / 100)), toX = px - ((px - x) * next) / zoom, toY = py - ((py - y) * next) / zoom;
    zoom = next;
    pan(toX, toY);
  }
  function at(event: MouseEvent, to: number) {
    const r = crop.getBoundingClientRect();
    scale(to, event.clientX - r.left - r.width / 2, event.clientY - r.top - r.height / 2);
  }
  function keys(event: KeyboardEvent) {
    event.stopPropagation();
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const { key } = event;
    if (key === '+' || key === '=') scale(zoom + STEP);
    else if (key === '-') scale(zoom - STEP);
    else if (key === '0') scale(1);
    else if (key.startsWith('Arrow') && zoom > 1) pan(x + (key === 'ArrowLeft' ? MOVE : key === 'ArrowRight' ? -MOVE : 0), y + (key === 'ArrowUp' ? MOVE : key === 'ArrowDown' ? -MOVE : 0));
    else return;
    event.preventDefault();
  }
  onMount(() => {
    box.showModal();
    // Svelte tekerleği edilgen dinler, sayfanın kayması böyle önlenir.
    const wheel = (event: WheelEvent) => {
      if (!event.deltaY || event.ctrlKey) return;
      event.preventDefault();
      at(event, zoom + (event.deltaY < 0 ? STEP : -STEP));
    };
    crop.addEventListener('wheel', wheel, { passive: false });
    return () => crop.removeEventListener('wheel', wheel);
  });
</script>

<svelte:window onresize={() => pan(x, y)} />
<!-- svelte-ignore a11y_no_noninteractive_element_interactions, a11y_click_events_have_key_events -->
<dialog bind:this={box} class="ch-photo" aria-label={photo.name} onclose={() => viewer.close()} onkeydown={keys} onclick={(e) => { if (e.target === box) box.close(); }}>
  <div class="ch-phead">
    <div><b>{photo.name}</b><span>{photo.about}</span></div>
    <button type="button" class="icon" aria-label="Fotoğrafı kapat" onclick={() => box.close()}><Icon name="x" /></button>
  </div>
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div
    bind:this={crop} class="ch-crop" data-move={zoom > 1 || undefined} ondblclick={(e) => at(e, zoom > 1 ? 1 : 2)}
    onpointerdown={(e) => { if (zoom <= 1 || e.button !== 0) return; crop.setPointerCapture(e.pointerId); drag = { id: e.pointerId, x: e.clientX - x, y: e.clientY - y }; }}
    onpointermove={(e) => { if (drag?.id === e.pointerId) pan(e.clientX - drag.x, e.clientY - drag.y); }}
    onpointerup={() => (drag = null)} onpointercancel={() => (drag = null)} onlostpointercapture={() => (drag = null)}>
    <img src={photo.src} alt={photo.name} draggable="false" style:transform="translate({x}px, {y}px) scale({zoom})">
  </div>
  <div class="ch-pfoot">
    <span>Tekerlek ya da çift tık yakınlaştırır, sürükleyince gezinirsin.</span>
    <div class="row">
      <button type="button" class="ch-tool" aria-label="Uzaklaştır" disabled={zoom === 1} onclick={() => scale(zoom - STEP)}><Icon name="minus" /></button>
      <b aria-live="polite">%{Math.round(zoom * 100)}</b>
      <button type="button" class="ch-tool" aria-label="Yakınlaştır" disabled={zoom === MOST} onclick={() => scale(zoom + STEP)}><Icon name="plus" /></button>
      <button type="button" class="ch-tool" disabled={zoom === 1} onclick={() => scale(1)}><Icon name="frame" />Sığdır</button>
    </div>
  </div>
</dialog>
