<script lang="ts">
  import { art } from '../design/cizim.ts';
  import { a } from '../lib/app.svelte.ts';
  import { api } from '../lib/bridge.ts';
  import Icon from '../parts/Icon.svelte';
  const ART = art('hos');
</script>

<div class="panel hero">
  {#if a.settings.drawing}<div class="drawing">{@html ART}</div>{/if}
  <div class="hero-copy">
    <span class="eyebrow"><Icon name="sun" /> BAŞLARKEN</span>
    <h1>Haftanın işleri burada duracak</h1>
    <p class="meta">İlk projeni ekle ya da önce örnek verilerle gez.</p>
    <div class="cta">
      <button type="button" class="solid" onclick={() => a.show({ type: 'project', id: null })}><Icon name="plus" />Proje ekle</button>
      <button type="button" class="ghost" onclick={() => api.demo(true)}>Örnek verilerle gez</button>
    </div>
  </div>
</div>
