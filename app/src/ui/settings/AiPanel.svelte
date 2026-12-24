<script module lang="ts">
  /** Bağlantı kapalıyken de eskiden kalan tercihlere ve işlem geçmişine bakılır, temizlenir. Oradan dönünce düğmesi hemen yerindedir. */
  let kept = $state(false);
</script>

<script lang="ts">
  import { aiPlace } from '../../core/ai-address.ts';
  import { a, clockOf } from '../lib/app.svelte.ts';
  import { api } from '../lib/bridge.ts';
  import AiForm from './AiForm.svelte';
  import Row from './Row.svelte';

  const s = $derived(a.settings.ai), status = $derived(a.status.ai);
  const connected = $derived(s.on && status.ready);
  $effect(() => {
    if (!connected) void Promise.all([api.aiMemory(), api.aiLog()]).then(([prefs, log]) => (kept = prefs.length + log.rows.length > 0), () => {});
  });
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
    <!-- Bağlanınca neyin açık olduğu ve modeli kendi sayfasında görünür. -->
    <AiForm onconnect={() => (a.aiPage = 'home')}>
      {#if kept}<div class="row"><button type="button" class="link" data-opens="ai" onclick={() => (a.aiPage = 'memory')}>Hafıza ve işlem geçmişi</button></div>{/if}
    </AiForm>
  {/if}
</div>
