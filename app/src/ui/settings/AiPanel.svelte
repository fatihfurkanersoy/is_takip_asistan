<script module lang="ts">
  /** Bağlantı kapalıyken de eskiden kalan tercihlere ve işlem geçmişine bakılır, temizlenir. Oradan dönünce düğmesi hemen yerindedir. */
  let kept = $state(false);
</script>

<script lang="ts">
  import { untrack } from 'svelte';
  import { aiPlace, aiRoots, isLocalAddress } from '../../core/ai-address.ts';
  import { a, clockOf } from '../lib/app.svelte.ts';
  import { api } from '../lib/bridge.ts';
  import Row from './Row.svelte';

  const s = $derived(a.settings.ai), status = $derived(a.status.ai);
  const connected = $derived(s.on && status.ready);
  let address = $state(untrack(() => a.settings.ai.url));
  let token = $state('');
  let name = $state('');
  /** Sunucu model listesi vermedi, adı kullanıcı yazar. */
  let unlisted = $state(false);
  let busy = $state(false);
  let trouble = $state('');
  $effect(() => {
    if (!connected) void Promise.all([api.aiMemory(), api.aiLog()]).then(([prefs, log]) => (kept = prefs.length + log.rows.length > 0), () => {});
  });
  const typed = $derived(aiRoots(address)[0]);

  async function connect(event: SubmitEvent) {
    event.preventDefault();
    busy = true;
    trouble = '';
    try {
      const found = await api.connectAi(address, token, unlisted ? name : '');
      unlisted = !found;
      // Bağlanınca neyin açık olduğu ve modeli kendi sayfasında görünür.
      if (found) a.aiPage = 'home';
      else trouble = 'Bu sunucuda model listesi bulunamadı. Adres doğruysa modelin adını yaz.';
    } catch (error) {
      trouble = (error as Error).message;
    }
    busy = false;
  }
</script>

<div class="panel spaced">
  <div class="pair"><h2>Yapay zekâ</h2>{#if connected}<span class="count ell" title={s.url}>{aiPlace(s.url)}</span>{/if}</div>
  {#if connected}
    <div>
      <Row
        title={s.model} warn={!!status.problem}
        hint={status.busy ? 'Çalışıyor…' : (status.problem ?? (status.at ? `Son çalışma ${clockOf(status.at)}` : 'Öneriler, özetler ve gelişmiş ayarlar'))}>
        <button type="button" class="ghost" data-opens="ai" onclick={() => (a.aiPage = 'home')}>Ayarları aç</button>
      </Row>
    </div>
  {:else}
    <form class="fields" onsubmit={connect}>
      <label class="stacked">
        Sunucu adresi
        <input class="field" bind:value={address} placeholder="https://yz.sirket.com/v1" autocomplete="off" spellcheck="false" required>
      </label>
      <label class="stacked">
        Erişim anahtarı (varsa)
        <input class="field" type="password" bind:value={token} autocomplete="off">
      </label>
      {#if unlisted}
        <label class="stacked">Model adı<input class="field" bind:value={name} autocomplete="off" spellcheck="false" required></label>
      {/if}
      {#if typed?.startsWith('http:') && !isLocalAddress(typed)}<p class="small warn">Bu adres şifresiz, yazdıkların ağda açık gider.</p>{/if}
      {#if trouble || (s.on && status.problem)}<p class="small warn" role="alert">{trouble || status.problem}</p>{/if}
      <div class="row"><button class="solid" type="submit" disabled={busy}>{busy ? 'Bağlanıyor…' : 'Bağlan'}</button></div>
      <p class="small muted">
        {#if typed && aiPlace(typed) === 'Bu bilgisayarda'}
          Ollama ya da LM Studio. Kayıtların bu bilgisayardan çıkmaz.
        {:else}
          Özet ve öneri için işlerin, notların ve yazdığın çalışma yalnız bu sunucuya gönderilir. Sen onaylamadan iş eklemez, bir şey değiştirmez.
        {/if}
      </p>
      {#if kept}<div class="row"><button type="button" class="link" data-opens="ai" onclick={() => (a.aiPage = 'memory')}>Hafıza ve işlem geçmişi</button></div>{/if}
    </form>
  {/if}
</div>
