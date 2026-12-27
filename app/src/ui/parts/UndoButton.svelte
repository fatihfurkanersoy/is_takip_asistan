<script lang="ts">
  // Geri al ve basınca ne olacağı. Metin fareyle üzerine gelince ve klavyeyle seçilince okunur.
  // Geçmiş’te (`ghost`) hangi işlem olduğu da yazar. Bildirim onu zaten söyler, orada yalnız etkisi vardır.
  import { a } from '../lib/app.svelte.ts';
  import Icon from './Icon.svelte';
  let { ghost = false }: { ghost?: boolean } = $props();
  const id = $props.id(), undo = $derived(a.undoInfo.undo), tip = $derived(!!undo && (ghost || !!undo.effect));
</script>

<span class="undoing">
  <button type="button" class={{ ghost }} disabled={!undo} aria-describedby={tip ? id : undefined} onclick={() => a.undo()}>{#if ghost}<Icon name="undo" />{/if}Geri al</button>
  {#if undo && tip}<span class="tip" {id} role="tooltip">{#if ghost}<b>{undo.text.replace(/\.$/, '')}{undo.about && `: ${undo.about}`}</b>{/if}{#if undo.effect}<span>{undo.effect}</span>{/if}</span>{/if}
</span>
