<script lang="ts">
  import { untrack } from 'svelte';
  import type { Settings } from '../../core/settings.ts';
  import { a, attempt, clockOf } from '../lib/app.svelte.ts';
  import { api } from '../lib/bridge.ts';
  import Switch from '../parts/Switch.svelte';
  import Row from './Row.svelte';

  const s = $derived(a.settings.ai), status = $derived(a.status.ai);
  let address = $state(untrack(() => a.settings.ai.url));
  let models = $state.raw<string[]>([]);
  let busy = $state(false);
  // Sunucu kapalıysa seçili model yine listede görünür.
  const shown = $derived(models.includes(s.model) ? models : [s.model, ...models]);
  $effect(() => {
    if (untrack(() => a.settings.ai.on)) void api.aiModels().then((all) => (models = all), () => {});
  });

  async function connect(event: SubmitEvent) {
    event.preventDefault();
    busy = true;
    await attempt(async () => { models = await api.connectAi(address); });
    busy = false;
  }
  const set = (patch: Partial<Settings['ai']>) => a.set({ ai: patch });
</script>

{#snippet flag(name: 'status' | 'day' | 'tasks', label: string)}<Switch on={s[name]} {label} onchange={(on) => set({ [name]: on })} />{/snippet}

<div class="panel spaced">
  <div class="pair"><h2>Yapay zekâ</h2><span class="count">Bu bilgisayarda</span></div>
  {#if s.on}
    <div>
      <Row
        title="Model" warn={!!status.problem}
        hint={status.busy ? 'Çalışıyor…' : (status.problem ?? (status.at ? `Son çalışma ${clockOf(status.at)}` : 'Yeni bir şey oldukça çalışır'))}>
        <select class="field" aria-label="Model" value={s.model} onchange={(e) => set({ model: e.currentTarget.value })}>
          {#each shown as m (m)}<option value={m}>{m}</option>{/each}
        </select>
      </Row>
      <Row title="Projede son durum" hint="Not yazmadığında tek cümleyle hatırlatır">{@render flag('status', 'Projede son durum')}</Row>
      <Row title="Günün özeti" hint="Dün neler yaptığını Planım’da gösterir">{@render flag('day', 'Günün özeti')}</Row>
      <Row title="İş öner" hint="Notlarında geçen işleri önerir, eklemek sana kalır">{@render flag('tasks', 'İş öner')}</Row>
      <div class="row foot">
        <button type="button" class="ghost" disabled={status.busy} onclick={() => attempt(() => api.runAi())}>Şimdi çalıştır</button>
        <button type="button" class="ghost" onclick={() => set({ on: false })}>Kapat</button>
      </div>
    </div>
  {:else}
    <form class="fields" onsubmit={connect}>
      <label class="stacked">
        Ollama ya da LM Studio adresi
        <input class="field" bind:value={address} placeholder="http://localhost:11434/v1" autocomplete="off" spellcheck="false" required>
      </label>
      <div class="row"><button class="solid" type="submit" disabled={busy}>{busy ? 'Bağlanıyor…' : 'Bağlan'}</button></div>
      <p class="small muted">Yalnız kayıtlarını okur ve tek cümleyle özetler. İnternete bir şey gitmez.</p>
    </form>
  {/if}
</div>
