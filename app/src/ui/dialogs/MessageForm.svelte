<script lang="ts">
  import { onMount } from 'svelte';
  import type { Id } from '../../core/model.ts';
  import { a, nameOf } from '../lib/app.svelte.ts';
  import Icon from '../parts/Icon.svelte';
  let { projectId }: { projectId: Id } = $props();
  let text = $state(''), author = $state(''), day = $state(a.today), ref = $state('');
  let input: HTMLInputElement;
  onMount(() => input.focus({ preventScroll: true }));
  async function save(event: SubmitEvent) {
    event.preventDefault();
    if (await a.run({ type: 'message.add', projectId, text, author, day, ref: ref.trim() || null })) a.close();
  }
</script>

<form class="panel spaced" onsubmit={save}>
  <div class="pair">
    <h2>{nameOf(projectId)} için mesaj sakla</h2>
    <button type="button" class="icon" aria-label="Kapat" onclick={() => a.close()}><Icon name="x" /></button>
  </div>
  <div class="formrow">
    <label class="wider">Mesaj<input bind:this={input} bind:value={text} required maxlength="1000" class="field" placeholder="Rocket.Chat’ten yapıştır" autocomplete="off"></label>
    <label>Gönderen<input bind:value={author} maxlength="60" class="field" autocomplete="off"></label>
    <label>Tarih<input bind:value={day} required type="date" max={a.today} class="field"></label>
    <label>Bağlantı ya da kimlik<input bind:value={ref} maxlength="500" class="field" placeholder="İsteğe bağlı" autocomplete="off"></label>
    <button class="solid" type="submit">Sakla</button>
  </div>
</form>
