<script lang="ts">
  import { untrack } from 'svelte';
  import { knownIssues, unplaced } from '../../core/gitlab.ts';
  import { byPos } from '../../core/model.ts';
  import { aiOn } from '../lib/advice.svelte.ts';
  import { a, attempt, clockOf } from '../lib/app.svelte.ts';
  import { api } from '../lib/bridge.ts';
  import { flash } from '../lib/flash.ts';
  import Switch from '../parts/Switch.svelte';
  import GitLabForm from './GitLabForm.svelte';
  import Row from './Row.svelte';

  const s = $derived(a.settings.gitlab), status = $derived(a.status.gitlab);
  const connected = $derived(s.on && status.ready), send = $derived(a.times.send), hidden = $derived(Object.keys(a.state.hiddenWorks).length);
  const problem = $derived(status.problem ?? status.note);
  const projects = $derived(Object.values(a.state.projects).filter((p) => !p.archivedAt).sort(byPos));
  /** Projesi bulunamayan işler: başlığının önünde tanınmayan bir ad olanlar ve hiç adı olmayanlar. */
  const lost = $derived(unplaced(a.state)), named = $derived(lost.filter((x) => x.name)), nameless = $derived(lost.find((x) => !x.name)?.titles.length ?? 0);
  const linked = $derived([...Object.values(a.state.tasks), ...Object.values(a.state.sections)].some((x) => x.link));
  // Daha hiçbir iş bağlanmadıysa anlatım açık gelir.
  const fresh = untrack(() => !linked);

  const leave = () => attempt(async () => {
    await api.leaveGitLab();
    a.say('Bağlantı kesildi, anahtar silindi. Görevlerin duruyor.');
  });
  function belong(label: string, event: Event) {
    const select = event.currentTarget as HTMLSelectElement, id = select.value;
    select.value = '';
    if (id === 'new') a.show({ type: 'project', id: null, name: label });
    else if (id) void a.run({ type: 'project.label', id, label });
  }
</script>

