<script lang="ts">
  import { tick, untrack } from 'svelte';
  import { clock, dayName, fmtDay, fmtFar } from '../../core/dates.ts';
  import type { DayKind, Id } from '../../core/model.ts';
  import { dayStatus, markOf, shortSpan, type DayWork } from '../../core/work.ts';
  import { a } from '../lib/app.svelte.ts';
  import { flash } from '../lib/flash.ts';
  import Icon from '../parts/Icon.svelte';
  import HoursForm from './HoursForm.svelte';
  import WorkForm from './WorkForm.svelte';
  import WorkRow from './WorkRow.svelte';
  /** `waiting` açıkken yalnız GitLab’a girilecek satırlar görünür. Günün toplamı yine bütün işlerindir. */
  let { work, waiting, hold }: {
    work: DayWork; waiting: boolean;
    /** Kartta açık form var mı? */
    hold: (on: boolean) => void;
  } = $props();

  const day = $derived(work.day), hours = $derived(work.hours), name = $derived(fmtDay(day));
  const status = $derived(dayStatus(work));
  const rows = $derived(waiting ? work.entries.filter((e) => markOf(e) !== 'done' || e.id === editing) : work.entries);
  const off = $derived(!!hours && hours.kind !== 'work');
  const start = $derived(hours?.start ?? null), end = $derived(hours?.end ?? null);
  /** Saat girilmemiş. Yerinde yalnız soluk bir ipucu durur, kaydedilmedikçe hiçbir hesaba girmez. */
  const hinting = $derived(start === null && end === null), HINT = '06.00 – 17.00';
  let timing = $state(false), adding = $state(false);
  let editing = $state<Id | null>(null);
  /** Yazılacak bir şeyi olmayan gün tek satırdır. */
  const slim = $derived(!work.entries.length && (off || !hours) && !timing && !adding);
  let card: HTMLElement | null = null;
  $effect(() => {
    if (!timing && !adding && !editing) return;
    untrack(() => hold(true));
    return () => untrack(() => hold(false));
  });

  /** Kapanan form odağı onu açan düğmeye bırakır. Satır silindiyse ya da başka güne geçtiyse odak günde kalır, süzgeç kartı kaldırdıysa süzgece geçer. */
  async function shut(what: 'timing' | 'adding' | 'editing') {
    const row = editing;
    if (what === 'timing') timing = false;
    else if (what === 'adding') adding = false;
    else editing = null;
    await tick();
    const to = what === 'timing' ? '.hoursline, .setday' : what === 'adding' ? '.addwork' : `[data-work="${row}"] .namebtn`;
    if (document.activeElement !== document.body) return;
    const button = card ? (card.querySelector<HTMLElement>(to) ?? card.querySelector<HTMLElement>('.addwork, .setday')) : document.querySelector<HTMLElement>('.sieve');
    button?.focus({ preventScroll: true });
  }
  const setKind = (kind: DayKind) => void a.run({ type: 'work.day', day, kind });
</script>

<section
  bind:this={card} class={['panel workday', { slim }]} data-day={day} data-flash={a.flash === day || undefined} aria-label="{fmtFar(day, a.today)} {dayName(day)}, {status.text}"
  {@attach flash(day, 'start')}>
  <div class="pair wrap dayhead">
    <div class="row wrap"><h2>{fmtFar(day, a.today)}</h2><span class="weekday">{dayName(day)}</span>{#if day === a.today}<span class="count">Bugün</span>{/if}</div>
    <div class="row wrap daysum">
      {#if work.net !== null}<span>{shortSpan(work.known)} / {shortSpan(work.net)}</span>{:else if work.known}<span>{shortSpan(work.known)}</span>{/if}
      {#if work.unknown && status.state !== 'unknown'}<span class="muted">{work.unknown} süresiz</span>{/if}
      {#if status.state !== 'none'}<b class="state" data-state={status.state}>{status.text}</b>{/if}
      {#if slim && !hours}
        <button type="button" class="link setday" title="Örnek saatler, kaydedilmedi" onclick={() => (timing = true)}><Icon name="clock" /><span class="hint" aria-hidden="true">{HINT}</span>Mesai gir</button>
        <button type="button" class="link addwork" aria-label="Çalışma ekle, {name}" onclick={() => (adding = true)}><Icon name="plus" />Çalışma ekle</button>
        <button type="button" class="link" aria-label="{name} izinli" onclick={() => setKind('leave')}>İzinli</button>
        <button type="button" class="link" aria-label="{name} tatil" onclick={() => setKind('holiday')}>Tatil</button>
      {:else if off && !timing}
        <button type="button" class="icon setday" aria-label="Günün türünü değiştir, {name}" title="Günün türünü değiştir" onclick={() => (timing = true)}><Icon name="edit" /></button>
      {/if}
    </div>
  </div>
  {#if !slim}
    {#if !off && !timing}
      <button
        type="button" class={['hoursline', { hinting }]} title={hinting ? 'Örnek saatler, kaydedilmedi' : 'Mesaiyi değiştir'}
        aria-label="{hinting ? 'Mesai gir' : 'Mesaiyi değiştir'}, {name}" onclick={() => (timing = true)}>
        <Icon name="clock" />
        {#if hinting}<span>{HINT}</span><span class="call">Mesai gir</span>
        {:else}
          <span>{start === null ? '…' : clock(start)} – {end === null ? '…' : clock(end)}</span>
          <Icon name="cup" /><span>{hours?.rest === 0 ? 'Mola yok' : shortSpan(hours?.rest ?? 60)}</span>
          <Icon name="edit" />
          {#if work.net !== null}<span class="net">Net {shortSpan(work.net)}</span>{/if}
        {/if}
      </button>
    {/if}
    {#if timing}<HoursForm {day} {hours} onclose={() => shut('timing')} />{/if}
    {#if rows.length}
      <div class="workrows">
        <div class="workhead small" aria-hidden="true"><span><Icon name="git" />GitLab</span><span>Süre</span><span>Yapılan iş</span><span>Proje</span></div>
        {#each rows as entry (entry.id)}
          {#if editing === entry.id}<WorkForm {day} {entry} onclose={() => shut('editing')} />
          {:else}<WorkRow {entry} onedit={() => (editing = entry.id)} />{/if}
        {/each}
      </div>
    {/if}
    {#if adding}<WorkForm {day} onclose={() => shut('adding')} />
    {:else}<button type="button" class="link addwork" aria-label="Çalışma ekle, {name}" onclick={() => (adding = true)}><Icon name="plus" />Çalışma ekle</button>{/if}
  {/if}
</section>
