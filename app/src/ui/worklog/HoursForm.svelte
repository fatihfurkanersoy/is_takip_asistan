<script lang="ts">
  // Günün mesaisi: giriş, çıkış ve mola. Soluk saatler ve öneriler kaydedilene kadar veri sayılmaz.
  import { onMount, untrack } from 'svelte';
  import { clock, fmtDay, type Day } from '../../core/dates.ts';
  import type { DayKind, WorkDay } from '../../core/model.ts';
  import { hoursProblem, netOf, readClock, readSpan, shortSpan } from '../../core/work.ts';
  import { a } from '../lib/app.svelte.ts';
  let { day, hours, onclose }: { day: Day; hours: WorkDay | null; onclose: () => void } = $props();

  const KINDS: [DayKind, string][] = [['work', 'Çalışma günü'], ['leave', 'İzinli'], ['holiday', 'Tatil']];
  const first = untrack(() => hours);
  const time = (n: number | null | undefined) => (n == null ? '' : clock(n));
  let kind = $state<DayKind>(first?.kind ?? 'work');
  let start = $state(time(first?.start)), end = $state(time(first?.end)), rest = $state(String(first?.rest ?? 60));
  let warned = $state(false);
  let input = $state<HTMLInputElement>(), select: HTMLSelectElement;
  let busy = false;

  const from = $derived(readClock(start)), to = $derived(readClock(end));
  /** “60” dakikadır, “1 sa” ve “1:00” da anlaşılır. */
  const pause = $derived(/^\d*$/.test(rest.trim()) ? { minutes: rest.trim() ? Number(rest) : null, problem: null } : readSpan(rest));
  const fields = $derived({ start: from.minutes, end: to.minutes, rest: from.minutes === null && to.minutes === null ? null : pause.minutes });
  const problem = $derived(from.problem ?? to.problem ?? (pause.problem && 'Molayı dakika olarak yaz, örneğin 60.') ?? hoursProblem(fields));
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
      return input?.focus();
    }
    busy = true;
    const r = await a.run({ type: 'work.day', day, kind: next, ...(next === 'work' && fields) });
    busy = false;
    if (r) onclose();
  }
  function tidy() {
    start = from.problem ? start : time(from.minutes);
    end = to.problem ? end : time(to.minutes);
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
      <label>Giriş<input bind:this={input} bind:value={start} class="field" placeholder="06:00" inputmode="numeric" autocomplete="off" maxlength="5" onblur={tidy}></label>
      <label>Çıkış<input bind:value={end} class="field" placeholder="17:00" inputmode="numeric" autocomplete="off" maxlength="5" onblur={tidy}></label>
      <label>Mola (dk)<input bind:value={rest} class="field" placeholder="60" inputmode="numeric" autocomplete="off" maxlength="12" onblur={tidy}></label>
    {/if}
    <button type="submit" class="solid">Kaydet</button>
    <button type="button" class="flat" onclick={onclose}>Vazgeç</button>
  </div>
  <div class="pair wrap quick">
    <div class="row wrap">
      {#if kind === 'work'}
        <span class="small muted">Hızlı seçim</span>
        <button type="button" class="mini" onclick={() => (start = '08:30')}>Giriş 08:30</button>
        <button type="button" class="mini" onclick={() => (end = '18:30')}>Çıkış 18:30</button>
      {/if}
      {#if first}<button type="button" class="link" title="Yalnız mesai silinir, çalışmalar durur" onclick={() => put(null)}>Mesaiyi sil</button>{/if}
    </div>
    <div class="row wrap">
      {#each KINDS.slice(1) as [id, name] (id)}{#if first?.kind !== id}<button type="button" class="mini" title="Günü {name.toLocaleLowerCase('tr-TR')} yap" onclick={() => put(id)}>{name}</button>{/if}{/each}
    </div>
  </div>
</form>
