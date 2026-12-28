<script lang="ts">
  // Yeni issue’nun etiketleri nasıl seçilsin? Ürünlerin platformları eski issue’lardan çıkar, kullanıcı düzeltir. Değişiklik hemen kaydolur.
  import { onMount } from 'svelte';
  import { GROUP_NAMES, NOTE_MAX, templateOwner, type PlanPatch } from '../../core/label-plan.ts';
  import { labelName, type Group } from '../../core/match.ts';
  import type { LabelDesk } from '../../core/protocol.ts';
  import { attempt } from '../lib/app.svelte.ts';
  import { api } from '../lib/bridge.ts';
  import Icon from '../parts/Icon.svelte';
  import Row from './Row.svelte';

  let desk = $state.raw<LabelDesk | null>(null), reading = $state(false);
  async function read(again: boolean) {
    reading = true;
    await attempt(async () => { desk = await api.labelDesk(again); });
    reading = false;
  }
  const save = (patch: PlanPatch) => attempt(async () => { desk = await api.keepLabels(patch); });
  onMount(() => void read(false));

  const AUTO = '\n', plan = $derived(desk?.plan);
  const savedTemplates = $derived(Object.entries(plan?.templates ?? {}));
  const platformsOf = (s3: string) => desk?.pairs[s3]?.labels ?? [];
  function add(s3: string, select: HTMLSelectElement) {
    const { value } = select;
    select.value = '';
    if (value) void save({ pairs: { [s3]: [...platformsOf(s3), value] } });
  }
</script>

{#snippet notes(group: Group, hint: string)}
  <ul class="notelist" aria-label="{GROUP_NAMES[group]} açıklamaları">
    {#each desk!.groups[group] as label (label)}
      <li><label><span class="ell" title={label}>{labelName(label)}</span>
        <input class="field" maxlength={NOTE_MAX} autocomplete="off" placeholder={hint} value={plan!.notes[label] ?? ''} onchange={(e) => save({ notes: { [label]: e.currentTarget.value.trim() || null } })}></label></li>
    {/each}
  </ul>
{/snippet}

<p class="small">Yeni issue’da önce ürün, sonra platformu, en son işin türü seçilir. Buradaki düzen eski issue’lardan çıkar, istediğini değiştir. GitLab’da bir şey değişmez.</p>
{#if desk && plan}
  <Row title="Takım etiketi" hint="Her yeni issue’ya eklenir">
    <select class="field" aria-label="Takım etiketi" value={plan.team === undefined ? AUTO : (plan.team ?? '')} onchange={(e) => { const { value } = e.currentTarget; void save(value === AUTO ? { ownTeam: false } : { team: value || null }); }}>
      <option value={AUTO}>Otomatik{desk.team ? `, ${desk.team}` : ''}</option>
      <option value="">Ekleme</option>
      {#each [...new Set([...(plan.team ? [plan.team] : []), ...desk.plain])] as name (name)}<option value={name}>{name}</option>{/each}
    </select>
  </Row>

  <section class="plansection">
    <h2>Ürün → platform <span class="count">S3 → S2</span></h2>
    {#if desk.groups.S3.length}
      <ul class="pairlist" aria-label="Ürünlerin platformları">
        {#each desk.groups.S3 as s3 (s3)}
          {const mine = $derived(platformsOf(s3)), rest = $derived(desk.groups.S2.filter((x) => !mine.includes(x)))}
          <li>
            <b class="ell" title={s3}>{labelName(s3)}</b>
            <div class="platforms">
              {#each mine as s2 (s2)}
                <span class="pill fixed" title={s2}>{labelName(s2)}<button type="button" aria-label="Çıkar, {labelName(s3)}: {labelName(s2)}" onclick={() => save({ pairs: { [s3]: mine.filter((x) => x !== s2) } })}><Icon name="x" /></button></span>
              {/each}
              {#if rest.length}
                <select class="field morepick" aria-label="Platform ekle, {labelName(s3)}" onchange={(e) => add(s3, e.currentTarget)}>
                  <option value="">Ekle</option>
                  {#each rest as s2 (s2)}<option value={s2}>{labelName(s2)}</option>{/each}
                </select>
              {/if}
            </div>
            {#if plan.pairs[s3]}<button type="button" class="link small" aria-label="Eski issue’lara göre, {labelName(s3)}" title="Eski issue’lardan çıkana dön" onclick={() => save({ pairs: { [s3]: null } })}>Sıfırla</button>{/if}
          </li>
        {/each}
      </ul>
    {:else}<p class="small muted">{reading ? 'Etiketler okunuyor…' : 'Projede S3 etiketi bulunamadı.'}</p>{/if}
  </section>

  {#if desk.groups.S1.length}
    <section class="plansection">
      <h2>İşin türü <span class="count">S1</span></h2>
      <p class="small">Hangi işlere konduğunu birkaç sözcükle yaz. Tür buna bakılarak seçilir.</p>
      {@render notes('S1', 'Hangi işler? Virgülle ayır')}
    </section>
  {/if}
  {#if desk.groups.S2.length || desk.groups.S3.length}
    <details class="guide">
      <summary>Ürün ve platformların öbür adları</summary>
      <p class="small">Günlükte başka bir adla yazıyorsan virgülle ayırarak ekle.</p>
      {#each ['S3', 'S2'] as const as g (g)}{#if desk.groups[g].length}<h3>{GROUP_NAMES[g]}</h3>{@render notes(g, 'kısa adı')}{/if}{/each}
    </details>
  {/if}

  <section class="plansection">
    <h2>Şablonlar</h2>
    <p class="small">{desk.templates.length ? `Projede ${desk.templates.length} şablon var. Uygun olanı etiketlere bakılarak seçilir, taslakta elle seçtiğin hatırlanır.` : reading ? 'Şablonlar okunuyor…' : 'Projede şablon bulunamadı.'}</p>
    {#if savedTemplates.length}
      <ul class="pairlist" aria-label="Hatırlanan şablonlar">
        {#each savedTemplates as [key, name] (key)}
          <li><b class="ell">{templateOwner(key)}</b><span class="ell">{name}</span><button type="button" class="icon" aria-label="Unut, {templateOwner(key)}" title="Unut" onclick={() => save({ templates: { [key]: null } })}><Icon name="x" /></button></li>
        {/each}
      </ul>
    {/if}
  </section>
  {#if desk.problem}<p class="small warn" role="alert">{desk.problem}</p>{/if}
{/if}
<div class="row wrap labeltools">
  {#if reading}<span class="small muted" role="status">GitLab’dan okunuyor…</span>
  {:else}<button type="button" class="link" onclick={() => read(true)}><Icon name="refresh" />Yeniden oku</button>{/if}
</div>
