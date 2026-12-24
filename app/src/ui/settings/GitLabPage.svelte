<script lang="ts">
  // Ayarlar → GitLab’ın içindeki sayfa: etiketlerden proje ekleme. İlk kurulumdaki adımın aynısıdır.
  import { onMount } from 'svelte';
  import { a } from '../lib/app.svelte.ts';
  import Icon from '../parts/Icon.svelte';
  import LabelProjects from '../setup/LabelProjects.svelte';
  let back: HTMLElement;
  onMount(() => back.focus({ preventScroll: true }));
</script>

<div class="pair wrap aihead">
  <div class="row">
    <button type="button" class="ghost goback" aria-label="Ayarlara dön" title="Geri" bind:this={back} onclick={() => (a.gitlabPage = null)}><Icon name="left" /></button>
    <h1>Etiketlerden proje ekle</h1>
  </div>
</div>
<div class="panel spaced setupbody"><LabelProjects /></div>
