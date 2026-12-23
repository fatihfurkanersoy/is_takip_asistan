<script module lang="ts">
  /** Odağa girip çıkınca liste kaldığı yerden sürsün. */
  let kept = { place: '', top: 0 };
</script>
<script lang="ts">
  // Uzun liste sayfayı uzatmaz: altındaki proje kartları ekranda kalacak kadar yer kaplar, fazlası kendi içinde kayar.
  import { untrack, type Snippet } from 'svelte';
  import { prefersReducedMotion } from 'svelte/motion';
  import { drag } from '../lib/drag.svelte.ts';
  import Icon from './Icon.svelte';
  let { rows, row, what, place = '', least = 320, children }: {
    /** Sıfır ekrana sığdırır, −1 hepsini gösterir, sayı o kadar satırı kaydırmadan gösterir. */
    rows: number;
    /** Sayılan satırların seçicisi ve “3 iş daha” derkenki adı. Adı yoksa kalan yazılmaz. */
    row: string; what?: string;
    /** Değişince liste başa döner. */
    place?: string;
    /** Pencere ne kadar kısa olursa olsun listeye kalan en az yer. */
    least?: number;
    children: Snippet;
  } = $props();
  /** Taşma bundan azsa liste kısılmaz, son satır yarım kalmaz. */
  const SLIGHT = 24;
  let list: HTMLElement, inner: HTMLElement;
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
  function room(): number | null {
    const view = list.closest<HTMLElement>('.weekview')!, page = view.parentElement!, scroll = page.parentElement!, column = list.closest<HTMLElement>('.weekview>*')!;
    if (!page.querySelector('.cards') || getComputedStyle(view).gridTemplateColumns.split(' ').length < 2) return null;
    const panels = column.matches('.panel') ? [column] : ([...column.children] as HTMLElement[]);
    // Kısa kalan listenin altındaki boşluk da onundur: listenin değil, içinde durduğu kutunun boyu düşülür.
    const around = panels.reduce((sum, x) => sum + tall(x), 0) + (panels.length - 1) * (parseFloat(getComputedStyle(column).rowGap) || 0) - tall(list.parentElement!);
    return Math.max(least, scroll.clientHeight - (tall(page) - tall(view)) - around);
  }
  function measure() {
    const top = list.scrollTop;
    // Karar hep aynı hâlden, sınırsız listeden verilir. Kısılınca toplantı kutuları alçalır: o anki hâle bakılırsa
    // liste “artık sığıyor” diye açılır, kutular büyüyünce yine kısılır ve sayfa titrer.
    list.classList.remove('capped');
    list.style.maxHeight = '';
    // Sayı yazıldıysa sıradaki satırın yarısı da görünür: listenin sürdüğü anlaşılır.
    const next = rows > 0 ? lines()[rows] : undefined, free = rows ? null : room(), fits = () => free === null || inner.offsetHeight - free < SLIGHT;
    // Sınıf doğrudan verilir: kaydırma yeri aynı anda geri yüklenebilsin.
    list.classList.toggle('capped', !!next || !fits());
    // Alçalan kutularla sığıyorsa sınır gerekmez.
    const most = next ? topOf(next) + next.offsetHeight / 2 : fits() ? null : free;
    list.style.maxHeight = most === null ? '' : `${Math.floor(most)}px`;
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
    for (const x of [inner, list.closest('.panel')!, list.closest('.page')!, list.closest('.scroll')!]) watch.observe(x);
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

<div class="fit">
  <div class="fitlist" bind:this={list} onscroll={scrolled}><div class="fitrows" bind:this={inner}>{@render children()}</div></div>
  {#if below && what}<button type="button" class={['below', { away: drag.cargo }]} onclick={down}>{below} {what} daha <Icon name="down" /></button>{/if}
</div>
