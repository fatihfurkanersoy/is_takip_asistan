<script lang="ts">
  // S3 etiketlerinden proje ekleme: kaynak → proje adı. İlk kurulumda ve Ayarlar’da aynıdır. Seçilenler tek düğmeyle eklenir.
  import { tick, untrack, type Snippet } from 'svelte';
  import { NAME_MAX } from '../../core/label-projects.ts';
  import { byPos } from '../../core/model.ts';
  import { aiOn } from '../lib/advice.svelte.ts';
  import { a } from '../lib/app.svelte.ts';
  import { labelTable as t } from '../lib/label-table.svelte.ts';
  import Icon from '../parts/Icon.svelte';
  let { onadd, children }: { onadd?: () => void; children?: Snippet } = $props();

  const linked = $derived(a.settings.gitlab.on && a.status.gitlab.ready), projects = $derived(Object.values(a.state.projects).sort(byPos));
  const labels = $derived(t.rows.filter((r) => r.label).length), all = $derived(t.rows.length > 0 && t.rows.every((r) => r.on));
  let form: HTMLFormElement, saving = $state(false);
  $effect(() => {
    void [linked, a.settings.gitlab.project, a.settings.gitlab.url];
    untrack(() => t.open());
  });

  async function add() {
    t.add();
    await tick();
    form.querySelector<HTMLElement>('.labelrow:last-of-type .field')?.focus();
  }
  async function save(event: SubmitEvent) {
    event.preventDefault();
    if (saving || !t.chosen.length) return;
    saving = true;
    if (await t.save()) onadd?.();
    saving = false;
  }
</script>

<form class="spacedform" onsubmit={save} bind:this={form}>
  <p class="small">
    {#if !linked}GitLab bağlı değil, projelerini elle yaz. Bağladıktan sonra etiketlerden de ekleyebilirsin.
    {:else if labels}{a.settings.gitlab.project} projesindeki S3 etiketleri. Adları düzelt, istemediğini çıkar ya da var olan bir projeye bağla. Eklenen projenin GitLab işleri kendiliğinden tanınır.
    {:else if t.reading}Etiketler okunuyor…
    {:else if t.labels && !t.labels.length}{a.settings.gitlab.project} projesinde S3 etiketi yok, projelerini elle yaz.
    {:else if t.labels}Eklenecek yeni S3 etiketi kalmadı.{/if}
  </p>
  {#if labels}
    <div class="row wrap labeltools">
      <button type="button" class="link" onclick={() => { const on = !all; for (const r of t.rows) r.on = on; }}>{all ? 'Seçimi kaldır' : 'Hepsini seç'}</button>
      {#if aiOn()}<button type="button" class="link" disabled={t.asking || !t.rows.some((r) => r.label && !r.own)} onclick={() => t.fill()}><Icon name="spark" />{t.asking ? 'Hazırlanıyor…' : 'AI ile doldur'}</button>{/if}
      <span class="small muted" role="status">{t.said}</span>
    </div>
  {/if}
  {#if t.rows.length}
    <ul class="labelrows" aria-label="Eklenecek projeler">
      {#each t.rows as r (r.key)}
        {const twin = $derived(t.twin(r)), name = $derived(r.label ?? (r.name.trim() || 'Yeni satır'))}
        <li class="labelrow" data-off={!r.on || undefined}>
          <input type="checkbox" checked={r.on} aria-label="Seç, {name}" onchange={(e) => (r.on = e.currentTarget.checked)}>
          <div class="labelfrom">
            {#if r.label}<b class="ell" title={r.label}>{r.label}</b><span class="small">{[r.open === null ? '' : `${r.open} açık iş`, r.kind ? 'iş türü olabilir' : ''].filter(Boolean).join(' · ')}</span>
            {:else}<span class="small">Elle eklendi</span>{/if}
          </div>
          <span class="labelto" aria-hidden="true"><Icon name="right" /></span>
          <div class="labelname">
            {#if r.projectId}<span class="field fixed ell" title={a.project(r.projectId)?.name}>{a.project(r.projectId)?.name ?? r.name}</span>
            {:else}<input class="field" value={r.name} maxlength={NAME_MAX} placeholder="Proje adı" aria-label="Proje adı, {name}" autocomplete="off" oninput={(e) => t.rename(r, e.currentTarget.value)}>{/if}
            {#if twin}<span class="small muted">Bu adda proje var, {r.label ? 'etiket ona bağlanır' : 'ikincisi açılmaz'}.</span>{/if}
          </div>
          {#if projects.length}
            <select class="field" aria-label="Nereye, {name}" value={r.projectId ?? ''} onchange={(e) => t.tie(r, e.currentTarget.value || null)}>
              <option value="">Yeni proje</option>
              {#each projects as p (p.id)}{#if !p.archivedAt || p.id === r.projectId}<option value={p.id}>{p.name}</option>{/if}{/each}
            </select>
          {/if}
          <button type="button" class="icon" aria-label="Çıkar, {name}" title="Listeden çıkar" onclick={() => t.drop(r.key)}><Icon name="x" /></button>
        </li>
      {/each}
    </ul>
  {/if}
  <div class="row wrap labeltools">
    <button type="button" class="link" onclick={add}><Icon name="plus" />Satır ekle</button>
    {#if linked && !t.reading}<button type="button" class="link" onclick={() => t.read()}><Icon name="refresh" />{t.problem && !t.labels ? 'Yeniden dene' : 'Etiketleri yeniden oku'}</button>{/if}
    {#if t.mapped.length}<span class="small muted" title={t.mapped.map((x) => `${x.label} → ${x.project}`).join('\n')}>{t.mapped.length} etiket zaten bir projeye bağlı</span>{/if}
  </div>
  {#if t.problem}<p class="small warn" role="alert">{t.problem}</p>{/if}
  <div class="row wrap setupfoot">
    <button type="submit" class="solid" disabled={saving || !t.chosen.length}>{t.chosen.length ? `${t.chosen.length} satırı ekle` : 'Seçilenleri ekle'}</button>
    {@render children?.()}
  </div>
</form>
