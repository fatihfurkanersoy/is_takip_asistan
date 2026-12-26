<script lang="ts">
  import { tick, untrack } from 'svelte';
  import { clock, dayName, fmtDay, fmtFar, fmtNear, SUNDAY, weekday } from '../../core/dates.ts';
  import type { DayKind, Id } from '../../core/model.ts';
  import { dayStatus, shortSpan, usualOf, type DayWork } from '../../core/work.ts';
  import { a } from '../lib/app.svelte.ts';
  import { flash } from '../lib/flash.ts';
  import { times } from '../lib/times.svelte.ts';
  import Icon from '../parts/Icon.svelte';
  import HoursForm from './HoursForm.svelte';
  import Pause from './Pause.svelte';
  import WorkForm from './WorkForm.svelte';
  import WorkRow from './WorkRow.svelte';
  /** `waiting` açıkken yalnız GitLab’a girilecek satırlar görünür. Günün toplamı yine bütün işlerindir. */
  let { work, waiting, hold }: {
    work: DayWork; waiting: boolean;
    /** Kartta açık form var mı? */
    hold: (on: boolean) => void;
  } = $props();

  const day = $derived(work.day), hours = $derived(work.hours), name = $derived(fmtDay(day)), title = $derived(`${fmtNear(day, a.today)} · ${dayName(day)}`);
  const status = $derived(dayStatus(work));
  const rows = $derived(waiting ? work.entries.filter((e) => times.isDue(e) || times.work(e.id) || e.id === editing) : work.entries);
  const off = $derived(!!hours && hours.kind !== 'work');
  const start = $derived(hours?.start ?? null), end = $derived(hours?.end ?? null);
  /** Saat girilmemiş. Yerinde yalnız soluk bir ipucu durur, kaydedilmedikçe hiçbir hesaba girmez. */
  const hinting = $derived(start === null && end === null);
  const at = (minutes: number | null) => (minutes === null ? '…' : clock(minutes));
  const shift = $derived(`${at(start)} – ${at(end)}`);
  /** Pazar varsayılan tatildir, örnek saati yoktur. Çalışıldıysa mesai yine buradan girilir. */
  const sunday = $derived(weekday(day) === SUNDAY), hint = $derived(sunday ? '' : usualOf(day).hint.map((n) => clock(n).replace(':', '.')).join(' – '));
  let timing = $state(false), adding = $state(false);
  let editing = $state<Id | null>(null);
  const writing = $derived(timing || adding || work.entries.some((e) => e.id === editing));
  /** Satırları kapatılmış gün. Açık form gizlenir ama durur, yazılan kaybolmaz. */
  const closed = $derived(!!work.entries.length && a.log.folded.includes(day));
  /** Yazılacak bir şeyi olmayan gün tek satırdır. */
  const slim = $derived(!work.entries.length && (off || !hours) && !timing && !adding);
  let card: HTMLElement | null = null;
  $effect(() => {
    if (!writing) return;
    untrack(() => hold(true));
    return () => untrack(() => hold(false));
  });

  /** Form zaten açıksa yenisi açılmaz, gün kapalıysa onunla açılır ve imleç oraya geçer. */
  async function open(what: 'timing' | 'adding') {
    const there = what === 'timing' ? timing : adding;
    a.foldDay(day, false);
    if (what === 'timing') timing = true;
    else adding = true;
    if (!there) return;
    await tick();
    card?.querySelector<HTMLElement>(`${what === 'timing' ? '.hoursform' : '.workadd'} input`)?.focus();
  }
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
  <!-- Solda gün, saatler ve mola, sağda net, kayıt ve fark. Dar yerde ikisi kendi içinde bölünmeden alt satıra iner. -->
  <div class="dayhead">
    <h2>
      {#if work.entries.length}<button type="button" class="dayname" aria-expanded={!closed} title={closed ? 'Günü aç' : 'Günü daralt'} onclick={() => a.foldDay(day, !closed)}><Icon name="fold" />{title}</button>
      {:else}<span class="dayname">{title}</span>{/if}
    </h2>
    {#if slim && !hours}
      <span class={['dayacts', { quietly: sunday }]}>
        <button type="button" class="link setday" title={hint ? 'Örnek saatler, kaydedilmedi' : undefined} onclick={() => open('timing')}>{#if hint}<span class="hint" aria-hidden="true">{hint}</span>{/if}Mesai gir</button>
        <button type="button" class="link" aria-label="{name} izinli" onclick={() => setKind('leave')}>İzinli</button>
        {#if !sunday}<button type="button" class="link" aria-label="{name} tatil" onclick={() => setKind('holiday')}>Tatil</button>{/if}
      </span>
    {:else if timing && !closed}<!-- Saatler ve mola formdadır. -->
    {:else if off}
      <span class="dayacts quietly"><button type="button" class="icon setday" aria-label="Günün türünü değiştir, {name}" title="Günün türünü değiştir" onclick={() => open('timing')}><Icon name="edit" /></button></span>
    {:else}
      <span class="dayclock">
        <button
          type="button" class={['hoursline', { hinting }]} title={!hinting ? 'Mesaiyi değiştir' : hint ? 'Örnek saatler, kaydedilmedi' : undefined}
          aria-label={hinting ? `Mesai gir, ${name}` : `Mesaiyi değiştir, ${name}, ${shift}`} onclick={() => open('timing')}>
          {#if hinting}{#if hint}<span class="hint">{hint}</span>{/if}<span class="call">Mesai gir</span>{:else}{shift}{/if}
        </button>
        {#if hours && work.net !== null && !timing}<Pause {day} rest={hours.rest!} />{/if}
      </span>
    {/if}
    <span class="dayend">
      {#if closed && writing}<span class="halfway">Açık form var</span>{/if}
      {#if work.net !== null}<b class="net">Net {shortSpan(work.net)}</b>{/if}
      {#if work.known}<span>Kayıt {shortSpan(work.known)}</span>{:else if work.net !== null && !work.entries.length}<span>Kayıt yok</span>{/if}
      {#if work.unknown && status.state !== 'unknown'}<span>{work.unknown} süresiz</span>{/if}
      {#if status.state !== 'none'}<b class="state" data-state={status.state}>{status.text}</b>{/if}
      <button type="button" class="icon addwork" aria-label="Çalışma ekle, {name}" title="Çalışma ekle" onclick={() => open('adding')}><Icon name="plus" /></button>
    </span>
  </div>
  {#if !slim && (!closed || writing)}
    <div class="daybody" hidden={closed}>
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
    </div>
  {/if}
</section>
