<script lang="ts">
  // Günün mesaisi: giriş, çıkış ve mola. Soluk saatler ve öneriler kaydedilene kadar veri sayılmaz.
  import { onMount, untrack } from 'svelte';
  import { clock, fmtDay, type Day } from '../../core/dates.ts';
  import type { DayKind, WorkDay } from '../../core/model.ts';
  import { fieldSpan, hoursProblem, netOf, readClock, readSpan, shortSpan, usualOf } from '../../core/work.ts';
  import { a } from '../lib/app.svelte.ts';
  let { day, hours, onclose }: { day: Day; hours: WorkDay | null; onclose: () => void } = $props();

  const KINDS: [DayKind, string][] = [['work', 'Çalışma günü'], ['leave', 'İzinli'], ['holiday', 'Tatil']];
  const first = untrack(() => hours), { hint, quick, rest } = untrack(() => usualOf(day));
  const time = (n: number | null | undefined) => (n == null ? '' : clock(n));
  let kind = $state<DayKind>(first?.kind ?? 'work');
  let start = $state(time(first?.start)), end = $state(time(first?.end));
  /** Mola yeni mesaide “1h” yazılı gelir, cumartesi molasızdır. Süre gibi yazılır, sıfır mola verilmedi demektir. */
  let pause = $state(fieldSpan(first?.rest ?? rest));
  let warned = $state(false);
  let input = $state<HTMLInputElement>(), pauseInput = $state<HTMLInputElement>(), select: HTMLSelectElement;
  let busy = false;

  function look() {
    const from = readClock(start), to = readClock(end), paused = readSpan(pause, true);
    const fields = { start: from.minutes, end: to.minutes, rest: from.minutes === null && to.minutes === null ? null : paused.minutes };
    return { from, to, paused, fields, problem: from.problem ?? to.problem ?? (paused.problem && `Mola: ${paused.problem}`) ?? hoursProblem(fields) };
  }
  const now = $derived(look()), fields = $derived(now.fields), problem = $derived(now.problem);
  const net = $derived(problem ? null : netOf(fields));
  const status = $derived(
    kind !== 'work' ? 'Yazdığın saatler ve çalışmalar silinmez, eksik süre hesaplanmaz'
    : warned && problem ? problem
    : net !== null ? `Net ${shortSpan(net)}`
    : first ? '' : 'Henüz kaydedilmedi');

  async function put(next: DayKind | null) {
    if (busy) return;
    if (next === 'work' && problem) {
      warned = true;
      return (!now.from.problem && !now.to.problem && now.paused.problem ? pauseInput : input)?.focus();
    }
    busy = true;
    const r = await a.run({ type: 'work.day', day, kind: next, ...(next === 'work' && fields) });
    busy = false;
    if (r) onclose();
  }
  function tidy() {
    // Form kapanırken de çağrılır. O sırada türetilmiş değerler durmuştur, alanlar yeniden okunur.
    const { from, to, paused, problem } = look();
    if (!from.problem) start = time(from.minutes);
    if (!to.problem) end = time(to.minutes);
    if (paused.minutes !== null) pause = fieldSpan(paused.minutes);
    if (start && end) warned = !!problem;
  }
  onMount(() => {
    (input ?? select).focus({ preventScroll: true });
    select.form!.scrollIntoView({ block: 'nearest' });
  });
</script>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<form
  class="inlay hoursform" novalidate aria-label="Mesai, {fmtDay(day)}" onsubmit={(e) => { e.preventDefault(); void put(kind); }}
  onkeydown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); onclose(); } }}>
  <div class="pair wrap">
    <h3>Mesai saatleri</h3>
    <div class="row wrap">
      <span class={['small muted', { warn: kind === 'work' && warned && problem, netnow: kind === 'work' && net !== null }]} role="status">{status}</span>
      <select bind:this={select} bind:value={kind} class="field" aria-label="Günün türü">{#each KINDS as [id, name] (id)}<option value={id}>{name}</option>{/each}</select>
    </div>
  </div>
  <div class="hoursrow">
    {#if kind === 'work'}
      <label>Giriş<input bind:this={input} bind:value={start} class="field" placeholder={clock(hint[0])} inputmode="numeric" autocomplete="off" maxlength="5" onblur={tidy}></label>
      <label>Çıkış<input bind:value={end} class="field" placeholder={clock(hint[1])} inputmode="numeric" autocomplete="off" maxlength="5" onblur={tidy}></label>
      <label>Mola<input
        bind:this={pauseInput} bind:value={pause} class="field" placeholder="1h" title="1, 1h 15m, 1sa15dk ya da 45m. Mola yoksa 0" autocomplete="off" maxlength="24" onfocus={(e) => e.currentTarget.select()} onblur={tidy}></label>
    {/if}
    <button type="submit" class="solid">Kaydet</button>
    <button type="button" class="flat" onclick={onclose}>Vazgeç</button>
  </div>
  <div class="pair wrap quick">
    <div class="row wrap">
      {#if kind === 'work'}
        <span class="small muted">Hızlı seçim</span>
        <button type="button" class="mini" onclick={() => (start = clock(quick[0]))}>Giriş {clock(quick[0])}</button>
        <button type="button" class="mini" onclick={() => (end = clock(quick[1]))}>Çıkış {clock(quick[1])}</button>
      {/if}
      {#if first}<button type="button" class="link" title="Yalnız mesai silinir, çalışmalar durur" onclick={() => put(null)}>Mesaiyi sil</button>{/if}
    </div>
    <div class="row wrap">
      {#each KINDS.slice(1) as [id, name] (id)}{#if first?.kind !== id}<button type="button" class="mini" title="Günü {name.toLocaleLowerCase('tr-TR')} yap" onclick={() => put(id)}>{name}</button>{/if}{/each}
    </div>
  </div>
</form>
