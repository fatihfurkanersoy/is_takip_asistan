<script lang="ts">
  // Her yerden açılan küçük ekleme penceresi: tepsi menüsü ya da klavye kısayolu.
  import { untrack } from 'svelte';
  import RecordForm from '../dialogs/RecordForm.svelte';
  import { a, type Dialog } from '../lib/app.svelte.ts';
  import { wear } from '../lib/look.svelte.ts';
  import Icon from '../parts/Icon.svelte';
  import { fit } from './fit.ts';

  const dialog: Extract<Dialog, { type: 'add' }> = { type: 'add', kind: 'task', preset: {} };
  let form = $state<ReturnType<typeof RecordForm>>();
  let saved = $state<string | null>(null);
  const close = () => window.close();
  $effect(() => { const { settings } = a; if (a.ready) untrack(() => wear(settings)); });
  function added(_: unknown, r: { notice: string | null }) {
    saved = r.notice ?? 'Eklendi';
    setTimeout(close, 1100);
  }
</script>

<!-- Başka pencereye geçilince boş form kapanır, yazılmış olan kalır. -->
<svelte:window onblur={() => { if (!form || form.isBlank()) close(); }} onkeydown={(e) => e.key === 'Escape' && close()} />

<div class="iz small-window" style:--steel={a.settings.accent}>
  {#if a.ready}
    <div {@attach fit}>
      {#if saved}
        <div class="notice"><Icon name="check" />{saved}</div>
      {:else}
        <RecordForm bind:this={form} {dialog} onclose={close} onadded={added} />
        {#if a.notice}<div class={['notice', { caution: a.notice.warn }]} role="status"><Icon name={a.notice.warn ? 'bell' : 'check'} />{a.notice.text}</div>{/if}
      {/if}
    </div>
  {/if}
</div>
