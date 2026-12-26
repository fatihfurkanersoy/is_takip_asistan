<script lang="ts">
  import { fly } from 'svelte/transition';
  import { prefersReducedMotion } from 'svelte/motion';
  import { a } from '../lib/app.svelte.ts';
  import Icon from './Icon.svelte';
  /** Üzerinde fare gezen bildirim. Kapanan bildirimden fare “çıktı” haberi gelmez, bu yüzden numarası tutulur. */
  let held = $state<number | null>(null);
  $effect(() => {
    const shown = a.notice;
    if (!shown || held === shown.id) return;
    const timer = setTimeout(() => { if (a.notice === shown) a.notice = null; }, shown.ms ?? (shown.warn ? 9000 : 7000));
    return () => clearTimeout(timer);
  });
  const slide = $derived({ y: 14, duration: prefersReducedMotion.current ? 0 : 170 });
</script>

<div class="toast" role="status" aria-live="polite">
  {#key a.notice?.id}
    {#if a.notice}
      <!-- svelte-ignore a11y_no_static_element_interactions -->
      <div
        class={['notice', { caution: a.notice.warn }]} in:fly={slide} onpointermove={() => (held = a.notice?.id ?? null)} onpointerleave={() => (held = null)}>
        <Icon name={a.notice.warn ? 'bell' : 'check'} />{a.notice.text}
        {#if a.notice.work}<button type="button" onclick={() => a.openWork(a.notice!.work!)}>Günlükte gör</button>{/if}
        {#if a.notice.act}{const act = a.notice.act}<button type="button" onclick={() => { a.notice = null; act.run(); }}>{act.label}</button>{/if}
        {#if a.notice.undo}<button type="button" onclick={() => a.undo()}>Geri al</button>{/if}
        <button type="button" class={['icon', { alone: !a.notice.undo && !a.notice.act }]} aria-label="Bildirimi kapat" onclick={() => (a.notice = null)}>
          <Icon name="x" />
        </button>
      </div>
    {/if}
  {/key}
</div>
