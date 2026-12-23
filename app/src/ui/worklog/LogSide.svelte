<script lang="ts">
  // Günlüğün sağındaki dar özet: GitLab’a girilecekler ve günlerin durumu.
  import { dayName, fmtDay, fmtShort, type Day } from '../../core/dates.ts';
  import { dayStatus, shortSpan, waitingOf, type DayWork } from '../../core/work.ts';
  import Icon from '../parts/Icon.svelte';
  let { days, range, current, onpick }: { days: DayWork[]; range: string; current: Day | null; onpick: (day: Day) => void } = $props();
  const waiting = $derived(waitingOf(days.flatMap((d) => d.entries)));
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

<div class="panel spaced gitlabcard">
  <div class="pair"><h2>GitLab</h2><span class="row small muted" title="Kutuları sen işaretlersin. Asistan GitLab’a yazmaz, oradaki süreyi de denetlemez."><Icon name="edit" />Elle işaretlenir</span></div>
  <dl>
    <div><dt>Bekleyen kayıt</dt><dd>{waiting.count ? `${waiting.count} kayıt` : 'Yok'}</dd></div>
    {#if waiting.known}<div><dt>Bilinen süre</dt><dd>{shortSpan(waiting.known)}</dd></div>{/if}
  </dl>
  {#if waiting.unknown}<p class="small late">{waiting.unknown} kayıtta süre yok</p>{/if}
  {#if waiting.changed}<p class="small late">{waiting.changed} kaydın süresi değişti</p>{/if}
</div>
<div class="panel dayscard">
  <div class="pair"><h2>Günler</h2><span class="small muted">{range}</span></div>
  <div class="dayrows" bind:this={list}>
    {#each days as d (d.day)}
      {const status = $derived(dayStatus(d))}
      <button
        type="button" class="dayrow" aria-current={d.day === current ? 'date' : undefined} aria-label="{fmtDay(d.day)} {dayName(d.day)}, {status.text}{d.unknown && status.state !== 'unknown' ? `, ${d.unknown} süresiz` : ''}"
        title={dayName(d.day)} onclick={() => onpick(d.day)}>
        <i class="state" data-state={status.state}></i><span>{fmtShort(d.day)}</span>
        {#if d.unknown && status.state !== 'unknown'}<span class="small muted">{d.unknown} süresiz</span>{/if}
        <b class="state" data-state={status.state}>{status.text}</b>
      </button>
    {/each}
  </div>
</div>
