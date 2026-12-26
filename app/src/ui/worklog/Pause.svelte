<script lang="ts">
  // Gün başlığındaki mola. Süre düz yazıdır, üstünde duran görünmez yerel seçici hazır süreleri açar.
  // Listede olmayan süre mesai formunda yazılır. Burada olduğu gibi görünür, yeni bir seçim yapılmadıkça değişmez.
  import { fmtDay, type Day } from '../../core/dates.ts';
  import { restSpan, RESTS } from '../../core/work.ts';
  import { a } from '../lib/app.svelte.ts';
  import Icon from '../parts/Icon.svelte';
  let { day, rest }: { day: Day; rest: number } = $props();

  let select: HTMLSelectElement;
  /** Listede olmayan sürede −1’dir: hiçbiri seçili görünmez. */
  const at = $derived(RESTS.indexOf(rest));
  $effect(() => { select.selectedIndex = at; });
  async function pick() {
    const minutes = RESTS[select.selectedIndex];
    // Mesaiden uzun mola kaydedilmez. Nedeni bildirimde yazar, seçici son geçerli süreye döner.
    if (minutes !== undefined && !(await a.run({ type: 'work.day', day, kind: 'work', rest: minutes }))) select.selectedIndex = at;
  }
</script>

<label class="pause" title="Molayı değiştir">
  <span aria-hidden="true">Mola {restSpan(rest)}</span><Icon name="fold" />
  <select bind:this={select} aria-label="Mola, {fmtDay(day)}{at < 0 ? `, şimdi ${restSpan(rest)}` : ''}" onchange={pick}>{#each RESTS as n (n)}<option>{restSpan(n)}</option>{/each}</select>
</label>
