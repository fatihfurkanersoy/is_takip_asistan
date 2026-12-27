<script lang="ts">
  // Satırın altında açılan süre formu: görevi bitirirken ya da yalnız süresini yazarken. Planım, Odak ve proje satırları paylaşır.
  import { onMount, tick, untrack } from 'svelte';
  import { FIRST_DAY } from '../../core/commands.ts';
  import { addDays, dayName, fmtFar, isDay, SUNDAY, weekday, type Day } from '../../core/dates.ts';
  import { issueOf } from '../../core/gitlab.ts';
  import { isAskable, type PoolIssue } from '../../core/match.ts';
  import type { Id, WorkLink } from '../../core/model.ts';
  import { fieldSpan, readSpan, shortSpan } from '../../core/work.ts';
  import { Adviser, aiOn, hasProject, hush, isHushed, settle } from '../lib/advice.svelte.ts';
  import { a } from '../lib/app.svelte.ts';
  import { changeDay, closeLogging, recordOf } from '../lib/logging.ts';
  import DayLog from './DayLog.svelte';
  import Found from './Found.svelte';
  import Icon from './Icon.svelte';
  import Tip from './Tip.svelte';
  let { title, ondone }: {
    title: string;
    /** Görev bitince. */
    ondone?: () => void;
  } = $props();

  // Form her açılışta yeniden kurulur. Kapanırken de kendi kaydını okur.
  const log = untrack(() => a.logging!);
  const OTHER = 'başka', LISTED = 10;
  let form: HTMLFormElement, input: HTMLInputElement;
  let dateInput = $state<HTMLInputElement>();
  /** “Başka tarih…” seçilince tarih alanında yazan. */
  let typed = $state<string | null>(null);
  let draft = untrack(() => (recordOf(log) ? '' : log.span));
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
  const reading = $derived(readSpan(log.span));
  const dayProblem = $derived(
    (typed ?? log.day) > a.today ? 'Gelecek bir güne çalışma yazılamaz.' : typed !== null && (!isDay(typed) || typed < FIRST_DAY) ? 'Geçerli bir tarih seç.' : null);
  const problem = $derived(dayProblem ?? reading.problem);
  const span = (n: number | null) => (n === null ? 'süresiz' : shortSpan(n));
  const outcome = $derived(
    there
      ? `Mevcut kayıt güncellenecek · ${there.minutes === reading.minutes ? span(there.minutes) : `${span(there.minutes)} → ${span(reading.minutes)}`}`
      : reading.minutes === null ? 'Çalışma günlüğüne süresiz eklenecek' : 'Çalışma günlüğüne eklenecek');

  // Görevin de başlığının da GitLab işi yoksa hangi iş olduğu bir kez aranır. Öneri kaydı bekletmez, bağlanan iş yalnız günlük satırına yazılır.
  const task = untrack(() => (log.from ? undefined : a.state.tasks[log.id]));
  const adviser = new Adviser();
  let picked = $state.raw<{ id: Id; link: WorkLink } | null>(null), listing = $state(false);
  const loose = $derived(!!task && !issueOf(task, a.state.sections) && !there?.link);
  const advice = $derived(loose && !picked ? adviser.advice : null), link = $derived(loose ? (picked?.link ?? null) : null);
  $effect(() => {
    void adviser.ground;
    if (untrack(() => loose) && a.settings.ai.typing && (aiOn() || hasProject()) && isAskable(task!.title) && !isHushed(task!.title)) {
      void adviser.ask({ place: 'finish', text: task!.title, projectId: task!.projectId, want: 'issue', asked: false });
    }
    return () => adviser.drop(true);
  });
  function pick(issue: PoolIssue) {
    picked = { id: advice!.id, link: issue.link };
    listing = false;
    input.focus({ preventScroll: true });
  }
  function quiet() {
    if (picked) picked = null;
    else {
      settle(advice!.id, 'skipped');
      hush(task!.title);
      adviser.drop(true);
    }
    listing = false;
    input.focus({ preventScroll: true });
  }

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
    const next = finishes ? nextTick() : undefined, taken = link && picked, r = await work();
    busy = false;
    if (!r) return;
    if (taken) settle(taken.id, 'linked', r.created);
    closeLogging();
    if (!finishes) return;
    next?.focus({ preventScroll: true });
    ondone?.();
  }
  function save(event: SubmitEvent) {
    event.preventDefault();
    if (problem) {
      warned = true;
      return (dayProblem && dateInput ? dateInput : input).focus();
    }
    const { minutes } = reading, { id, from, day, finish } = log;
    void send(() => a.run(from ? { type: 'work.meet', id, from, day, minutes } : { type: finish ? 'work.finish' : 'work.log', id, day, minutes, link }), finish);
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
  /** Alandan çıkınca okunan süre GitLab’daki gibi yazılır: “2” ve “2sa” “2h”, “2h15” “2h 15m” olur. Okunamayan olduğu gibi durur. */
  function tidy() {
    // Form kapanırken de çağrılır. Kapanan formun yazısı değişmez, türetilmiş değerler de yazı değişmeden okunur.
    if (a.logging !== log) return;
    warned = !!problem;
    if (reading.minutes !== null) log.span = fieldSpan(reading.minutes);
  }
  onMount(() => {
    input.focus({ preventScroll: true });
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
  <label class="logspan">
    {there ? 'Günlük toplam süre' : 'Harcanan süre'}
    <input
      bind:this={input} bind:value={log.span} class="field spanfield" autocomplete="off" maxlength="24" placeholder="2h 15m" title="2, 2h 15m, 2sa15dk ya da 45m" onfocus={(e) => e.currentTarget.select()} onblur={tidy}>
  </label>
  <button type="submit" class="solid"><Icon name="check" />{log.finish ? 'Bitir ve kaydet' : 'Süreyi kaydet'}</button>
  <DayLog {log} />
  <div class="logfoot">
    <p class={['small', { warn: warned && problem }]} role="status"><Icon name={warned && problem ? 'bell' : 'book'} /><span>{(warned && problem) || outcome}</span></p>
    <Tip problem={null} {link} {advice} opened={listing} onlink={pick} onunlink={quiet} onfix={() => {}} onreview={() => (listing = !listing)} onhush={quiet} />
    {#if log.finish}
      <button type="button" class="link" title="Günlüğe yazmadan bitir" onclick={only}>Sadece bitir</button>
    {:else}
      <button type="button" class="link" onclick={closeLogging}>Vazgeç</button>
    {/if}
  </div>
  {#if listing && advice}<div class="seekbox" role="group" aria-label="Bulunan işler"><Found issues={advice.near} onpick={pick} /></div>{/if}
  <button type="button" class="icon shut" aria-label="Vazgeç, {title}" title="Vazgeç" onclick={closeLogging}><Icon name="x" /></button>
</form>
