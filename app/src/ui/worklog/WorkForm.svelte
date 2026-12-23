<script lang="ts">
  // Günlük satırının formu. Yeni çalışma tek satırda eklenir, var olanın bütün alanları açılır. Adı yeterlidir, görev ya da GitLab işi üretmez.
  import { onMount, tick, untrack } from 'svelte';
  import { FIRST_DAY, type Merge } from '../../core/commands.ts';
  import { addDays, dayAt, fmtDay, fmtFar, isDay, type Day } from '../../core/dates.ts';
  import { activeProjects, byPos, type Id, type Task, type WorkEntry, type WorkLink } from '../../core/model.ts';
  import { markNote, markOf, readSpan, shortSpan } from '../../core/work.ts';
  import { a, nameOf } from '../lib/app.svelte.ts';
  import { ISSUE_HELP, issueName, issueOptions, readIssue } from '../lib/options.ts';
  import Icon from '../parts/Icon.svelte';
  import MarkBox from './MarkBox.svelte';
  let { day, entry, onclose }: { day: Day; entry?: WorkEntry; onclose: () => void } = $props();

  const id = $props.id();
  // Form her açılışta yeniden kurulur, başlangıç değerleri bir kez okunur.
  const first = untrack(() => entry), onDay = untrack(() => day);
  /** Silinen projenin adı satırda durur, başka proje seçilmedikçe de korunur. */
  const GONE = 'silinen', gone = first?.projectId ? null : first?.projectName, ownProject = gone ? GONE : (first?.projectId ?? null);
  const blank = () => ({ title: '', span: '', day: onDay, projectId: null as Id | null, taskId: null as Id | null, link: null as WorkLink | null, issue: null as string | null, note: '' });
  let f = $state.raw(first
    ? { ...blank(), title: first.title, span: first.minutes === null ? '' : shortSpan(first.minutes), projectId: ownProject, taskId: first.taskId, link: first.link, note: first.note }
    : blank());
  let more = $state({ task: false, issue: false, note: false });
  /** Kutuya bu formda basıldıysa yeni hâli. Kaydederken yeni süreyle birlikte işaretlenir. */
  let box = $state<boolean | null>(null);
  let warned = $state(false);
  let busy = false;
  let titleInput = $state<HTMLInputElement>(), spanInput = $state<HTMLInputElement>();
  let issueInput = $state<HTMLInputElement>(), dateInput = $state<HTMLInputElement>(), extra = $state<HTMLElement>();

  const set = (change: Partial<typeof f>) => (f = { ...f, ...change });
  const valueOf = (event: Event) => (event.currentTarget as HTMLInputElement | HTMLSelectElement).value;
  const span = $derived(readSpan(f.span));
  /** Alana dokunulmadıysa satırın kendi işi durur. */
  const link = $derived(f.issue === null ? f.link : f.issue.trim() ? readIssue(f.issue) : null);
  const dayProblem = $derived(!isDay(f.day) || f.day < FIRST_DAY ? 'Geçerli bir tarih seç.' : f.day > a.today ? 'Gelecek bir güne çalışma yazılamaz.' : null);
  const problem = $derived(!f.title.trim() ? 'Yapılan işi yaz.' : (span.problem ?? dayProblem ?? (f.issue?.trim() && !link ? ISSUE_HELP : null)));
  /** Bir görevin bir günde tek satırı olur. Varsa ne yapılacağını kullanıcı seçer. */
  const twin = $derived(f.taskId ? Object.values(a.state.workEntries).find((e) => e.taskId === f.taskId && e.day === f.day && e.id !== first?.id) : undefined);
  const reading = $derived(warned && problem ? problem : span.minutes !== null && f.span.trim() !== shortSpan(span.minutes) ? `Süre: ${shortSpan(span.minutes)}` : '');

  const projects = $derived.by(() => {
    const list = activeProjects(a.state), own = a.project(f.projectId);
    return own && !list.includes(own) ? [...list, own] : list;
  });
  /** Açık görevler ve son bir ayda bitenler, projesine göre. Seçili projeninkiler önce gelir. */
  const taskGroups = $derived.by(() => {
    const since = addDays(a.today, -31), listed = (t: Task) => !t.doneAt || dayAt(t.doneAt) > since || t.id === f.taskId;
    const groups = Map.groupBy(Object.values(a.state.tasks).filter(listed).sort((x, y) => Number(!!x.doneAt) - Number(!!y.doneAt) || byPos(x, y)), (t) => t.projectId);
    return [...groups].sort(([x], [y]) => Number(y === f.projectId) - Number(x === f.projectId) || nameOf(x).localeCompare(nameOf(y), 'tr'));
  });
  const linkOf = (t: Task | undefined) => t?.link ?? a.state.sections[t?.sectionId ?? '']?.link ?? null;

  /** Görevin adı, projesi ve işi hazır gelir. Kullanıcının yazdığı alana dokunulmaz. */
  function chooseTask(taskId: Id | null) {
    const t = a.state.tasks[taskId ?? ''], was = a.state.tasks[f.taskId ?? ''];
    const own = <T,>(now: T, from: T, empty: boolean) => empty || (!!was && now === from);
    set({
      taskId,
      ...(t && own(f.title, was?.title, !f.title.trim()) && { title: t.title }),
      ...(t && own(f.projectId, was?.projectId, !f.projectId) && { projectId: t.projectId }),
      ...(t && f.issue === null && own(f.link?.url, linkOf(was)?.url, !f.link) && { link: linkOf(t) }),
    });
  }
  async function reveal(what: keyof typeof more) {
    more[what] = true;
    await tick();
    extra?.querySelector<HTMLElement>(`[data-field=${what}]`)?.focus();
  }

  async function save(event: SubmitEvent | null, merge?: Merge) {
    event?.preventDefault();
    if (busy) return;
    if (problem) {
      warned = true;
      return (!f.title.trim() ? titleInput : span.problem ? spanInput : dayProblem ? dateInput : issueInput)?.focus();
    }
    if (twin && !merge) return;
    busy = true;
    const { title, projectId, taskId, note } = f, { minutes } = span;
    // Düzenlerken yalnız değişen alanlar gider: silinen projenin adı gibi eski bilgiler durur.
    const r = await a.run(first
      ? {
          type: 'work.edit', id: first.id, merge, ...(title.trim() !== first.title && { title }), ...(minutes !== first.minutes && { minutes }), ...(f.day !== first.day && { day: f.day }),
          ...(projectId !== ownProject && { projectId }), ...(taskId !== first.taskId && { taskId }), ...(note.trim() !== first.note && { note }),
          ...(link?.url !== first.link?.url && { link }), ...(box !== null && { marked: box }),
        }
      : { type: 'work.add', day: f.day, title, minutes, projectId, taskId, link, note, merge });
    busy = false;
    if (!r) return;
    if (first) return onclose();
    // Sıradaki iş için açık kalır.
    f = blank();
    warned = false;
    more = { task: false, issue: false, note: false };
    await tick();
    // Kaydedilirken Esc’e basıldıysa form kapanmıştır.
    spanInput?.focus();
    spanInput?.scrollIntoView({ block: 'nearest' });
  }
  /** Süre harfle başlamaz: süreyi atlayıp doğrudan işin adını yazan ya da yapıştıran, adı yazmış olur. */
  function skip(event: InputEvent) {
    if (f.span || f.title || !/^\s*\p{L}/u.test(event.data ?? '')) return;
    event.preventDefault();
    set({ title: event.data! });
    titleInput!.focus();
  }
  const remove = async () => void ((await a.run({ type: 'work.remove', id: first!.id })) && onclose());
  onMount(() => {
    // Yeni çalışma soldan başlayarak yazılır: süre, Tab, ad. Var olanın adına basılmıştır, imleç oradadır.
    const start = (first ? titleInput : spanInput)!;
    start.focus({ preventScroll: true });
    start.form!.scrollIntoView({ block: 'nearest' });
  });
