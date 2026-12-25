<script lang="ts">
  // Günlüğün sağındaki dar özet: GitLab’a girilenler, günlerin toplamları ve dönemin kayıtlı süresi.
  import { dayName, fmtDay, type Day } from '../../core/dates.ts';
  import { dayStatus, markOf, shortSpan, spanRatio, sumOf, type DayWork } from '../../core/work.ts';
  import { workStats } from '../../core/work-stats.ts';
  import { a } from '../lib/app.svelte.ts';
  let { days, current, onpick }: { days: DayWork[]; current: Day | null; onpick: (day: Day) => void } = $props();
  const sum = $derived(workStats(a.state, days)), waiting = $derived(sum.waiting);
  const marked = $derived(days.reduce((n, d) => n + d.entries.filter((e) => markOf(e) === 'done').length, 0));
  /** Mesaisi bilinmeyen günün işleri net mesaiyle karşılaştırılmaz. */
  const compared = $derived(days.filter((d) => d.net !== null));
  const kept = $derived(compared.reduce((n, d) => n + sumOf(d.entries), 0));
  const filled = $derived(sum.net ? (100 * (sum.net - sum.missing)) / sum.net : 0);
  const left = $derived(waiting.known ? shortSpan(waiting.known) : waiting.count ? 'Bilinmiyor' : waiting.changed ? 'Düzeltilecek' : 'Yok');
  let list: HTMLElement;
  // Uzun ayda liste kendi içinde kayar, bakılan gün listede de görünür kalır. Sayfanın kendisi oynamaz.
  $effect(() => {
    const row = current && list.querySelector<HTMLElement>('[aria-current]');
    if (!row) return;
    const end = row.offsetTop + row.offsetHeight;
    if (row.offsetTop < list.scrollTop) list.scrollTop = row.offsetTop;
    else if (end > list.scrollTop + list.clientHeight) list.scrollTop = end - list.clientHeight;
  });
</script>

<div class="panel sidecard gitlabcard">
  <h2 title="Kutuları sen işaretlersin. Asistan GitLab’a yazmaz, oradaki süreyi de denetlemez.">GitLab</h2>
  <dl>
    <div><dt>Girilen çalışmalar</dt><dd>{marked} / {sum.works}</dd></div>
    <div><dt>Kalan süre</dt><dd class={{ late: waiting.count || waiting.changed }}>{left}</dd></div>
  </dl>
  {#if waiting.unknown}<p class="small late">{waiting.unknown} kayıtta süre yok</p>{/if}
  {#if waiting.changed}<p class="small late">{waiting.changed} kaydın süresi değişti</p>{/if}
</div>
<div class="panel sidecard dayscard">
  <h2>Günler</h2>
  <div class="dayrows" bind:this={list}>
    {#each days as d (d.day)}
      {const status = $derived(dayStatus(d))}
      <button
        type="button" class="dayrow" aria-current={d.day === current ? 'date' : undefined} aria-label="{fmtDay(d.day)} {dayName(d.day)}, {status.text}{d.unknown && status.state !== 'unknown' ? `, ${d.unknown} süresiz` : ''}"
        title="{dayName(d.day)}, {status.text}" onclick={() => onpick(d.day)}>
        <span>{fmtDay(d.day)}</span>
        {#if d.unknown}<span class="small muted">{d.unknown} süresiz</span>{/if}
        <b class="state" data-state={status.state}>{d.net !== null ? spanRatio(d.known, d.net) : d.known ? shortSpan(d.known) : status.text}</b>
      </button>
    {/each}
  </div>
</div>
<div class="panel sidecard keptcard">
  <h2>Kayıtlı süre</h2>
  {#if sum.net}
    <span class="meter" aria-hidden="true"><i style:width="{filled}%"></i></span>
    <div class="pair"><b>{spanRatio(kept, sum.net)}</b><span class={sum.missing ? 'late' : 'fine'}>{[sum.missing && `${shortSpan(sum.missing)} eksik`, sum.over && `${shortSpan(sum.over)} fazla`].filter(Boolean).join(' · ') || 'Tamam'}</span></div>
  {:else}
    <div class="pair"><b>{sum.known ? shortSpan(sum.known) : 'Kayıt yok'}</b></div>
  {/if}
  {#if sum.noHours}<p class="small late">{sum.noHours} gün mesai girilmedi{#if sum.net && sum.known > kept}, {shortSpan(sum.known - kept)} toplamın dışında{/if}</p>{/if}
</div>
