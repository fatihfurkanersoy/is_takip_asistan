<script lang="ts">
  import { tick, untrack } from 'svelte';
  import { clock, dayName, fmtDay, fmtDotted, fmtFar, SUNDAY, weekday } from '../../core/dates.ts';
  import type { DayKind, Id } from '../../core/model.ts';
  import { dayStatus, markOf, shortSpan, usualOf, type DayWork } from '../../core/work.ts';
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
  const hinting = $derived(start === null && end === null);
  const at = (minutes: number | null) => (minutes === null ? '…' : clock(minutes));
  /** Tarihin yanındaki sıra: saatler, net, mola. */
  const shift = $derived([
    `(${at(start)}–${at(end)})`, work.net !== null && `Net ${shortSpan(work.net)}`,
    hours && hours.rest !== null && (hours.rest ? `Mola ${shortSpan(hours.rest)}` : 'Mola yok'),
  ].filter((x) => x !== false && x !== null));
  /** Pazar varsayılan tatildir, örnek saati yoktur. Çalışıldıysa mesai yine buradan girilir. */
  const sunday = $derived(weekday(day) === SUNDAY), hint = $derived(sunday ? '' : usualOf(day).hint.map((n) => clock(n).replace(':', '.')).join(' – '));
  let timing = $state(false), adding = $state(false);
  let editing = $state<Id | null>(null);
  /** Yazılacak bir şeyi olmayan gün tek satırdır. */
  const slim = $derived(!work.entries.length && (off || !hours) && !timing && !adding);
  /** İzin, tatil ve çalışılmamış pazar. Neyi olduğu tarihin yanında yazar. */
  const free = $derived(status.state === 'leave' || status.state === 'holiday');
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
  <!-- Gün, saatler, net ve mola tek satırdadır, sağ uçta günün durumu yazar. -->
  <div class="dayhead">
    <h2>{dayName(day)} · {fmtDotted(day)}</h2>
    {#if free}<b class="state" data-state={status.state}>{status.text}</b>{/if}
    {#if slim && !hours}
      <span class={['dayacts', { quietly: sunday }]}>
        <button type="button" class="link setday" title={hint ? 'Örnek saatler, kaydedilmedi' : undefined} onclick={() => (timing = true)}>{#if hint}<span class="hint" aria-hidden="true">{hint}</span>{/if}Mesai gir</button>
        <button type="button" class="link" aria-label="{name} izinli" onclick={() => setKind('leave')}>İzinli</button>
        {#if !sunday}<button type="button" class="link" aria-label="{name} tatil" onclick={() => setKind('holiday')}>Tatil</button>{/if}
      </span>
    {:else if off && !timing}
      <span class="dayacts quietly"><button type="button" class="icon setday" aria-label="Günün türünü değiştir, {name}" title="Günün türünü değiştir" onclick={() => (timing = true)}><Icon name="edit" /></button></span>
    {:else if !timing}
      <button
        type="button" class={['hoursline', { hinting }]} title={!hinting ? 'Mesaiyi değiştir' : hint ? 'Örnek saatler, kaydedilmedi' : undefined}
        aria-label={hinting ? `Mesai gir, ${name}` : `Mesaiyi değiştir, ${name}, ${shift.join(', ')}`} onclick={() => (timing = true)}>
        {#if hinting}{#if hint}<span class="hint">{hint}</span>{/if}<span class="call">Mesai gir</span>
        {:else}{#each shift as part (part)}<span>{part}</span>{/each}{/if}
      </button>
    {/if}
    <span class="dayend">
      <!-- Net mesai biliniyorsa toplam sağdaki özettedir, burada yalnız farkı yazar. -->
      {#if work.net === null && work.known}<span>{shortSpan(work.known)}</span>{/if}
      {#if work.unknown && status.state !== 'unknown'}<span class="muted">{work.unknown} süresiz</span>{/if}
      {#if !adding}<button type="button" class="icon addwork" aria-label="Çalışma ekle, {name}" title="Çalışma ekle" onclick={() => (adding = true)}><Icon name="plus" /></button>{/if}
      {#if !free && status.state !== 'none'}<b class="state" data-state={status.state} title={work.net === null ? undefined : `${shortSpan(work.known)} / ${shortSpan(work.net)}`}>{status.text}</b>{/if}
    </span>
  </div>
  {#if !slim}
    {#if timing}<HoursForm {day} {hours} onclose={() => shut('timing')} />{/if}
    {#if rows.length}
      <div class="workrows">
        {#each rows as entry (entry.id)}
          {#if editing === entry.id}<WorkForm {day} {entry} onclose={() => shut('editing')} />
          {:else}<WorkRow {entry} onedit={() => (editing = entry.id)} />{/if}
        {/each}
      </div>
    {/if}
    {#if adding}<WorkForm {day} onclose={() => shut('adding')} />{/if}
  {/if}
</section>
