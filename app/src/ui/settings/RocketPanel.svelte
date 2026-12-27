<script lang="ts">
  import { untrack } from 'svelte';
  import { knownServer, serverUrl } from '../../core/rocket.ts';
  import { a, attempt } from '../lib/app.svelte.ts';
  import { api } from '../lib/bridge.ts';
  import { flash } from '../lib/flash.ts';
  import { openLink } from '../lib/menus.ts';
  import Row from './Row.svelte';

  const s = $derived(a.settings.rocket), status = $derived(a.status.rocket);
  const connected = $derived(s.on && status.ready);
  let address = $state(untrack(() => a.settings.rocket.url || knownServer(a.state)));
  let user = $state(''), token = $state('');
  let busy = $state(false);
  let trouble = $state('');
  /** Chat takibi başlatılmış mı? Başlamadan yalnız saklanan mesajlar okunur. */
  let following = $state(false);
  $effect(() => {
    if (connected) api.chatBox().then((box) => (following = box.phase === 'on'), () => {});
    else following = false;
  });
  const url = $derived(serverUrl(address)), problem = $derived(status.problem ?? status.note);

  async function connect(event: SubmitEvent) {
    event.preventDefault();
    busy = true;
    trouble = '';
    try {
      await api.connectRocket(address, user, token);
      user = token = '';
      a.say('Rocket.Chat bağlandı. Bağlantısını yapıştırdığın mesajın metni kendiliğinden gelir.', { act: { label: 'Chat’i aç', run: () => a.go('chat') } });
    } catch (error) {
      trouble = (error as Error).message;
    }
    busy = false;
  }
  const leave = () => attempt(async () => {
    await api.leaveRocket();
    a.say('Bağlantı kesildi, anahtar silindi. Sakladığın mesajlar ve Chat arşivin duruyor.');
  });
</script>

<div class="panel spaced" data-flash={a.flash === 'rocket' || undefined} {@attach flash('rocket')}>
  <div class="pair"><h2>Rocket.Chat</h2><span class="count">Yalnız okur</span></div>
  {#if connected}
    <Row title={URL.parse(s.url)?.host ?? s.url} warn={!!problem} hint={status.busy ? 'Okunuyor…' : (problem ?? `${s.name} hesabıyla bağlı`)}>
      <div class="row">
        {#if problem}<button type="button" class="ghost" disabled={status.busy} onclick={() => attempt(() => api.readRocket())}>Yeniden dene</button>{/if}
        <button type="button" class="ghost" onclick={leave}>Bağlantıyı kes</button>
      </div>
    </Row>
    {#if following}<p class="small muted">Chat takibi açık: katıldığın konuşmalar okunur. Sıklığı ve özel mesajları Chat’teki Özelleştir’den değiştirirsin.</p>
    {:else}<p class="small muted">Yalnız sakladığın mesajlar okunur. Projenin sayfasındayken mesajın bağlantısını Ctrl+V ile yapıştırman yeter. Bütün yazışmaların özeti için Chat’te takibi başlatabilirsin.</p>{/if}
    <div class="row"><button type="button" class="ghost" onclick={() => a.go('chat')}>Chat’i aç</button></div>
  {:else}
    <form class="fields" onsubmit={connect}>
      <p class="small muted">Mesajın yalnız bağlantısını yapıştırırsın; metnini, göndereni ve gününü Asistan getirir. Chat sekmesi de bu bağlantıyı kullanır.</p>
      <ol class="steps">
        <li>
          <label class="stacked">
            Rocket.Chat adresi
            <input class="field" bind:value={address} placeholder="https://sohbet.sirket.com" autocomplete="off" spellcheck="false" required>
          </label>
          <p class="small muted">Tarayıcıdaki adresi ya da herhangi bir mesajın bağlantısını yapıştırabilirsin.</p>
        </li>
        <li>
          <div class="stacked">
            Kişisel erişim anahtarı oluştur
            <div class="row"><button type="button" class="ghost" disabled={!url} onclick={() => openLink(`${url}/account/tokens`)}>Anahtar sayfasını aç</button></div>
          </div>
          <p class="small muted">Ada “Asistan” yazıp ekle. Kimliğin ve anahtarın yalnız o anda, birlikte gösterilir. Sayfa açılmıyorsa Rocket.Chat yöneticinden bu izni iste.</p>
        </li>
        <li>
          <div class="formrow">
            <label>Kullanıcı kimliği (user ID)<input class="field" bind:value={user} autocomplete="off" spellcheck="false"></label>
            <label>Anahtar (token)<input class="field" type="password" bind:value={token} autocomplete="off"></label>
          </div>
        </li>
      </ol>
      {#if url?.startsWith('http:')}<p class="small warn">Bu adres şifresiz, anahtarın ağda açık gider.</p>{/if}
      {#if trouble || (s.on && status.problem)}<p class="small warn" role="alert">{trouble || status.problem}</p>{/if}
      <div class="row"><button class="solid" type="submit" disabled={busy}>{busy ? 'Bağlanıyor…' : 'Bağlan'}</button></div>
    </form>
  {/if}
</div>
