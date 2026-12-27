<script lang="ts">
  // Takip kullanıcı başlatmadan hiçbir oda okunmaz. Ne okunacağı ve neyin nereye gideceği burada yazar.
  import { targetOf } from '../../core/chat/prefs.ts';
  import { a, attempt } from '../lib/app.svelte.ts';
  import { api } from '../lib/bridge.ts';
  import Icon from '../parts/Icon.svelte';
  import Sure from '../parts/Sure.svelte';
  import Switch from '../parts/Switch.svelte';
  import Row from '../settings/Row.svelte';
  import { desk } from './chat.svelte.ts';
  const phase = $derived(desk.box!.phase), ai = $derived(a.settings.ai.on && a.status.ai.ready), server = $derived(URL.parse(a.settings.ai.url)?.host ?? a.settings.ai.url);
  let dms = $state(true), think = $state(true), thinkDms = $state(true), busy = $state(false);
  const start = (fresh: boolean) => attempt(async () => {
    busy = true;
    try {
      // Ekranda görünmeyen seçenek izin sayılmaz.
      await api.startChat(fresh, { dms, ai: ai && think, aiDms: ai && think && dms && thinkDms, aiFor: ai ? targetOf(a.settings.ai.url) : null });
      await desk.load();
    } finally {
      busy = false;
    }
  });
  function connect() {
    a.go('settings');
    a.light('rocket');
  }
</script>

<div class="ch-start panel spaced">
  <Icon name="chat" />
  {#if phase === 'off'}
    <h2>Rocket.Chat bağlı değil</h2>
    <p>Bağlayınca katıldığın kanallar, gruplar ve özel mesajlar burada konularına göre toplanır. Asistan yalnız okur.</p>
    <div class="row wrap"><button type="button" class="solid" onclick={connect}>Rocket.Chat’i bağla</button><button type="button" class="ghost" onclick={() => attempt(() => api.demo(true))}>Örnek verilerle gez</button></div>
  {:else if phase === 'lost'}
    <h2>Mesaj arşivi açılamıyor</h2>
    <p>{desk.box!.problem} Planım’daki görevlerin, notların ve toplantıların duruyor.</p>
    <p class="small muted">Yeni arşiv başlatırsan eskisi silinir, son 14 gün yeniden okunur.</p>
    <Sure label="Yeni arşiv başlat" question="Açılamayan arşiv silinsin mi?" action="Sil ve başlat" disabled={busy} onsure={() => start(true)} />
  {:else}
    <h2>Chat takibini başlat</h2>
    {#if desk.box!.problem}<p class="warn" role="alert">{desk.box!.problem}</p>{/if}
    <p>Asistan katıldığın kanalların, grupların ve özel mesajların <b>son 14 gününü</b> okur, sonrasını biriktirir. Mesajlar bu bilgisayarda şifreli durur, silinmez. Rocket.Chat’e hiçbir şey yazılmaz, mesajların okunmamış kalır.</p>
    <div class="ch-startset">
      <Row title="Özel mesajlar" hint="Birebir ve grup konuşmaları da okunur" long><Switch on={dms} label="Özel mesajlar" onchange={(on) => (dms = on)} /></Row>
      {#if ai}
        <Row title="Yapay zekâ ile özetle" hint="Konuşma metni {server} sunucusuna gider. Dosyalar ve anahtarlar gitmez." long><Switch on={think} label="Yapay zekâ ile özetle" onchange={(on) => (think = on)} /></Row>
        {#if think && dms}<Row title="Özel mesajları da özetle" hint="Kapalıyken özel mesajlar yalnız kurallarla okunur, {server} sunucusuna gitmez" long><Switch on={thinkDms} label="Özel mesajları da özetle" onchange={(on) => (thinkDms = on)} /></Row>{/if}
      {:else}<p class="small muted">Yapay zekâ bağlı değil. Konular o olmadan da gruplanır. Sonradan bağlarsan konuşma metni gitmeden önce iznin sorulur.</p>{/if}
    </div>
    <div class="row wrap"><button type="button" class="solid" disabled={busy} onclick={() => start(false)}>{busy ? 'Başlatılıyor…' : 'Chat takibini başlat'}</button></div>
  {/if}
</div>
