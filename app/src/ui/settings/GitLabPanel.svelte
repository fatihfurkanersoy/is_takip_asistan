<script lang="ts">
  import { parseAddress } from '../../core/gitlab.ts';
  import { untrack } from 'svelte';
  import { a, attempt, clockOf } from '../lib/app.svelte.ts';
  import { api } from '../lib/bridge.ts';
  import { openLink } from '../lib/menus.ts';
  import Row from './Row.svelte';

  const s = $derived(a.settings.gitlab), status = $derived(a.status.gitlab);
  const connected = $derived(s.on && status.ready);
  let address = $state(untrack(() => (a.settings.gitlab.url ? `${a.settings.gitlab.url}/${a.settings.gitlab.project}` : '')));
  let token = $state('');
  let busy = $state(false);
  let trouble = $state('');
  const place = $derived(parseAddress(address));
  const problem = $derived(status.problem ?? status.note);

  async function connect(event: SubmitEvent) {
    event.preventDefault();
    busy = true;
    trouble = '';
    try {
      await api.connectGitLab(address, token);
      token = '';
      a.say('GitLab bağlandı. Sana atanan işler Planım’da öneri olarak çıkar.');
    } catch (error) {
      trouble = (error as Error).message;
    }
    busy = false;
  }
  const leave = () => attempt(async () => {
    await api.leaveGitLab();
    a.say('Bağlantı kesildi, anahtar silindi. Görevlerin duruyor.');
  });
</script>

<div class="panel spaced">
  <div class="pair"><h2>GitLab</h2><span class="count">Yalnız okur</span></div>
  {#if connected}
    <Row
      title={s.project} warn={!!problem}
      hint={status.busy ? 'Okunuyor…' : (problem ?? (status.at ? `Son okuma ${clockOf(status.at)}, 15 dakikada bir yenilenir` : ''))}>
      <div class="row">
        <button type="button" class="ghost" disabled={status.busy} onclick={() => attempt(() => api.readGitLab())}>Şimdi oku</button>
        <button type="button" class="ghost" onclick={leave}>Bağlantıyı kes</button>
      </div>
    </Row>
    <p class="small muted">Aldığın iş burada biter, burada değişir. GitLab’daki hâline dokunulmaz.</p>
  {:else}
    <form class="fields" onsubmit={connect}>
      <label class="stacked">
        İş listesinin adresi
        <input class="field" bind:value={address} placeholder="https://gitlab.sirket.com/ekip/isler" autocomplete="off" spellcheck="false" required>
      </label>
      <label class="stacked">
        Erişim anahtarı
        <input class="field" type="password" bind:value={token} autocomplete="off" required={!s.url || place?.url !== s.url || !!status.problem}>
      </label>
      {#if place?.url.startsWith('http:')}<p class="small warn">Bu adres şifresiz, anahtarın ağda açık gider.</p>{/if}
      {#if trouble || (s.on && status.problem)}<p class="small warn" role="alert">{trouble || status.problem}</p>{/if}
      <div class="row wrap">
        <button class="solid" type="submit" disabled={busy}>{busy ? 'Bağlanıyor…' : 'Bağlan'}</button>
        <button
          type="button" class="link" disabled={!place} title="GitLab’da izinleri seçili gelir: read_api, read_user"
          onclick={() => openLink(`${place!.url}/-/user_settings/personal_access_tokens?name=Asistan&scopes=read_api,read_user`)}>Anahtar oluştur</button>
      </div>
      <p class="small muted">Sana atanan işleri öneri olarak getirir. Burada yaptığın hiçbir şey GitLab’a yazılmaz.</p>
    </form>
  {/if}
</div>
