<script lang="ts">
  // Satırdaki süre. Tıklayınca ya da rakam yazınca yerinde düzenlenir: Enter kaydeder, Esc vazgeçer.
  // Başka programa geçince yazılan yarım kalmaz, dönünce aynı yerden sürer.
  import { tick } from 'svelte';
  import type { WorkEntry } from '../../core/model.ts';
  import { readSpan, shortSpan } from '../../core/work.ts';
  import { a } from '../lib/app.svelte.ts';
  let { entry }: { entry: WorkEntry } = $props();
  /** Yazılan metin. Boşsa hücre kapalıdır. */
  let typed = $state<string | null>(null);
  let warned = $state(false);
  let button = $state<HTMLButtonElement>(), input = $state<HTMLInputElement>();
  let busy = false;
  const shown = $derived(entry.minutes === null ? '' : shortSpan(entry.minutes));
  const reading = $derived(readSpan(typed ?? ''));
  const hint = $derived(warned && reading.problem ? reading.problem : reading.problem ? '' : reading.minutes === null ? 'Süre bilinmiyor' : `= ${shortSpan(reading.minutes)}`);

  async function open(text: string) {
    typed = text;
    warned = false;
    await tick();
    input?.focus({ preventScroll: true });
    if (text === shown) input?.select();
  }
  async function close(back: boolean) {
    typed = null;
    if (!back) return;
    await tick();
    button?.focus({ preventScroll: true });
  }
  async function save(back: boolean) {
    if (typed === null || busy) return;
    const { minutes, problem } = reading;
    if (problem && back) return void (warned = true);
    // Yazılan okunamadıysa önceki süre kalır.
    if (problem) a.say(`Süre değişmedi. ${problem}`, { warn: true, keep: false });
    else if (minutes !== entry.minutes) {
      busy = true;
      await a.run({ type: 'work.edit', id: entry.id, minutes });
      busy = false;
    }
    await close(back);
  }
  function keys(event: KeyboardEvent) {
    if (event.key !== 'Escape') return;
    event.stopPropagation();
    void close(true);
  }
  function type(event: KeyboardEvent) {
    // Rakam yazmak ekran değiştirmesin, süreyi yazmaya başlasın.
    if (!/^\d$/.test(event.key) || event.ctrlKey || event.altKey || event.metaKey) return;
    event.preventDefault();
    void open(event.key);
  }
</script>

{#if typed === null}
  <button
    bind:this={button} type="button" class={['spancell', { unset: !shown }]} aria-label="Süre, {entry.title}{shown ? `, ${shown}` : ', girilmedi'}" title="Süreyi değiştir"
    onclick={() => open(shown)} onkeydown={type}>{shown || 'Süre gir'}</button>
{:else}
  <form class="spanedit" novalidate onsubmit={(e) => { e.preventDefault(); void save(true); }}>
    <input
      bind:this={input} bind:value={typed} class="spancell" aria-label="Süre, {entry.title}" aria-describedby="okunan-{entry.id}" autocomplete="off" maxlength="24" placeholder="2,5"
      onkeydown={keys} onblur={() => { if (document.hasFocus()) void save(false); }}>
    <span class={['spanhint', { warn: warned && reading.problem }]} id="okunan-{entry.id}" role="status">{hint}</span>
  </form>
{/if}