<div class="panel spaced" data-flash={a.flash === 'gitlab' || undefined} {@attach flash('gitlab')}>
  <div class="pair"><h2>GitLab</h2><span class="count">{s.send ? 'Okur, süre yazar' : 'Yalnız okur'}</span></div>
  {#if connected}
    <div>
      <Row
        title={s.project} warn={!!problem}
        hint={status.busy ? 'Okunuyor…' : (problem ?? (status.at ? `Son okuma ${clockOf(status.at)}, 15 dakikada bir yenilenir` : ''))}>
        <div class="row">
          <button type="button" class="ghost" disabled={status.busy} onclick={() => attempt(() => api.readGitLab())}>Şimdi oku</button>
          <button type="button" class="ghost" onclick={leave}>Bağlantıyı kes</button>
        </div>
      </Row>
      {#each named.slice(0, 6) as g (g.name)}
        <Row title="“{g.name}” hangi proje?" hint="{g.titles.length} iş: {g.titles.join(', ')}">
          <select class="field" aria-label="“{g.name}” hangi proje?" onchange={(e) => belong(g.name!, e)}>
            <option value="">Proje seç</option>
            {#each projects as p (p.id)}<option value={p.id}>{p.name}</option>{/each}
            <option value="new">Yeni proje…</option>
          </select>
        </Row>
      {/each}
      {#if nameless}<Row title="Önünde ad olmayan {nameless} iş" hint="Projesini önerinin yanındaki “Proje seç” ile ver" />{/if}
      <Row title="Etiketlerden proje ekle" hint="S3 etiketlerindeki adlarla, hepsi birden">
        <button type="button" class="ghost" data-opens="projects" onclick={() => (a.gitlabPage = 'projects')}>Aç</button>
      </Row>
      <Row title="Etiket düzeni" hint="Yeni issue’ya konacak ürün, platform, iş türü ve şablon">
        <button type="button" class="ghost" data-opens="labels" aria-label="Aç, Etiket düzeni" onclick={() => (a.gitlabPage = 'labels')}>Aç</button>
      </Row>
      <Row
        title="Tikle süre gönder" warn={s.send && send !== 'on'} long={s.send && send !== 'on'}
        hint={s.send && send === 'scope' ? 'Anahtarın süre yazma izni yok, api izinli bir anahtar gerekiyor' : s.send && send === 'old' ? 'GitLab 15.3 gerekiyor, tik şimdilik yalnız işarettir' : 'Günlükte işaretlediğin çalışmanın süresi GitLab’a yazılır'}>
        <div class="row">
          {#if s.send && send === 'scope'}<button type="button" class="ghost" data-opens="key" onclick={() => (a.gitlabPage = 'key')}>Anahtarı güncelle</button>{/if}
          <Switch on={s.send} label="Tikle süre gönder" onchange={(on) => a.set({ gitlab: { send: on } })} />
        </div>
      </Row>
      <!-- Yapay zekâ bağlıysa bu iki ayar onun sayfasındadır. -->
      {#if !aiOn()}
        <Row title="Günlükte yazarken iş öner" hint="Okunmuş işlerden bulur, bağlamak sana kalır">
          <Switch on={a.settings.ai.typing} label="Günlükte yazarken iş öner" onchange={(on) => a.set({ ai: { typing: on } })} />
        </Row>
        <Row title="Hızlı eklerken otomatik doldur" hint="Okunmuş işlerden açıkça uyanı ve projesini seçer">
          <Switch on={a.settings.ai.fill} label="Hızlı eklerken otomatik doldur" onchange={(on) => a.set({ ai: { fill: on } })} />
        </Row>
      {/if}
    </div>
    {#if status.at && !status.busy && !problem && !linked && !knownIssues(a.state).length}
      <p class="small muted">Bu projede sana atanmış açık iş yok. İşlerin başka bir GitLab projesinde duruyorsa bağlantıyı kesip onun adresiyle bağlan.</p>
    {/if}
  {:else}
    <GitLabForm onconnect={() => a.say('GitLab bağlandı. Sana atanan işler Planım’da öneri olarak çıkar.')} />
  {/if}
  {#if hidden}
    <div>
      <Row title="Gizlenen çalışmalar" hint="{hidden} kayıt, GitLab’da duruyor ama günlükte görünmüyor">
        <button type="button" class="ghost" data-opens="hidden" aria-label="Aç, Gizlenen çalışmalar" onclick={() => (a.gitlabPage = 'hidden')}>Göster</button>
      </Row>
    </div>
  {/if}
  <details class="guide" open={fresh}>
    <summary>İşlerimi nasıl bağlarım?</summary>
    <dl class="small">
      <dt>Projesine</dt>
      <dd>Başlığın önündeki ad projeyi söyler: “Motor ECU — Termokapül okuma”, “Motor ECU: okuma” ya da “[Motor ECU] okuma”. Tanınmayan ad burada bir kez sorulur. Etiket ya da depo adı da projenin Düzenle ekranına yazılabilir.</dd>
      <dt>Yeni göreve</dt>
      <dd>Sana atanan iş Planım’da ve projesinin sayfasında öneri olur. Ekleyince görevin olur: açıklamasındaki maddeler adım, teslim tarihi son gün olarak gelir. İstediğin başlığın altına sürükleyebilirsin.</dd>
      <dt>Var olan göreve</dt>
      <dd>Göreve sağ tıkla, “GitLab işi bağla” de. İşi listeden seç ya da numarasını yaz: #31. Görevi eklerken de aynı alan var.</dd>
      <dt>Başlığa</dt>
      <dd>Projenin sayfasında başlığa sağ tıkla, “GitLab işi bağla” de. Altındaki görevler o işin parçası sayılır.</dd>
      <dt>Ekibin işleri</dt>
      <dd>GitLab sekmesinde görünür. Orada bir işe bakmak onu Planım’a getirmez, yalnız sana atananlar önerilir.</dd>
      <dt>Bitince</dt>
      <dd>İş GitLab’da kapanınca görevin yanında “bitti mi?” diye sorulur. </dd>
      <dt>Süreler</dt>
      <dd>GitLab’a yazdığın süreler kendiliğinden Çalışma Günlüğü’ne gelir. Günlükte tiklediğin çalışmanın süresi de oraya yazılır. Bundan başka hiçbir şey GitLab’da değişmez.</dd>
    </dl>
  </details>
</div>
