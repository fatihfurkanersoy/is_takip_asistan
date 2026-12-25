<script module lang="ts">
  /** Odağa girip çıkınca liste kaldığı yerden sürsün. */
  let kept = { place: '', top: 0 };
</script>
<script lang="ts">
  // Uzun liste sayfayı uzatmaz: içinde durduğu panelde kalan yeri kullanır, fazlası kendi içinde kayar. Yeri panelin yerleşimi belirler.
  import { untrack, type Snippet } from 'svelte';
  import { prefersReducedMotion } from 'svelte/motion';
  import { drag } from '../lib/drag.svelte.ts';
  import Icon from './Icon.svelte';
  let { rows, row, what, place = '', children }: {
    /** Sıfır ekrana sığdırır, −1 hepsini gösterir, sayı o kadar satırı kaydırmadan gösterir. */
    rows: number;
    /** Sayılan satırların seçicisi ve “3 iş daha” derkenki adı. Adı yoksa kalan yazılmaz. */
    row: string; what?: string;
    /** Değişince liste başa döner. */
    place?: string;
    children: Snippet;
  } = $props();
  /** Taşma bundan azsa liste kısılmaz, son satır yarım kalmaz. */
  const SLIGHT = 24;
  let box: HTMLElement, list: HTMLElement, inner: HTMLElement;
  let below = $state(0);

  /** Kayan satırın o anki değil, oturacağı yeri. */
  function topOf(node: HTMLElement) {
    let y = 0;
    for (let x: HTMLElement | null = node; x && x !== inner; x = x.offsetParent as HTMLElement | null) y += x.offsetTop;
    return y;
  }
  /** Yuvarlanmamış boy. Tam sayılar toplanırsa satırda form açılınca kartlar bir piksel oynar. */
  const tall = (x: Element) => x.getBoundingClientRect().height;
  const lines = () => [...inner.querySelectorAll<HTMLElement>(row)].filter((x) => !x.closest('[inert]'));
  function measure() {
    const top = list.scrollTop;
    // Karar hep aynı hâlden, sınırsız listeden verilir. O anki hâle bakılsa liste bir kısılıp bir açılır, sayfa titrerdi.
    // Sınıflar doğrudan verilir: kaydırma yeri aynı anda geri yüklenebilsin.
    box.classList.remove('slight');
    list.classList.remove('capped');
    list.style.maxHeight = '';
    // Sayı yazıldıysa sıradaki satırın yarısı da görünür: listenin sürdüğü anlaşılır.
    const next = rows > 0 ? lines()[rows] : undefined;
    if (next) list.style.maxHeight = `${Math.floor(topOf(next) + next.offsetHeight / 2)}px`;
    const over = rows < 0 ? 0 : tall(inner) - tall(list), slight = !next && over > 0.5 && over < SLIGHT;
    box.classList.toggle('slight', slight);
    list.classList.toggle('capped', over > 0.5 && !slight);
    list.scrollTop = top;
    count();
  }
  function count() {
    const end = list.scrollTop + list.clientHeight;
    below = list.scrollHeight - end < 4 ? 0 : lines().filter((x) => topOf(x) + x.offsetHeight / 2 > end).length;
  }

  $effect(() => {
    void rows;
    untrack(measure);
    let frame = 0;
    const later = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(measure); };
    const watch = new ResizeObserver(later);
    for (const x of [inner, box, list.closest('.panel')!, list.closest('.scroll')!]) watch.observe(x);
    return () => { cancelAnimationFrame(frame); watch.disconnect(); };
  });
  $effect(() => {
    if (kept.place !== place && place) kept = { place, top: 0 };
    list.scrollTop = place ? kept.top : 0;
  });
  function scrolled() {
    // Olay bir kare sonra gelir, o arada odağa girildiyse liste kapanmıştır.
    if (!list) return;
    count();
    if (place) kept.top = list.scrollTop;
  }
  const down = () => list.scrollBy({ top: list.clientHeight * 0.8, behavior: prefersReducedMotion.current ? 'auto' : 'smooth' });
</script>

<div class={['fit', { auto: !rows }]} bind:this={box}>
  <div class="fitlist" bind:this={list} onscroll={scrolled}><div class="fitrows" bind:this={inner}>{@render children()}</div></div>
  {#if below && what}<button type="button" class={['below', { away: drag.cargo }]} onclick={down}>{below} {what} daha <Icon name="down" /></button>{/if}
</div>
