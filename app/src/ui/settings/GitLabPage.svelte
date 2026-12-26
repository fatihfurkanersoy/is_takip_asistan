<script lang="ts">
  // Ayarlar → GitLab’ın içindeki sayfalar: etiketlerden proje ekleme (kurulumdaki adımın aynısı), etiket düzeni, gizlenen çalışmalar ve anahtarı yenileme.
  import { onMount } from 'svelte';
  import { a, type GitLabPage } from '../lib/app.svelte.ts';
  import Icon from '../parts/Icon.svelte';
  import LabelProjects from '../setup/LabelProjects.svelte';
  import GitLabForm from './GitLabForm.svelte';
  import HiddenWorks from './HiddenWorks.svelte';
  import LabelPlan from './LabelPlan.svelte';
  let { page }: { page: GitLabPage } = $props();
  const NAMES: Record<GitLabPage, string> = { projects: 'Etiketlerden proje ekle', labels: 'Etiket düzeni', hidden: 'Gizlenen çalışmalar', key: 'Anahtarı güncelle' };
  let back: HTMLElement;
  onMount(() => back.focus({ preventScroll: true }));
</script>

<div class="pair wrap aihead">
  <div class="row">
    <button type="button" class="ghost goback" aria-label="Ayarlara dön" title="Geri" bind:this={back} onclick={() => (a.gitlabPage = null)}><Icon name="left" /></button>
    <h1>{NAMES[page]}</h1>
  </div>
</div>
<div class="panel spaced setupbody">{#if page === 'projects'}<LabelProjects />{:else if page === 'labels'}<LabelPlan />{:else if page === 'hidden'}<HiddenWorks />{:else}<GitLabForm renew onconnect={() => { a.gitlabPage = null; a.say('Anahtar güncellendi.'); }} />{/if}</div>
