<script lang="ts">
  import { fly } from 'svelte/transition';
  import { prefersReducedMotion } from 'svelte/motion';
  import { a } from '../lib/app.svelte.ts';
  import Icon from './Icon.svelte';
  let held = $state(false);
  $effect(() => {
    const shown = a.notice;
    if (!shown || held) return;
    const timer = setTimeout(() => { if (a.notice === shown) a.notice = null; }, shown.warn ? 9000 : 7000);
    return () => clearTimeout(timer);
  });
  const slide = $derived({ y: 14, duration: prefersReducedMotion.current ? 0 : 170 });
</script>

<div class="toast" role="status" aria-live="polite">
  {#key a.notice?.id}
    {#if a.notice}
      <!-- svelte-ignore a11y_no_static_element_interactions -->
      <div
        class={['notice', { caution: a.notice.warn }]} in:fly={slide} onpointerenter={() => (held = true)} onpointerleave={() => (held = false)}>
        <Icon name={a.notice.warn ? 'bell' : 'check'} />{a.notice.text}
        {#if a.notice.undo}<button type="button" onclick={() => a.undo()}>Geri al</button>{/if}
        <button type="button" class={['icon', { alone: !a.notice.undo }]} aria-label="Bildirimi kapat" onclick={() => (a.notice = null)}>
          <Icon name="x" />
        </button>
      </div>
    {/if}
  {/key}
</div>