</script>

{#snippet project()}
  <select class="field" aria-label="Proje" value={f.projectId ?? ''} onchange={(e) => set({ projectId: valueOf(e) || null })}>
    <option value="">Projesiz</option>
    {#if gone}<option value={GONE}>{gone} (silindi)</option>{/if}
    {#each projects as p (p.id)}<option value={p.id}>{p.name}</option>{/each}
  </select>
{/snippet}
{#snippet task()}
  <label>
    <span>Görev <span class="optional">isteğe bağlı</span></span>
    <select class="field" data-field="task" value={f.taskId ?? ''} onchange={(e) => chooseTask(valueOf(e) || null)}>
      <option value="">Göreve bağlı değil</option>
      {#each taskGroups as [projectId, tasks] (projectId)}
        <optgroup label={nameOf(projectId)}>{#each tasks as t (t.id)}<option value={t.id}>{t.title}{t.doneAt ? ' · bitti' : ''}</option>{/each}</optgroup>
      {/each}
    </select>
  </label>
{/snippet}
{#snippet issue()}
  <label>
    <span>GitLab işi <span class="optional">isteğe bağlı</span></span>
    <span class="field iconfield">
      <Icon name="git" />
      <input
        bind:this={issueInput} data-field="issue" autocomplete="off" list="işler-{id}" placeholder="#31 ya da adresi" value={f.issue ?? (f.link ? issueName(f.link) : '')}
        oninput={(e) => set({ issue: valueOf(e) })}>
      {#if f.issue?.trim() || (f.issue === null && f.link)}
        <button type="button" class="icon" aria-label="GitLab bağını kaldır" title="Bağı kaldır, kayıt durur" onclick={() => { set({ issue: '' }); issueInput?.focus(); }}><Icon name="x" /></button>
      {/if}
    </span>
    <datalist id="işler-{id}">{#each issueOptions(true) as value (value)}<option {value}></option>{/each}</datalist>
  </label>
{/snippet}
{#snippet note()}
  <label class="wider">
    <span>Çalışma notu <span class="optional">isteğe bağlı</span></span>
    <input class="field" data-field="note" maxlength="500" autocomplete="off" value={f.note} oninput={(e) => set({ note: valueOf(e) })}>
  </label>
{/snippet}
{#snippet conflict(e: WorkEntry)}
  <div class="twin" role="alert">
    <p>
      Bu görevin {fmtFar(e.day, a.today)} günü için {e.minutes === null ? 'süresiz' : `${shortSpan(e.minutes)} süreli`} kaydı var.
      {#if span.minutes === null}Süreyi yazarsan o kaydı değiştirebilirsin.{/if}
    </p>
    {#if span.minutes !== null && !problem}
      <div class="row wrap">
        {#if e.minutes !== null}<button type="button" class="solid" onclick={() => save(null, 'add')}>Topla, {shortSpan(e.minutes + span.minutes)} olsun</button>{/if}
        <button type="button" class="ghost" onclick={() => save(null, 'replace')}>{shortSpan(span.minutes)} olarak değiştir</button>
      </div>
    {/if}
  </div>
{/snippet}

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<form
  class={first ? 'inlay workform' : 'workadd'} novalidate aria-label={first ? `Çalışmayı düzenle, ${first.title}` : `Çalışma ekle, ${fmtDay(onDay)}`} onsubmit={(e) => save(e)}
  onkeydown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); onclose(); } }}>
  {#if first}
    <div class="pair"><h3>Çalışmayı düzenle</h3><button type="button" class="icon" aria-label="Kapat" onclick={onclose}><Icon name="x" /></button></div>
    <div class="formrow">
      <label class="short">Süre<input bind:this={spanInput} class="field" autocomplete="off" maxlength="24" placeholder="Süre gir" value={f.span} oninput={(e) => set({ span: valueOf(e) })}></label>
      <label class="wider">Yapılan iş<input bind:this={titleInput} class="field" maxlength="200" autocomplete="off" value={f.title} oninput={(e) => set({ title: valueOf(e) })}></label>
      <label class="short">Çalışma tarihi<input bind:this={dateInput} class="field" type="date" min={FIRST_DAY} max={a.today} value={f.day} oninput={(e) => set({ day: valueOf(e) })}></label>
    </div>
    <div class="formrow"><label>Proje{@render project()}</label>{@render task()}{@render issue()}</div>
    <div class="formrow">{@render note()}</div>
    {#if twin}{@render conflict(twin)}{/if}
    <div class="pair wrap workfoot">
      <div class="row markrow">
        <MarkBox mark={box === null ? markOf(first) : box ? 'done' : 'open'} label="GitLab’a girdim, {first.title}" onclick={() => (box = !(box ?? markOf(first) === 'done'))} />
        <span class="small">{box === null && markNote(first) ? markNote(first) : 'GitLab’a girdim'}</span>
      </div>
      <span class={['small reading', { warn: warned && problem }]} role="status">{reading}</span>
      <div class="row">
        <button type="button" class="icon" aria-label="Kaydı sil, {first.title}" title="Kaydı sil, görev ve GitLab işi durur" onclick={remove}><Icon name="trash" /></button>
        <button type="button" class="flat" onclick={onclose}>Vazgeç</button>
        <button type="submit" class="solid" disabled={!!twin}>Kaydet</button>
      </div>
    </div>
  {:else}
    <div class="addrow">
      <input
        bind:this={spanInput} class="field" autocomplete="off" maxlength="24" aria-label="Süre" placeholder="Süre" title="2, 2,5, 1:25, 45 dk ya da 3 sa 15 dk"
        value={f.span} oninput={(e) => set({ span: valueOf(e) })} onbeforeinput={skip}>
      <input bind:this={titleInput} class="field" maxlength="200" autocomplete="off" aria-label="Yapılan iş" placeholder="Ne yaptın?" value={f.title} oninput={(e) => set({ title: valueOf(e) })}>
      <div class="row">
        {@render project()}
        <button type="submit" class="solid" disabled={!!twin}>Ekle</button>
        <button type="button" class="icon" aria-label="Vazgeç" title="Vazgeç" onclick={onclose}><Icon name="x" /></button>
      </div>
    </div>
    {#if more.task || more.issue || more.note}
      <div class="formrow" bind:this={extra}>{#if more.task}{@render task()}{/if}{#if more.issue}{@render issue()}{/if}{#if more.note}{@render note()}{/if}</div>
    {/if}
    {#if twin}{@render conflict(twin)}{/if}
    <div class="row wrap addmore">
      {#if !more.task}<button type="button" class="link" onclick={() => reveal('task')}><Icon name="target" />Görevden seç</button>{/if}
      {#if !more.issue}<button type="button" class="link" onclick={() => reveal('issue')}><Icon name="git" />GitLab işi</button>{/if}
      {#if !more.note}<button type="button" class="link" onclick={() => reveal('note')}><Icon name="list" />Not</button>{/if}
      <span class={['small reading', { warn: warned && problem }]} role="status">{reading}</span>
    </div>
  {/if}
</form>
