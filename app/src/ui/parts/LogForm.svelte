<script lang="ts">
  // Satırın altında açılan süre formu: görevi bitirirken ya da yalnız süresini yazarken. Planım, Odak ve proje satırları paylaşır.
  import { onMount, tick, untrack } from 'svelte';
  import { FIRST_DAY } from '../../core/commands.ts';
  import { addDays, dayName, fmtFar, isDay, SUNDAY, weekday, type Day } from '../../core/dates.ts';
  import { readFields, shortSpan } from '../../core/work.ts';
  import { a } from '../lib/app.svelte.ts';
  import { changeDay, closeLogging, recordOf } from '../lib/logging.ts';
  import Icon from './Icon.svelte';
  let { title, ondone }: {
    title: string;
    /** Görev bitince. */
    ondone?: () => void;
  } = $props();

  // Form her açılışta yeniden kurulur. Kapanırken de kendi kaydını okur.
  const log = untrack(() => a.logging!);
  const OTHER = 'başka', LISTED = 10;
  const id = $props.id();
  let form: HTMLFormElement, hours: HTMLInputElement;
  let dateInput = $state<HTMLInputElement>();
  /** “Başka tarih…” seçilince tarih alanında yazan. */
  let typed = $state<string | null>(null);
  let draft = untrack(() => (recordOf(log) ? { hours: '', minutes: '' } : { hours: log.hours, minutes: log.minutes }));
  /** Sorun yazarken değil, alandan çıkınca ya da kaydetmeye çalışınca söylenir. */
  let warned = $state(false);
  let busy = false;

  const days = $derived.by(() => {
    const list = Array.from({ length: LISTED }, (_, i) => addDays(a.today, -i));
    return list.includes(log.day) ? list : [...list, log.day];
  });
  const sunday = (day: Day) => weekday(day) === SUNDAY;
  /** Pazar yanlışlıkla seçilmesin: bugün ya da dün olsa da adı yazar. */
  const called = (day: Day) => {
    const near = day === a.today ? 'Bugün' : day === addDays(a.today, -1) ? 'Dün' : '';
    return near && sunday(day) ? `${near}, ${dayName(day)}` : near || dayName(day);
  };
  const there = $derived(recordOf(log));
  const reading = $derived(readFields(log.hours, log.minutes));
  const dayProblem = $derived(
    (typed ?? log.day) > a.today ? 'Gelecek bir güne çalışma yazılamaz.' : typed !== null && (!isDay(typed) || typed < FIRST_DAY) ? 'Geçerli bir tarih seç.' : null);
  const problem = $derived(dayProblem ?? reading.problem);
  const span = (n: number | null) => (n === null ? 'süresiz' : shortSpan(n));
  const outcome = $derived(
    there
      ? `Mevcut kayıt güncellenecek · ${there.minutes === reading.minutes ? span(there.minutes) : `${span(there.minutes)} → ${span(reading.minutes)}`}`
      : reading.minutes === null ? 'Çalışma günlüğüne süresiz eklenecek' : 'Çalışma günlüğüne eklenecek');

  function choose(value: string) {
    if (value === OTHER) {
      typed = log.day;
      return void tick().then(() => {
        dateInput?.focus();
        // Takvim yalnız kullanıcı dokununca kendiliğinden açılabilir.
        try { dateInput?.showPicker(); } catch { /* tarih elle yazılır */ }
      });
    }
    typed = null;
    draft = changeDay(log, value, draft);
  }
  function type(value: string) {
    typed = value;
    if (!dayProblem) draft = changeDay(log, value, draft);
  }
  /** Biten görevin satırı formla birlikte gider. Sıradaki açık işin halkası bu yüzden önceden bulunur, son işteyse bir önceki. */
  function nextTick() {
    const ticks = [...(form.closest('.panel')?.querySelectorAll<HTMLElement>('.tick:not(.yes)') ?? [])];
    const here = ticks.findIndex((x) => x.closest('.line, .task')?.contains(form));
    return here < 0 ? undefined : (ticks[here + 1] ?? ticks[here - 1]);
  }
  async function send(work: () => ReturnType<typeof a.run>, finishes: boolean) {
    // Çift tıklama aynı işi iki kez yazmasın.
    if (busy) return;
    busy = true;
    const next = finishes ? nextTick() : undefined, r = await work();
    busy = false;
    if (!r) return;
    closeLogging();
    if (!finishes) return;
    next?.focus({ preventScroll: true });
    ondone?.();
  }
  function save(event: SubmitEvent) {
    event.preventDefault();
    if (problem) {
      warned = true;
      return (dayProblem && dateInput ? dateInput : hours).focus();
    }
    const { minutes } = reading, { id, from, day, finish } = log;
    void send(() => a.run(from ? { type: 'work.meet', id, from, day, minutes } : { type: finish ? 'work.finish' : 'work.log', id, day, minutes }), finish);
  }
  function only() {
    const ask = a.asks.get(log.id);
    void send(() => a.run(ask ? { type: 'suggestion.take', id: ask.id } : { type: 'task.done', id: log.id, done: true }), true);
  }
  function keys(event: KeyboardEvent) {
    if (event.key === 'Escape') {
      event.stopPropagation();
      closeLogging();
    }
    // Alt ve ok, listede satırı taşır. Burada tarih listesini açar.
    if (event.altKey) event.stopPropagation();
  }
  onMount(() => {
    hours.focus({ preventScroll: true });
    // Uzun liste formun boyuna göre bir iki kare sonra kısalır, form ondan sonra görünür alana gelir.
    let left = 4, frame = requestAnimationFrame(function wait() {
      if (--left) frame = requestAnimationFrame(wait);
      else form.closest('.logging')!.scrollIntoView({ block: 'nearest' });
    });
    return () => {
      cancelAnimationFrame(frame);
      // Satır listede yer değiştirdiyse form orada yeniden kurulur. Satır ekrandan gittiyse form da kapanır.
      void tick().then(() => { if (a.logging === log && !document.querySelector('.logform')) a.logging = null; });
    };
  });
