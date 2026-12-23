<script lang="ts">
  // Planım’daki küçük günlük özeti. Süre formu açıkken onun gününü ve kaydedince ne olacağını da gösterir.
  import { fmtDay } from '../../core/dates.ts';
  import { dayStatus, dayWork, readFields, shortSpan, withWork, type DayWork } from '../../core/work.ts';
  import { a } from '../lib/app.svelte.ts';
  import { recordOf } from '../lib/logging.ts';
  import Icon from '../parts/Icon.svelte';

  const day = $derived(a.logging?.day ?? (a.day > a.today ? a.today : a.day));
  const now = $derived(dayWork(a.state, day));
  /** Yazılan süre kaydedilseydi günün hâli. */
  const after = $derived.by(() => {
    if (!a.logging) return null;
    const { minutes, problem } = readFields(a.logging.hours, a.logging.minutes), there = recordOf(a.logging);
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

<div class="panel daylog" role="group" aria-label="{fmtDay(day)} günlüğü">
  <div class="pair">
    <h2>{fmtDay(day)} · Günlük</h2>
    <button type="button" class="link" onclick={() => a.openLog(day)}>Günlüğü aç <Icon name="arrow" /></button>
  </div>
  <div class="pair">
    <!-- Hiç süre bilinmiyorsa sıfır yazılmaz. -->
    <span>{#if shown.net !== null}{shortSpan(shown.known)} / {shortSpan(shown.net)}{:else if shown.known}{shortSpan(shown.known)}{:else if !shown.entries.length}Henüz çalışma yazılmadı{/if}</span>
    {#if status.state !== 'none'}<b class="state" data-state={status.state}>{status.text}</b>{/if}
  </div>
  {#if shown.net !== null}
    <div class="meter" aria-hidden="true"><i style:width={percent(Math.min(now.known, shown.known))}></i><i class="coming" style:width={percent(Math.abs(shown.known - now.known))}></i></div>
  {/if}
  {#if after}<p class="small">Şu an {said(now)} · Kaydedince {said(after)}</p>
  {:else if now.entries.length}<p class="small">{now.entries.length} çalışma kaydı{#if now.unknown}&nbsp;· {now.unknown} süresiz{/if}</p>{/if}
</div>
