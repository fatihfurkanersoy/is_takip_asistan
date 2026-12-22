<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import type { Id } from '../../core/model.ts';
  import { MESSAGE_MAX, messageLink, splitMessage } from '../../core/rocket.ts';
  import { a, nameOf } from '../lib/app.svelte.ts';
  import Icon from '../parts/Icon.svelte';
  let { projectId, link = '' }: { projectId: Id; link?: string } = $props();
  let text = $state(''), author = $state(''), day = $state(a.today), ref = $state(untrack(() => link));
  let input: HTMLInputElement;
  onMount(() => input.focus({ preventScroll: true }));
  async function keep() {
    // Metnin yanında yapıştırılan bağlantı kendi alanına ayrılır. Yalnız bağlantıysa mesajın metni sayılmaz.
    const typed = ref.trim() && !messageLink(text) ? { text, ref: ref.trim() } : splitMessage(text);
    if (await a.run({ type: 'message.add', projectId, author, day, ...typed })) a.close();
  }
  function save(event: SubmitEvent) {
    event.preventDefault();
    void keep();
  }
  /** Yalnız bağlantı yapıştırıldıysa doldurulacak bir şey kalmaz, mesaj hemen saklanır. */
  function paste(event: ClipboardEvent) {
    const typed = event.clipboardData?.getData('text/plain').trim() ?? '';
    if (text.trim() || !messageLink(typed)) return;
    event.preventDefault();
    text = typed;
    void keep();
  }
</script>

<form class="panel spaced" onsubmit={save}>
  <div class="pair">
    <h2>{nameOf(projectId)} için mesaj sakla</h2>
    <button type="button" class="icon" aria-label="Kapat" onclick={() => a.close()}><Icon name="x" /></button>
  </div>
  <div class="formrow">
    <label class="wider">Mesaj ya da bağlantısı<input bind:this={input} bind:value={text} onpaste={paste} maxlength={MESSAGE_MAX} class="field" placeholder="Bağlantıyı yapıştırman yeter" autocomplete="off"></label>
    <label>Gönderen<input bind:value={author} maxlength="60" class="field" autocomplete="off"></label>
    <label>Tarih<input bind:value={day} required type="date" max={a.today} class="field"></label>
    <label>Bağlantı ya da kimlik<input bind:value={ref} maxlength="500" class="field" placeholder="İsteğe bağlı" autocomplete="off"></label>
    <button class="solid" type="submit">Sakla</button>
  </div>
  <p class="small muted">
    {#if a.settings.rocket.on && a.status.rocket.ready}
      Rocket.Chat’te mesajın bağlantısını kopyalayıp buraya yapıştır. Metni, gönderen ve gün kendiliğinden gelir.
    {:else}
      Yalnız bağlantısını yapıştırırsan da saklanır. Metni de kendiliğinden gelsin istersen Ayarlar’dan Rocket.Chat’i bağla.
    {/if}
  </p>
</form>
