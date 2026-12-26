<script lang="ts">
  // Ayarlar → GitLab’ın içindeki sayfalar: etiketlerden proje ekleme, geçmiş süreler ve etiket düzeni. İlk ikisi kurulumdaki adımların aynısıdır.
  import { onMount } from 'svelte';
  import { a, type GitLabPage } from '../lib/app.svelte.ts';
  import Icon from '../parts/Icon.svelte';
  import LabelProjects from '../setup/LabelProjects.svelte';
  import PastTimes from '../setup/PastTimes.svelte';
  import LabelPlan from './LabelPlan.svelte';
  let { page }: { page: GitLabPage } = $props();
  const NAMES: Record<GitLabPage, string> = { projects: 'Etiketlerden proje ekle', times: 'Geçmiş süreleri al', labels: 'Etiket düzeni' };
  let back: HTMLElement;
  onMount(() => back.focus({ preventScroll: true }));
</script>

<div class="pair wrap aihead">
  <div class="row">
    <button type="button" class="ghost goback" aria-label="Ayarlara dön" title="Geri" bind:this={back} onclick={() => (a.gitlabPage = null)}><Icon name="left" /></button>
    <h1>{NAMES[page]}</h1>
  </div>
</div>
<div class="panel spaced setupbody">{#if page === 'projects'}<LabelProjects />{:else if page === 'times'}<PastTimes />{:else}<LabelPlan />{/if}</div>
