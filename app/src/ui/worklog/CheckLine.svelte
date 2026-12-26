<script lang="ts">
  // Son kontrolün saati ve Yenile. Sağdaki kartta ve uyarı panelinde aynıdır, ikisi de görünen dönemi anlatır.
  import { a } from '../lib/app.svelte.ts';
  import { FIRST, times } from '../lib/times.svelte.ts';
  import Icon from '../parts/Icon.svelte';
</script>

<div class="checkline">
  <span class={{ late: a.times.problem && !a.times.busy }} title={a.times.first && a.times.busy ? FIRST : a.times.problem ?? times.older(a.period) ?? 'Görünen günlerin GitLab’la son karşılaştırması'} role="status">{times.checked(a.period)}</span>
  <button type="button" class={['link', { busy: a.times.busy }]} disabled={a.times.busy} title="Görünen günleri şimdi kontrol et" onclick={() => times.refresh(a.period)}><Icon name="refresh" />Yenile</button>
</div>
