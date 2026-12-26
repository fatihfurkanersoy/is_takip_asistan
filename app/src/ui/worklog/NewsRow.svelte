<script lang="ts">
  // GitLab eşitlemesinin günlükte değiştirdiği tek satır: gelen, süresi değişen ya da GitLab’da silinen. İstenmeyen buradan kaldırılır.
  import { fmtShort } from '../../core/dates.ts';
  import { shortSpan } from '../../core/work.ts';
  import { a } from '../lib/app.svelte.ts';
  import { times, type News } from '../lib/times.svelte.ts';
  import Icon from '../parts/Icon.svelte';
  let { news }: { news: News } = $props();
  const kind = $derived(news.kind), e = $derived(news.e);

  const span = (minutes: number | null) => (minutes === null ? 'süre yok' : shortSpan(minutes));
  const what = $derived(kind === 'added' ? span(e.minutes) : kind === 'changed' ? `${span(e.source!.was!.minutes)} → ${span(e.minutes)}` : 'GitLab’da silindi');
  const names = { added: 'Geldi', changed: 'Süresi değişti', gone: 'GitLab’da silindi' };
</script>

<div class="newsrow" data-news={kind}>
  <span class="newsmark" title={names[kind]}><Icon name={kind === 'added' ? 'plus' : kind === 'changed' ? 'repeat' : 'trash'} /></span>
  <button type="button" class="newsname" title="{e.title} · Günlükte göster" onclick={() => a.openWork(e.id)}>
    <span class="ell">{e.title}</span>
    <small>{[a.today === e.day ? 'Bugün' : fmtShort(e.day), e.link && `#${e.link.iid}`, what].filter(Boolean).join(' · ')}</small>
  </button>
  <button type="button" class="icon" aria-label="Günlükten kaldır, {e.title}" title="Günlükten kaldır" onclick={() => times.remove(e)}><Icon name="x" /></button>
</div>
