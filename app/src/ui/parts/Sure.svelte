<script lang="ts">
  // Geri alınamayan küçük temizlikler: ilk basış sorar, ikincisi yapar.
  import { tick } from 'svelte';
  import Icon from './Icon.svelte';
  let { label, question, action, disabled = false, onsure }: { label: string; question: string; action: string; disabled?: boolean; onsure: () => void } = $props();
  let asking = $state(false), box: HTMLElement;
  async function ask(on: boolean) {
    asking = on;
    await tick();
    box.querySelector('button')?.focus({ preventScroll: true });
  }
</script>

<div class="row wrap sure" bind:this={box} role="group" aria-label={label}>
  {#if asking && !disabled}
    <span class="small" role="alert">{question}</span>
    <button type="button" class="mini" onclick={() => { onsure(); void ask(false); }}>{action}</button>
    <button type="button" class="link" onclick={() => ask(false)}>Vazgeç</button>
  {:else}<button type="button" class="link" {disabled} onclick={() => ask(true)}><Icon name="trash" />{label}</button>{/if}
</div>
