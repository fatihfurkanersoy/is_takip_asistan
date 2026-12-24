<script lang="ts">
  // Normal çalışma düzeni. Yalnız istatistiklerdeki fazla mesai hesabında kullanılır, boş bırakılırsa hesap yapılmaz.
  import { DAYS, DAYS_SHORT, SATURDAY } from '../../core/dates.ts';
  import { defaultSettings } from '../../core/settings.ts';
  import { readSpan, shortSpan } from '../../core/work.ts';
  import { a } from '../lib/app.svelte.ts';
  const norm = $derived(a.settings.norm);
  let problem = $state<string | null>(null);
  /** Boş bırakılan süre hesabı kapatır, boş bırakılan cumartesi önerilen süresine döner. */
  function setSpan(event: Event, key: 'minutes' | 'saturday') {
    const input = event.currentTarget as HTMLInputElement, reading = readSpan(input.value);
    problem = reading.problem;
    if (problem) return;
    const minutes = reading.minutes ?? defaultSettings.norm[key];
    void a.set({ norm: { [key]: minutes } });
    input.value = minutes ? shortSpan(minutes) : '';
  }
  const toggle = (i: number) => a.set({ norm: { days: [...'0123456'].filter((n) => norm.days.includes(n) !== (n === String(i))).join('') } });
</script>

<div class="norm">
  <label>Bir günün normal süresi<input class="field" autocomplete="off" maxlength="24" placeholder="Yazılmadı, örneğin 9" value={norm.minutes ? shortSpan(norm.minutes) : ''} onchange={(e) => setSpan(e, 'minutes')}></label>
  <div class="choice">
    <span>Normal çalışma günleri</span>
    <div class="row wrap" role="group" aria-label="Normal çalışma günleri">
      {#each DAYS_SHORT as name, i (name)}<button type="button" class="mini" aria-pressed={norm.days.includes(String(i))} aria-label={DAYS[i]} onclick={() => toggle(i)}>{name}</button>{/each}
    </div>
  </div>
  {#if norm.days.includes(String(SATURDAY))}
    <label>Cumartesinin normal süresi<input class="field" autocomplete="off" maxlength="24" value={shortSpan(norm.saturday)} onchange={(e) => setSpan(e, 'saturday')}></label>
  {/if}
  {#if problem}<p class="small warn" role="alert">{problem}</p>{/if}
</div>
