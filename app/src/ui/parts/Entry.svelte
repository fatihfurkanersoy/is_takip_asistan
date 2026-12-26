<script lang="ts">
  // Satır içi kısa giriş: alt başlık, adım ya da “Kaldığın yer”.
  import { onMount } from 'svelte';
  import { listLines } from '../../core/text.ts';
  import { asText } from '../lib/options.ts';
  import Icon from './Icon.svelte';
  import IssueSearch from './IssueSearch.svelte';
  let { hint, action, limit = 200, value = '', issue = false, keep = false, onsave, oncancel, onlines }: {
    hint: string; action: string; limit?: number; value?: string;
    /** GitLab işi yazılır: yazarken bulunan işlerden seçilir. */
    issue?: boolean;
    /** Kaydettikten sonra yenisi için açık kalır. */
    keep?: boolean;
    onsave: (text: string) => unknown; oncancel: () => void;
    /** Çok satırlı yapıştırma ayrı ayrı kaydedilebilir. */
    onlines?: (lines: string[]) => unknown;
  } = $props();
  let text = $state('');
  let input = $state<HTMLInputElement>(), search = $state<IssueSearch>();
  onMount(() => {
    text = value;
    if (!input) return search!.focus();
    input.focus({ preventScroll: true });
    input.scrollIntoView({ block: 'nearest' });
  });

  async function save(event: SubmitEvent) {
    event.preventDefault();
    const clean = text.trim();
    if (!clean) return (input ?? search)!.focus();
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
  {#if issue}
    <IssueSearch bind:this={search} bind:text label={hint} placeholder={hint} floating onpick={(i) => { text = asText(i); search?.focus(true); }} />
  {:else}<input
    bind:this={input} bind:value={text} required class="field flex" maxlength={limit} placeholder={hint} aria-label={hint} autocomplete="off"
    onpaste={paste} onkeydown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); oncancel(); } }}>{/if}
  <button type="submit" class="solid">{action}</button>
  <button type="button" class="icon" aria-label="Vazgeç" onclick={oncancel}><Icon name="x" /></button>
</form>
