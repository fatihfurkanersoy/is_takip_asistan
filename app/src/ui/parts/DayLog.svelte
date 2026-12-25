<script lang="ts">
  // Süre formundaki tek satırlık gün özeti: o güne yazılmış süre ve bu süre kaydedilirse ne olacağı.
  import { fmtDay } from '../../core/dates.ts';
  import { dayStatus, dayWork, readFields, shortSpan, withWork, type DayWork } from '../../core/work.ts';
  import { a, type Logging } from '../lib/app.svelte.ts';
  import { recordOf } from '../lib/logging.ts';
  let { log }: { log: Logging } = $props();

  const day = $derived(log.day);
  const now = $derived(dayWork(a.state, day));
  /** Yazılan süre kaydedilseydi günün hâli. */
  const after = $derived.by(() => {
    const { minutes, problem } = readFields(log.hours, log.minutes), there = recordOf(log);
    if (problem || (there ? there.day === day && there.minutes === minutes : minutes === null)) return null;
    return withWork(now, there, minutes);
  });
  const shown = $derived(after ?? now);
  const status = $derived(dayStatus(shown));
  const scale = $derived(Math.max(shown.net ?? 0, now.known, shown.known) || 1);
  const percent = (n: number) => `${(100 * n) / scale}%`;
  /** Süresi bilinen iş yoksa sıfır yazılmaz, neden bilinmediği yazılır. */
  const said = (w: DayWork) => (w.known ? shortSpan(w.known) : w.unknown ? `${w.unknown} süresiz` : 'kayıt yok');
</script>

<div class="daylog" role="group" aria-label="{fmtDay(day)} günlüğü">
  <button type="button" class="link" title="Bu günün günlüğünü aç" onclick={() => a.openLog(day)}>{fmtDay(day)}</button>
  <!-- Hiç süre bilinmiyorsa sıfır yazılmaz. -->
  <span>{#if shown.net !== null}{shortSpan(shown.known)} / {shortSpan(shown.net)}{:else if shown.known}{shortSpan(shown.known)}{:else if shown.entries.length}{said(shown)}{:else}Henüz çalışma yazılmadı{/if}</span>
  {#if shown.net !== null}
    <span class="meter" aria-hidden="true"><i style:width={percent(Math.min(now.known, shown.known))}></i><i class="coming" style:width={percent(Math.abs(shown.known - now.known))}></i></span>
  {/if}
  {#if status.state !== 'none'}<b class="state" data-state={status.state}>{status.text}</b>{/if}
  {#if after}<span class="coming">Şu an {said(now)} · Kaydedince {said(after)}</span>{/if}
</div>
