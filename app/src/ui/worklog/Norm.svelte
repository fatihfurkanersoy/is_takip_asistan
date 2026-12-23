<script lang="ts">
  // Normal çalışma düzeni. Yalnız istatistiklerdeki fazla mesai hesabında kullanılır, boş bırakılırsa hesap yapılmaz.
  import { DAYS, DAYS_SHORT } from '../../core/dates.ts';
  import { readSpan, shortSpan } from '../../core/work.ts';
  import { a } from '../lib/app.svelte.ts';
  const norm = $derived(a.settings.norm);
  let problem = $state<string | null>(null);
  function setSpan(event: Event) {
    const input = event.currentTarget as HTMLInputElement, reading = readSpan(input.value);
    problem = reading.problem;
    if (problem) return;
    void a.set({ norm: { minutes: reading.minutes ?? 0 } });
    input.value = reading.minutes === null ? '' : shortSpan(reading.minutes);
  }
  const toggle = (i: number) => a.set({ norm: { days: [...'0123456'].filter((n) => norm.days.includes(n) !== (n === String(i))).join('') } });
</script>

<div class="norm">
  <label>Bir günün normal süresi<input class="field" autocomplete="off" maxlength="24" placeholder="Yazılmadı, örneğin 9" value={norm.minutes ? shortSpan(norm.minutes) : ''} onchange={setSpan}></label>
  <div class="choice">
    <span>Normal çalışma günleri</span>
    <div class="row wrap" role="group" aria-label="Normal çalışma günleri">
      {#each DAYS_SHORT as name, i (name)}<button type="button" class="mini" aria-pressed={norm.days.includes(String(i))} aria-label={DAYS[i]} onclick={() => toggle(i)}>{name}</button>{/each}
    </div>
  </div>
  {#if problem}<p class="small warn" role="alert">{problem}</p>{/if}
</div>
