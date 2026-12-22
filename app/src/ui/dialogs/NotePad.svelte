<script lang="ts">
  // Not alanı: yazdıkça kendiliğinden kaydedilir, içindeki işler buradan seçilip göreve dönüşür.
  import { onDestroy, onMount, untrack } from 'svelte';
  import type { Id, NotePage } from '../../core/model.ts';
  import type { RunResult } from '../../core/protocol.ts';
  import { cleanLines } from '../../core/text.ts';
  import { a } from '../lib/app.svelte.ts';
  import { picks } from '../lib/picks.svelte.ts';
  import Icon from '../parts/Icon.svelte';
  import NotePicks from './NotePicks.svelte';
  let { note, label, hint, start = false, add }: {
    note: NotePage | undefined; label: string; hint: string;
    /** Açılır açılmaz yazmaya hazır. */
    start?: boolean;
    /** Not daha yoksa ilk yazılanla açar. */
    add: (text: string) => Promise<RunResult | null>;
  } = $props();

  /** Yazmaya bu kadar ara verilince kaydedilir. */
  const PAUSE = 700;
  let text = $state(untrack(() => note?.text ?? ''));
  let saved = $state(false);
  let field: HTMLTextAreaElement;
  let id: Id | null = untrack(() => note?.id ?? null), timer = 0, queue: Promise<unknown> = Promise.resolve();

  // Not başka yerden değişirse, örneğin geri alınırsa alan ona uyar. Yazarken dokunulmaz.
  $effect(() => {
    const stored = note?.text ?? '';
    picks.shown = id = note?.id ?? null;
    untrack(() => { if (document.activeElement !== field && stored !== cleanLines(text)) text = stored; });
  });
  onMount(() => { if (start) field.focus({ preventScroll: true }); });
  onDestroy(() => {
    picks.shown = null;
    void save(true);
  });

  /** Kayıtlar sırayla yazılır, ilki sürerken yazılanlar ikinci bir not açmaz. */
  function save(leaving = false) {
    clearTimeout(timer);
    return (queue = queue.then(() => write(leaving)));
  }
  async function write(leaving: boolean) {
    const next = cleanLines(text), stored = a.state.notes[id ?? '']?.text ?? '';
    if (next === stored) return;
    if (next) {
      const r = id ? await a.run({ type: 'note.edit', id, text: next }) : await add(next);
      id ??= r?.created ?? null;
      saved = !!r;
    } else if (leaving && id) {
      // Boşalan alan ancak çıkılınca notu siler, o arada yeniden yazılabilir.
      await a.run({ type: 'note.remove', id });
      id = null;
    }
  }
  function typed() {
    saved = false;
    clearTimeout(timer);
    timer = window.setTimeout(save, PAUSE);
  }
  export const focus = () => field.focus();
  export function remove() {
    text = '';
    return save(true);
  }
  async function pick(how: 'lines' | 'ask') {
    await save();
    if (id) void picks[how](id);
    else field.focus();
  }
  const current = $derived(picks.of(note?.id)), ready = $derived(a.status.ai.ready && !a.demo);
</script>

<div class="notepad">
  <textarea
    bind:this={field} bind:value={text} class="field" aria-label={label} placeholder={hint} maxlength="20000" spellcheck="false" oninput={typed}
    onblur={() => save(true)}></textarea>
  {#if current && !current.busy}
    <NotePicks id={note!.id} picks={current} />
  {:else}
    <div class="pair wrap">
      <span class="small muted" role="status">{current?.busy ? 'Model notu okuyor. Paneli kapatabilirsin, bitince haber verir.' : saved ? 'Kaydedildi' : ''}</span>
      <span class="row extras">
        <button type="button" class="link" onclick={() => pick('lines')}><Icon name="list" />Satırlardan görev seç</button>
        {#if ready}
          <button type="button" class="ghost" disabled={current?.busy} onclick={() => pick('ask')}><Icon name="spark" />{current?.busy ? 'Çıkarılıyor…' : 'AI ile görev çıkar'}</button>
        {:else if !a.demo}
          <button type="button" class="link quietlink" title="AI ile görev çıkarmak için" onclick={() => a.go('settings')}><Icon name="spark" />Yapay zekâyı bağla</button>
        {/if}
      </span>
    </div>
  {/if}
</div>