</script>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<form
  bind:this={form} class="logform" novalidate aria-label="{log.finish ? 'Görevi bitir' : 'Süre yaz'}, {title}" onsubmit={save} onkeydown={keys}
  oncontextmenu={(e) => e.stopPropagation()}>
  <div class="logday">
    <label>
      Çalışma tarihi
      <span class="field iconfield">
        <Icon name="calendar" />
        <select value={typed === null ? log.day : OTHER} onchange={(e) => choose(e.currentTarget.value)}>
          {#each days as day (day)}<option value={day} class={{ sunday: sunday(day) }}>{called(day)} · {fmtFar(day, a.today)}</option>{/each}
          <option value={OTHER}>Başka tarih…</option>
        </select>
      </span>
    </label>
    {#if typed !== null}
      <input
        bind:this={dateInput} class="field" type="date" aria-label="Başka tarih" min={FIRST_DAY} max={a.today} value={typed} oninput={(e) => type(e.currentTarget.value)}
        onblur={() => (warned = !!problem)}>
    {/if}
  </div>
  <div class="logspan" role="group" aria-labelledby={id}>
    <span {id}>{there ? 'Günlük toplam süre' : 'Harcanan süre'}</span>
    <span class="field spanfield">
      <input
        bind:this={hours} bind:value={log.hours} aria-label="Saat" inputmode="decimal" autocomplete="off" maxlength="6" onfocus={(e) => e.currentTarget.select()}
        onblur={() => (warned = !!problem)}>sa
      <input
        bind:value={log.minutes} aria-label="Dakika" inputmode="numeric" autocomplete="off" maxlength="3" onfocus={(e) => e.currentTarget.select()} onblur={() => (warned = !!problem)}>dk
    </span>
  </div>
  <button type="submit" class="solid"><Icon name="check" />{log.finish ? 'Bitir ve kaydet' : 'Süreyi kaydet'}</button>
  <div class="logfoot">
    <p class={['small', { warn: warned && problem }]} role="status"><Icon name={warned && problem ? 'bell' : 'book'} /><span>{(warned && problem) || outcome}</span></p>
    {#if log.finish}
      <button type="button" class="link" title="Günlüğe yazmadan bitir" onclick={only}>Sadece bitir</button>
    {:else}
      <button type="button" class="link" onclick={closeLogging}>Vazgeç</button>
    {/if}
  </div>
  <button type="button" class="icon shut" aria-label="Vazgeç, {title}" title="Vazgeç" onclick={closeLogging}><Icon name="x" /></button>
</form>
