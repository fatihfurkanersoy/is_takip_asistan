<script lang="ts" module>
  import type { Day } from '../../core/dates.ts';
  export interface Column {
    key: Day;
    /** Altındaki yazı: uzun ve kısa hâli. */
    label: [string, string];
    /** Ekran okuyucunun söylediği ve üzerine gelince görünen ad. */
    name: string;
    known: number; net: number | null;
    /** Mesaisi bilinmeyen günlerin süresi. Sütunun üstünde içi boş durur, net mesaiyle karşılaştırılmaz. */
    loose: number;
    /** Süre yerine yazılan durum: “İzinli”, “Tatil”, “Süresiz”. */
    state: string | null;
    facts: string[];
  }
</script>

<script lang="ts">
  // Kayıtlı çalışma ve net mesai sütunları. Süreler sütunun üstünde yazar, dar sütunda “7:10” diye kısalır.
  import { tick } from 'svelte';
  import { shortSpan } from '../../core/work.ts';
  import { axisOf } from '../../core/work-stats.ts';
  let { columns, onpick }: { columns: Column[]; onpick: (key: Day) => void } = $props();

  let box: HTMLElement;
  let width = $state(0), at = $state<number | null>(null);
  /** Yazının yaklaşık genişliği: dar harfler ve noktalama yarım sayılır. */
  const widthOf = (text: string) => [...text].reduce((sum, c) => sum + (/[ .:ıiİl]/.test(c) ? 3.5 : 6.9), 0);
  const brief = (n: number) => (n % 60 ? `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}` : String(n / 60));
  const axis = $derived(axisOf(Math.max(0, ...columns.map((c) => Math.max(c.known, c.net ?? 0)))));
  const lines = $derived(Array.from({ length: axis.top / axis.step }, (_, i) => (i + 1) * axis.step));
  const each = $derived((width - 40) / Math.max(1, columns.length));
  const fits = (texts: string[], gap = 6) => each >= Math.max(0, ...texts.map(widthOf)) + gap;
  /** Sütunun üstündeki yazı: süre, süresi yoksa sığıyorsa günün durumu. */
  const write = $derived([shortSpan, brief].find((f) => fits(columns.map((c) => (c.known ? f(c.known) : '')))));
  const above = (c: Column) => (c.known ? (write?.(c.known) ?? '') : c.state && fits([c.state], 2) ? c.state : '');
  const long = $derived(fits(columns.map((c) => c.label[0])));
  const every = $derived(long ? 1 : Math.max(1, Math.ceil((Math.max(0, ...columns.map((c) => widthOf(c.label[1]))) + 4) / Math.max(1, each))));
  /** Bütün sütunlar tek sekme durağıdır, aralarında oklarla gezilir. */
  const active = $derived(Math.min(at ?? Infinity, columns.length - 1));
  async function move(event: KeyboardEvent) {
    const to = { ArrowLeft: active - 1, ArrowRight: active + 1, Home: 0, End: columns.length - 1 }[event.key];
    if (to === undefined) return;
    event.preventDefault();
    at = Math.min(columns.length - 1, Math.max(0, to));
    await tick();
    box.querySelectorAll<HTMLElement>('.column')[at]?.focus();
  }
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class={['columns', { ticked: write !== shortSpan }]} bind:this={box} bind:clientWidth={width} onkeydown={move}>
  <div class="collines" aria-hidden="true">{#each lines as n (n)}<i style:bottom="{(100 * n) / axis.top}%"><span>{n / 60} sa</span></i>{/each}</div>
  {#each columns as c, i (c.key)}
    <button type="button" class="column" tabindex={i === active ? 0 : -1} aria-label={[c.name, ...c.facts].join(', ')} onfocus={() => (at = i)} onclick={() => onpick(c.key)}>
      <span class={['colvalue', { off: !c.known }]}>{above(c)}</span>
      <span class="colbars">
        {#if c.known}
          <span class="pile" style:height="{(100 * c.known) / axis.top}%">
            {#if c.loose}<i class="loose" style:flex-grow={c.loose}></i>{/if}
            {#if c.known > c.loose}<i class="known" style:flex-grow={c.known - c.loose}></i>{/if}
          </span>
        {/if}
        {#if c.net}<span class="pile" style:height="{(100 * c.net) / axis.top}%"><i class="net"></i></span>{/if}
      </span>
      <span class="collabel">{long ? c.label[0] : (columns.length - 1 - i) % every ? '' : c.label[1]}</span>
      <span class="tip" aria-hidden="true"><b>{c.name}</b>{#each c.facts as fact (fact)}<span>{fact}</span>{/each}</span>
    </button>
  {/each}
</div>
