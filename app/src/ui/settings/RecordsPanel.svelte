<script lang="ts">
  import type { BackupInfo } from '../../core/protocol.ts';
  import { a, attempt } from '../lib/app.svelte.ts';
  import { api } from '../lib/bridge.ts';
  import Icon from '../parts/Icon.svelte';
  import Row from './Row.svelte';

  let picked = $state.raw<BackupInfo | null>(null);
  const save = () => attempt(async () => {
    const name = await api.backup();
    if (name) a.say(`Yedek kaydedildi: ${name}`);
  });
  const pick = () => attempt(async () => { picked = await api.pickBackup(); });
  const restore = () => attempt(async () => {
    await api.restore();
    picked = null;
    a.say('Yedekteki kayıtlara dönüldü. Önceki hâlin de yedeklendi.');
  });
  const { last, failed } = $derived(a.status.backup);
  const mirror = $derived(a.settings.mirror), copy = $derived(a.status.mirror);
</script>

<div class="panel spaced">
  <h2>Kayıtlar</h2>
  <div>
    <Row title="Geçmiş" hint="Son bir yılda yaptığın her değişiklik">
      <button type="button" class="ghost" onclick={() => a.go('history')}><Icon name="history" />Geçmişi aç</button>
    </Row>
    {#if !a.demo}<Row
      title="Yedek" warn={failed}
      hint={failed ? 'Bugünkü yedek alınamadı, diskte yer kalmamış olabilir' : last ? `Son yedek ${last}, her gün kendiliğinden alınır` : 'Her gün kendiliğinden alınır'}>
      <div class="row">
        <button type="button" class="ghost" onclick={save}>Yedek al</button>
        <button type="button" class="ghost" onclick={pick}>Yedekten dön</button>
      </div>
    </Row>{/if}
    {#if picked && !a.demo}
      <div class="notice wrap">
        <span class="flex ell">{picked.name}: {picked.projects} proje, {picked.tasks} görev, {picked.meetings} toplantı</span>
        <button type="button" onclick={restore}>Bu yedeğe dön</button>
        <button type="button" onclick={() => (picked = null)}>Vazgeç</button>
        <p class="small muted whole">Kayıtların ve ayarların yedekteki hâline döner. GitLab’daki süreler ve Chat arşivi değişmez. Markdown kopyası açıksa yeniden yazılır.</p>
      </div>
    {/if}
    <Row title="Veri klasörü" hint={a.info.folder}><button type="button" class="ghost" onclick={() => attempt(() => api.openFolder())}>Aç</button></Row>
    {#if !a.demo}
      <Row title="Markdown kopyası" warn={!!copy.problem} hint={mirror.on ? (copy.problem ?? mirror.folder) : 'Haftan ve projelerin Obsidian’da da okunur'}>
        <div class="row">
          {#if mirror.on}<button type="button" class="ghost" onclick={() => a.set({ mirror: { on: false } })}>Kapat</button>{/if}
          <button type="button" class="ghost" onclick={() => attempt(() => api.pickMirror())}>{mirror.on ? 'Değiştir' : 'Klasör seç'}</button>
        </div>
      </Row>
      <Row title="Örnek veriler" hint="Kendi kayıtlarına dokunmadan gez"><button type="button" class="ghost" onclick={() => api.demo(true)}>Örneği aç</button></Row>
    {/if}
  </div>
</div>
