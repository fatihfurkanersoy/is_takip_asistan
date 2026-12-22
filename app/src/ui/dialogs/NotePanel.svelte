<script lang="ts">
  // Projeye yazılan not. Toplantının notu toplantının kendi panelinde açılır.
  import { onDestroy, onMount, untrack } from 'svelte';
  import { isDay } from '../../core/dates.ts';
  import type { Id } from '../../core/model.ts';
  import { a, colorOf, nameOf } from '../lib/app.svelte.ts';
  import Icon from '../parts/Icon.svelte';
  import NotePad from './NotePad.svelte';
  let { id: opened, projectId }: { id: Id | null; projectId: Id | null } = $props();
  const home = untrack(() => projectId);
  let id = $state(untrack(() => opened));
  const note = $derived(id ? a.state.notes[id] : undefined);
  let title = $state(untrack(() => note?.title ?? '')), day = $state(untrack(() => note?.day ?? a.today));
  let input: HTMLInputElement, pad: NotePad;
  onMount(() => { if (!note) input.focus({ preventScroll: true }); });
  onDestroy(rename);

  /** Ad ve gün, not yazıldıktan sonra da değişir. Not daha yoksa ilk yazıyla birlikte kaydedilir. */
  function rename() {
    const n = a.state.notes[id ?? ''], next = { title: title.trim(), day: isDay(day) ? day : n?.day };
    if (n && (next.title !== n.title || next.day !== n.day)) void a.run({ type: 'note.edit', id: n.id, ...next });
  }
  async function add(text: string) {
    const r = await a.run({ type: 'note.add', projectId: home, day: isDay(day) ? day : a.today, title, text });
    id = r?.created ?? null;
    return r;
  }
  function remove() {
    void pad.remove();
    a.close();
  }
</script>

<div class="panel spaced">
  <div class="pair">
    <div class="row"><h2>Not</h2>{#if home}<span class="row small muted" style:--pc={colorOf(home)}><i class="dot"></i>{nameOf(home)}</span>{/if}</div>
    <div class="row extras">
      {#if note}<button type="button" class="link" onclick={remove}><Icon name="trash" />Sil</button>{/if}
      <button type="button" class="icon" aria-label="Kapat" onclick={() => a.close()}><Icon name="x" /></button>
    </div>
  </div>
  <div class="formrow">
    <label class="wider">Not başlığı<input bind:this={input} bind:value={title} class="field" maxlength="200" placeholder="İsteğe bağlı" autocomplete="off" onchange={rename} onkeydown={(e) => { if (e.key === 'Enter') pad.focus(); }}></label>
    <label>Gün<input bind:value={day} type="date" class="field" onchange={rename}></label>
  </div>
  <NotePad bind:this={pad} {note} label="Not" hint="Konuşulanları, kararları, yapılacakları yaz. Kendiliğinden kaydedilir." {add} />
</div>
