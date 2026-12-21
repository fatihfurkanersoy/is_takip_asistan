<script lang="ts">
  // Satır içi kısa giriş: alt başlık, adım ya da “Kaldığın yer”.
  import { onMount } from 'svelte';
  import Icon from './Icon.svelte';
  let { hint, action, limit = 200, value = '', keep = false, onsave, oncancel, onlines }: {
    hint: string; action: string; limit?: number; value?: string;
    /** Kaydettikten sonra yenisi için açık kalır. */
    keep?: boolean;
    onsave: (text: string) => unknown; oncancel: () => void;
    /** Çok satırlı yapıştırma ayrı ayrı kaydedilebilir. */
    onlines?: (lines: string[]) => unknown;
  } = $props();
  let text = $state('');
  let input: HTMLInputElement;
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
    const lines = (event.clipboardData?.getData('text') ?? '').split(/\r?\n/)
      .map((l) => l.replace(/^\s*(?:[-*•]|\d+[.)])?\s*(?:\[[ x]\])?\s*/i, '').trim()).filter(Boolean);
    if (!onlines || lines.length < 2) return;
    event.preventDefault();
    void onlines(lines);
  }
</script>

<form class="row newstep" onsubmit={save}>
  <input
    bind:this={input} bind:value={text} required class="field flex" maxlength={limit} placeholder={hint} aria-label={hint} autocomplete="off"
    onpaste={paste} onkeydown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); oncancel(); } }}>
  <button type="submit" class="solid">{action}</button>
  <button type="button" class="icon" aria-label="Vazgeç" onclick={oncancel}><Icon name="x" /></button>
</form>
