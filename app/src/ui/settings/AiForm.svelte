<script lang="ts">
  // Model sunucusuna bağlanma formu. Ayarlar’da ve ilk kurulumda aynıdır.
  import { untrack, type Snippet } from 'svelte';
  import { aiPlace, aiRoots, isLocalAddress } from '../../core/ai-address.ts';
  import { a } from '../lib/app.svelte.ts';
  import { api } from '../lib/bridge.ts';
  let { onconnect, children }: { onconnect?: () => void; children?: Snippet } = $props();

  const s = $derived(a.settings.ai), status = $derived(a.status.ai);
  let address = $state(untrack(() => a.settings.ai.url));
  let token = $state('');
  let name = $state('');
  /** Sunucu model listesi vermedi, adı kullanıcı yazar. */
  let unlisted = $state(false);
  let busy = $state(false);
  let trouble = $state('');
  const typed = $derived(aiRoots(address)[0]);
  const problem = $derived(trouble || (s.on && status.problem) || '');

  async function connect(event: SubmitEvent) {
    event.preventDefault();
    busy = true;
    trouble = '';
    try {
      const found = await api.connectAi(address, token, unlisted ? name : '');
      unlisted = !found;
      if (found) onconnect?.();
      else trouble = 'Bu sunucuda model listesi bulunamadı. Adres doğruysa modelin adını yaz.';
    } catch (error) {
      trouble = (error as Error).message;
    }
    busy = false;
  }
</script>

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
  {#if problem}<p class="small warn" role="alert">{problem}</p>{/if}
  <div class="row"><button class="solid" type="submit" disabled={busy}>{busy ? 'Bağlanıyor…' : problem ? 'Yeniden dene' : 'Bağlan'}</button></div>
  <p class="small muted">
    {#if typed && aiPlace(typed) === 'Bu bilgisayarda'}
      Ollama ya da LM Studio. Kayıtların bu bilgisayardan çıkmaz.
    {:else}
      Özet ve öneri için işlerin, notların ve yazdığın çalışma yalnız bu sunucuya gönderilir. Sen onaylamadan iş eklemez, bir şey değiştirmez.
    {/if}
  </p>
  {@render children?.()}
</form>
