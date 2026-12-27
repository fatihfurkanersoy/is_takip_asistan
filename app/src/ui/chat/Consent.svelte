<script lang="ts">
  // Yapay zekâ izni. Bu sunucuya daha izin verilmediyse konuşma metni gitmez, konular kurallarla gruplanır.
  import { targetOf } from '../../core/chat/prefs.ts';
  import { a, attempt } from '../lib/app.svelte.ts';
  import { api } from '../lib/bridge.ts';
  import Icon from '../parts/Icon.svelte';
  import Switch from '../parts/Switch.svelte';
  import Row from '../settings/Row.svelte';
  import { desk } from './chat.svelte.ts';
  const { url } = $derived(a.settings.ai), server = $derived(URL.parse(url)?.host ?? url), prefs = $derived(desk.prefs!);
  let think = $state(true), thinkDms = $state(true), busy = $state(false);
  const answer = (on: boolean) => attempt(async () => {
    busy = true;
    try {
      await api.keepChatPrefs({ ...prefs, ai: on, aiDms: on && prefs.dms && thinkDms, aiFor: targetOf(url) });
      await desk.load();
    } finally {
      busy = false;
    }
  });
</script>

<section class="ch-consent" aria-label="Yapay zekâ izni">
  <h4><Icon name="spark" />{prefs.aiFor ? 'Yapay zekâ sunucun değişti' : 'Konuşmaları yapay zekâ özetlesin mi?'}</h4>
  <p class="ch-hint">İzin verirsen konuşma metni <b>{server}</b> sunucusuna gider. Dosyalar ve anahtarlar gitmez. İzin verene kadar konular bu bilgisayarda, kurallarla gruplanır.</p>
  <div>
    <Row title="Chat özeti" hint="Kanallar ve gruplar" long><Switch on={think} label="Chat özeti" onchange={(on) => (think = on)} /></Row>
    {#if think && prefs.dms}<Row title="Özel mesajları da incele" hint="Kapalıyken özel mesajlar {server} sunucusuna gitmez" long><Switch on={thinkDms} label="Özel mesajları da incele" onchange={(on) => (thinkDms = on)} /></Row>{/if}
  </div>
  <div class="ch-tools"><button type="button" class="ch-act" disabled={busy || !think} onclick={() => answer(true)}>İzin ver</button><button type="button" class="ch-ghost" disabled={busy} onclick={() => answer(false)}>Kurallarla devam et</button></div>
</section>
