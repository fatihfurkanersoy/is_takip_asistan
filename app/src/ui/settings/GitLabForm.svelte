<script lang="ts">
  // GitLab’a bağlanma formu. Ayarlar’da ve ilk kurulumda aynıdır. `renew` ile yalnız anahtar değişir, bağlantı ve proje aynı kalır.
  import { untrack } from 'svelte';
  import { parseAddress } from '../../core/gitlab.ts';
  import { a } from '../lib/app.svelte.ts';
  import { api } from '../lib/bridge.ts';
  import { openLink } from '../lib/menus.ts';
  let { onconnect, renew = false }: { onconnect?: () => void; renew?: boolean } = $props();

  const s = $derived(a.settings.gitlab), status = $derived(a.status.gitlab);
  let address = $state(untrack(() => (a.settings.gitlab.url ? `${a.settings.gitlab.url}/${a.settings.gitlab.project}` : '')));
  let token = $state('');
  let busy = $state(false);
  let trouble = $state('');
  const place = $derived(parseAddress(address));
  const problem = $derived(trouble || (!renew && s.on && status.problem) || '');

  async function connect(event: SubmitEvent) {
    event.preventDefault();
    busy = true;
    trouble = '';
    try {
      await api.connectGitLab(address, token);
      token = '';
      onconnect?.();
    } catch (error) {
      trouble = (error as Error).message;
    }
    busy = false;
  }
</script>

<form class="fields" onsubmit={connect}>
  <ol class="steps">
    {#if !renew}<li>
      <label class="stacked">
        İş listesinin adresi
        <input class="field" bind:value={address} placeholder="https://gitlab.sirket.com/ekip/isler" autocomplete="off" spellcheck="false" required>
      </label>
      <p class={['small', place && !place.project ? 'warn' : 'muted']}>
        {#if place?.project}
          {place.project} projesindeki işlerin okunacak.
        {:else if place}
          Bu adreste proje görünmüyor. İşlerin durduğu projeyi açıp onun adresini yapıştır.
        {:else}
          GitLab’da işlerin durduğu projeyi aç, soldan Issues sayfasına gir ve adres çubuğundakini yapıştır.
        {/if}
      </p>
    </li>{/if}
    <li>
      <div class="stacked">
        {renew ? 'Yeni anahtar oluştur' : 'Erişim anahtarı oluştur'}
        <div class="row">
          <button
            type="button" class="ghost" disabled={!place}
            onclick={() => openLink(`${place!.url}/-/user_settings/personal_access_tokens?name=Asistan&scopes=api`)}>Anahtar sayfasını aç</button>
        </div>
      </div>
      <p class="small muted">Adı ve izni seçili gelir: api, işlerini okur ve tiklediğin çalışmanın süresini yazar. {renew ? '' : 'Süre göndermeyeceksen read_api ve read_user yeter. '}Bitiş tarihini seçip oluştur. Sayfa açılmazsa profil resmin → Edit profile → Access Tokens.</p>
    </li>
    <li>
      <label class="stacked">
        Erişim anahtarı
        <input class="field" type="password" bind:value={token} autocomplete="off" required={renew || !s.url || place?.url !== s.url || !!status.problem}>
      </label>
      <p class="small muted">GitLab anahtarı yalnız bir kez gösterir, kopyalayıp buraya yapıştır. Bu bilgisayarda şifreli durur.</p>
    </li>
  </ol>
  {#if place?.url.startsWith('http:')}<p class="small warn">Bu adres şifresiz, anahtarın ağda açık gider.</p>{/if}
  {#if problem}<p class="small warn" role="alert">{problem}</p>{/if}
  <div class="row"><button class="solid" type="submit" disabled={busy}>{busy ? 'Bağlanıyor…' : problem ? 'Yeniden dene' : renew ? 'Anahtarı güncelle' : 'Bağlan'}</button></div>
</form>
