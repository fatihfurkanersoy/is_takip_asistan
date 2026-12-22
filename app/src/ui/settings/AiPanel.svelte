<script lang="ts">
  import { untrack } from 'svelte';
  import { aiPlace, aiRoots, isLocalAddress } from '../../core/ai-address.ts';
  import type { Settings } from '../../core/settings.ts';
  import { a, attempt, clockOf } from '../lib/app.svelte.ts';
  import { api } from '../lib/bridge.ts';
  import Switch from '../parts/Switch.svelte';
  import Row from './Row.svelte';

  const s = $derived(a.settings.ai), status = $derived(a.status.ai);
  const connected = $derived(s.on && status.ready);
  let address = $state(untrack(() => a.settings.ai.url));
  let token = $state('');
  let name = $state('');
  /** Sunucu model listesi vermedi, adı kullanıcı yazar. */
  let unlisted = $state(false);
  let models = $state.raw<string[]>([]);
  let busy = $state(false);
  let trouble = $state('');
  const typed = $derived(aiRoots(address)[0]);
  // Sunucu kapalıysa seçili model yine listede görünür.
  const shown = $derived(models.includes(s.model) ? models : [s.model, ...models]);
  $effect(() => {
    if (untrack(() => a.settings.ai.on)) void api.aiModels().then((all) => (models = all), () => {});
  });

  async function connect(event: SubmitEvent) {
    event.preventDefault();
    busy = true;
    trouble = '';
    try {
      const found = await api.connectAi(address, token, unlisted ? name : '');
      unlisted = !found;
      if (found) {
        models = found;
        token = name = '';
      } else trouble = 'Bu sunucuda model listesi bulunamadı. Adres doğruysa modelin adını yaz.';
    } catch (error) {
      trouble = (error as Error).message;
    }
    busy = false;
  }
  const leave = () => attempt(async () => {
    await api.leaveAi();
    a.say('Yapay zekâ kapatıldı, yazdığı özetler silindi.');
  });
  const set = (patch: Partial<Settings['ai']>) => a.set({ ai: patch });
</script>

{#snippet flag(name: 'status' | 'day' | 'tasks', label: string)}<Switch on={s[name]} {label} onchange={(on) => set({ [name]: on })} />{/snippet}

<div class="panel spaced">
  <div class="pair"><h2>Yapay zekâ</h2>{#if connected}<span class="count ell" title={s.url}>{aiPlace(s.url)}</span>{/if}</div>
  {#if connected}
    <div>
      <Row
        title="Model" warn={!!status.problem}
        hint={status.busy ? 'Çalışıyor…' : (status.problem ?? status.note ?? (status.at ? `Son çalışma ${clockOf(status.at)}` : 'Yeni bir şey oldukça çalışır'))}>
        <select class="field" aria-label="Model" value={s.model} onchange={(e) => set({ model: e.currentTarget.value })}>
          {#each shown as m (m)}<option value={m}>{m}</option>{/each}
        </select>
      </Row>
      <Row title="Projede son durum" hint="Not yazmadığında tek cümleyle hatırlatır">{@render flag('status', 'Projede son durum')}</Row>
      <Row title="Günün özeti" hint="Dün neler yaptığını Planım’da gösterir">{@render flag('day', 'Günün özeti')}</Row>
      <Row title="İş öner" hint="Notlarında geçen işleri önerir, eklemek sana kalır">{@render flag('tasks', 'İş öner')}</Row>
      <div class="row foot">
        <button type="button" class="ghost" disabled={status.busy} onclick={() => attempt(() => api.runAi())}>Şimdi çalıştır</button>
        <button type="button" class="ghost" onclick={leave}>Bağlantıyı kes</button>
      </div>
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
          Özet için işlerin ve notların yalnız bu sunucuya gönderilir. İş eklemez, bir şey değiştirmez.
        {/if}
      </p>
    </form>
  {/if}
</div>
