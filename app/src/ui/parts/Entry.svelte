<script lang="ts">
  // Satır içi kısa giriş: alt başlık, adım ya da “Kaldığın yer”.
  import { onMount } from 'svelte';
  import { listLines } from '../../core/text.ts';
  import Icon from './Icon.svelte';
  let { hint, action, limit = 200, value = '', options = [], keep = false, onsave, oncancel, onlines }: {
    hint: string; action: string; limit?: number; value?: string;
    /** Yazarken önerilenler. */
    options?: string[];
    /** Kaydettikten sonra yenisi için açık kalır. */
    keep?: boolean;
    onsave: (text: string) => unknown; oncancel: () => void;
    /** Çok satırlı yapıştırma ayrı ayrı kaydedilebilir. */
    onlines?: (lines: string[]) => unknown;
  } = $props();
  let text = $state('');
  let input: HTMLInputElement;
  const list = $props.id();
  onMount(() => {
    text = value;
    input.focus({ preventScroll: true });
    input.scrollIntoView({ block: 'nearest' });
  });

  async function save(event: SubmitEvent) {
    event.preventDefault();
    const clean = text.trim();
    if (!clean) return input.focus();
    if ((await onsave(clean)) === null) return;
    if (keep) text = '';
  }
  function paste(event: ClipboardEvent) {
    const lines = listLines(event.clipboardData?.getData('text') ?? '');
    if (!onlines || lines.length < 2) return;
    event.preventDefault();
    void onlines(lines);
  }
</script>

<form class="row newstep" onsubmit={save}>
  <input
    bind:this={input} bind:value={text} required class="field flex" maxlength={limit} placeholder={hint} aria-label={hint} autocomplete="off" list={options.length ? list : undefined}
    onpaste={paste} onkeydown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); oncancel(); } }}>
  {#if options.length}<datalist id={list}>{#each options as value (value)}<option {value}></option>{/each}</datalist>{/if}
  <button type="submit" class="solid">{action}</button>
  <button type="button" class="icon" aria-label="Vazgeç" onclick={oncancel}><Icon name="x" /></button>
</form>
