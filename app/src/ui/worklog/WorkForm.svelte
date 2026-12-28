<script lang="ts">
  // Günlük satırının formu. Yeni çalışma tek satırda eklenir, var olanın bütün alanları açılır. Adı yeterlidir, görev ya da GitLab işi üretmez.
  import { onMount, tick, untrack } from 'svelte';
  import { FIRST_DAY, type Merge } from '../../core/commands.ts';
  import { addDays, dayAt, fmtDay, fmtFar, isDay, type Day } from '../../core/dates.ts';
  import { issueOf } from '../../core/gitlab.ts';
  import { isAskable, isMeaningful, normalText, type PoolIssue } from '../../core/match.ts';
  import { activeProjects, byPos, type Id, type Task, type WorkEntry, type WorkLink } from '../../core/model.ts';
  import { clean } from '../../core/text.ts';
  import { joinNotes, markNote, readSpan, shortSpan, WORK_NOTE_MAX } from '../../core/work.ts';
  import { Adviser, aiOn, drafts, hasProject, hush, isHushed, openBlankForm, settle } from '../lib/advice.svelte.ts';
  import { a, nameOf } from '../lib/app.svelte.ts';
  import { api } from '../lib/bridge.ts';
  import { asText, ISSUE_HELP, issueName, issueNamed, readIssue } from '../lib/options.ts';
  import { times } from '../lib/times.svelte.ts';
  import Icon from '../parts/Icon.svelte';
  import IssueSearch from '../parts/IssueSearch.svelte';
  import Tip from '../parts/Tip.svelte';
  import Draft from './Draft.svelte';
  import MarkBox from './MarkBox.svelte';
  let { day, entry, onclose }: { day: Day; entry?: WorkEntry; onclose: () => void } = $props();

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
  let dateInput = $state<HTMLInputElement>(), extra = $state<HTMLElement>(), search = $state<IssueSearch>(), bothInput = $state<HTMLTextAreaElement>();

  const set = (change: Partial<typeof f>) => (f = { ...f, ...change });
  const valueOf = (event: Event) => (event.currentTarget as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement).value;
  const span = $derived(readSpan(f.span));
  /** Alana dokunulmadıysa satırın kendi işi durur. */
  const link = $derived(f.issue === null ? f.link : f.issue.trim() ? readIssue(f.issue) : null);
  /** Bağlı işin alanda görünen adı. Okunmuş işlerden gelir, bilinmiyorsa yalnız numarası yazar. */
  let known = $state.raw<PoolIssue | null>(null);
  const shown = $derived(!f.link ? '' : known?.title && known.link.url === f.link.url ? asText(known) : issueName(f.link));
  /** Kutunun kaydederken yapacağı iş: bağlı projenin işinde süre kaydedince gönderilir. Süresi GitLab’da duran satırın kutusu yalnız satırdadır. */
  const own = $derived(!first || times.unsent([first], link).length ? 'open' : times.markOf(first));
  const sends = $derived(!!first && own === 'open' && times.sends(link)), loose = $derived(!!first && times.isLoose({ ...first, link })), boxed = $derived(!first?.source?.ids.length);
  const dayProblem = $derived(!isDay(f.day) || f.day < FIRST_DAY ? 'Geçerli bir tarih seç.' : f.day > a.today ? 'Gelecek bir güne çalışma yazılamaz.' : null);
  const problem = $derived(!f.title.trim() ? 'Yapılan işi yaz.' : (span.problem ?? dayProblem ?? (f.issue?.trim() && !link ? (first ? ISSUE_HELP : 'Listeden bir iş seç ya da numarasını yaz, örneğin #31.') : null)));
  /** Bir görevin bir günde tek satırı olur. Varsa ne yapılacağını kullanıcı seçer. */
  const twin = $derived(f.taskId ? Object.values(a.state.workEntries).find((e) => e.taskId === f.taskId && e.day === f.day && e.id !== first?.id) : undefined);
  /** Birleşince sığmayan iki notu kullanıcı tek alanda kısaltır. Alan kendiliğinden açılmaz, yazılanın yerini değiştirmesin. Notlardan biri değişirse baştan başlanır. */
  let pair = $state.raw({ from: '', text: '' });
  const both = $derived(twin ? joinNotes(twin.note, f.note) : ''), joined = $derived(both && pair.from === both ? pair.text : null);
  const over = $derived(Math.max(0, clean(joined ?? both).length - WORK_NOTE_MAX));
  /** Günü değişen satırın GitLab’daki kaydı yerinde kalır. Kaydettikten sonra ne yapılacağı satırdan seçilir. */
  const stays = $derived(first && !boxed && !dayProblem && f.day !== first.day ? `GitLab’daki ${shortSpan(first.source!.pool?.total ?? first.source!.minutes)} ${fmtFar(first.day, a.today)} gününde kalır.` : null);
  const reading = $derived(warned && problem ? problem : span.minutes !== null && f.span.trim() !== shortSpan(span.minutes) ? `Süre: ${shortSpan(span.minutes)}` : '');
  /** Yanlış süre, yazarken değil alandan çıkınca söylenir. */
  let left = $state(false);
  const askew = $derived(!!span.problem && (left || warned));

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
  const linkOf = (t: Task | undefined) => issueOf(t, a.state.sections);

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
    if (what === 'issue') search?.focus();
    else extra?.querySelector<HTMLElement>(`[data-field=${what}]`)?.focus();
  }
  async function joinBoth() {
    pair = { from: both, text: both };
    await tick();
    bothInput?.focus();
  }
  /** Alanı açar, boşsa kapatır. Dolu alan kapanmaz: içindeki de kaydedilecektir. */
  function toggle(what: keyof typeof more) {
    const filled = { task: !!f.taskId, issue: !!f.issue, note: !!f.note.trim() }[what];
    if (more[what] && !filled) more[what] = false;
    else void reveal(what);
  }

  // Yeni çalışmanın önerisi. Yalnız yazılan metin değişince sorulur: süre, proje, görev seçimi ve odak istek başlatmaz.
  // Yapay zekâ bağlı değilken okunmuş GitLab işlerinden bulunanlar önerilir.
  const adviser = new Adviser();
  const live = $derived(!first && a.settings.ai.typing && (aiOn() || hasProject()));
  /** Son değerlendirilen metin. Aynısına dönmeden yinelenen giriş yeniden sorulmaz. */
  let asked = '';
  /** “İncele” ile açılan yeni iş taslağı ve elle aramada gösterilecek yakın işler. */
  let drafting = $state(false), near = $state.raw<PoolIssue[]>([]);
  /** Bağın nereden geldiği: önerinin kimliği, elle seçildiyse null. Görevden geldiyse boştur. */
  let origin: { id: Id | null } | null = null;
  let fix: Id | null = null;

  /** `composing`: harf birleştirme bitmedi, metin henüz kullanıcının yazdığı değildir. */
  function write(title: string, composing = false) {
    set({ title });
    if (composing) {
      asked = '';
      return adviser.drop();
    }
    const now = normalText(title), question = { place: 'add', text: title, projectId: f.projectId, want: 'issue', asked: false } as const;
    if (now === asked) {
      if (/\s$/.test(title)) adviser.hold(question);
      return;
    }
    asked = now;
    drafting = false;
    near = [];
    if (live && !link && isAskable(title) && !isHushed(title)) void adviser.ask(question);
    else adviser.drop();
  }
  /** İş taslakta seçilir, kayda “Ekle” ile geçer. */
  function choose(to: WorkLink) {
    const { advice } = adviser, offered = advice && [...(advice.issue ? [advice.issue] : []), ...advice.near].some((i) => i.link.url === to.url);
    origin = { id: offered ? advice.id : null };
    set({ link: to, issue: null });
    more.issue = drafting = false;
    adviser.drop(true);
    titleInput!.focus({ preventScroll: true });
  }
  /** Kaydedilmiş satırın formunda seçilen iş. Alan da imleç de yerinde kalır. */
  function keep(i: PoolIssue) {
    known = i;
    set({ link: i.link, issue: null });
  }
  function linkTyped() {
    if (link && f.issue) return choose(link);
    warned = !!f.issue;
    search?.focus();
  }
  /** Kaldırılan ya da kapatılan öneri aynı metinde yeniden gelmez. */
  function quiet() {
    if (adviser.advice) settle(adviser.advice.id, 'skipped');
    hush(f.title);
    set({ link: null });
    origin = null;
    drafting = false;
    adviser.drop(true);
    titleInput!.focus({ preventScroll: true });
  }
  function applyFix(title: string) {
    fix = adviser.advice!.id;
    asked = normalText(title);
    set({ title });
    adviser.drop();
    titleInput!.focus({ preventScroll: true });
  }
  function review() {
    const found = adviser.advice!.near;
    if (!found.length) return void (drafting = !drafting);
    if (more.issue && near === found && !f.issue) return void (more.issue = false);
    near = found;
    void reveal('issue');
  }
  /** Yazılan çalışma için yeni iş taslağı. Hazırlanamayacaksa boş form açılır. */
  async function newIssue() {
    if (!drafts() || !isMeaningful(f.title)) return openBlankForm();
    more.issue = false;
    asked = normalText(f.title);
    drafting = true;
    await adviser.ask({ place: 'add', text: f.title, projectId: f.projectId, want: 'draft', asked: true });
  }
  // Yapay zekâ kapanınca, bağlantı ya da proje değişince ve form kapanınca bekleyen de ekrandaki de düşer.
  $effect(() => {
    void adviser.ground;
    return () => { asked = ''; adviser.drop(true); };
  });

  async function save(event: SubmitEvent | null, merge?: Merge) {
    event?.preventDefault();
    if (busy) return;
    // İşin adını yazıp listeden seçmeden kaydeden de o işi demek istemiştir.
    if (f.issue?.trim() && !link) {
      const typed = f.issue, same = await issueNamed(typed);
      if (same && f.issue === typed) keep(same);
    }
    if (problem) {
      warned = true;
      return (!f.title.trim() ? titleInput : span.problem ? spanInput : dayProblem ? dateInput : search)?.focus();
    }
    if (twin && !merge) return;
    busy = true;
    const ticked = !box ? null : sends ? 'send' : loose ? 'loose' : null, to = link;
    const { title, projectId, taskId, note } = f, { minutes } = span, mergedNote = joined ?? undefined;
    // Düzenlerken yalnız değişen alanlar gider: silinen projenin adı gibi eski bilgiler durur.
    const r = await a.run(first
      ? {
          type: 'work.edit', id: first.id, merge, mergedNote, ...(title.trim() !== first.title && { title }), ...(minutes !== first.minutes && { minutes }), ...(f.day !== first.day && { day: f.day }),
          ...(projectId !== ownProject && { projectId }), ...(taskId !== first.taskId && { taskId }), ...(note.trim() !== first.note && { note }),
          ...(link?.url !== first.link?.url && { link }), ...(!sends ? box !== null && { marked: box } : first.markedAt !== null && { marked: false }),
        }
      : { type: 'work.add', day: f.day, title, minutes, projectId, taskId, link, note, merge, mergedNote });
    busy = false;
    if (!r) return;
    if (first) {
      onclose();
      if (ticked === 'send') await times.send(r.created ?? first.id);
      if (ticked === 'loose') times.warnLoose(to, title.trim());
      return;
    }
    const by = f.issue ? { id: null } : origin;
    if (link && by) settle(by.id, 'linked', r.created);
    if (fix) settle(fix, 'applied', r.created);
    // Sıradaki iş için açık kalır. Gelmemiş yanıt yeni satıra taşınmaz.
    adviser.drop();
    f = blank();
    warned = left = drafting = false;
    more = { task: false, issue: false, note: false };
    [asked, origin, fix, near] = ['', null, null, []];
    await tick();
    // Kaydedilirken Esc’e basıldıysa form kapanmıştır.
    spanInput?.focus();
    spanInput?.scrollIntoView({ block: 'nearest' });
  }
  /** Süre harfle başlamaz: süreyi atlayıp doğrudan işin adını yazan ya da yapıştıran, adı yazmış olur. */
  function skip(event: InputEvent) {
    if (f.span || f.title || !/^\s*\p{L}/u.test(event.data ?? '')) return;
    event.preventDefault();
    write(event.data!);
    titleInput!.focus();
  }
  const remove = async () => void ((await times.remove(first!)) && onclose());
  onMount(() => {
    if (first?.link) void api.findIssues(first.link.url, 'local').then(({ issues }) => { known ??= issues.find((i) => i.link.url === first.link!.url) ?? null; }, () => {});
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
  <div class="searchcell">
    <span>GitLab işi <span class="optional">isteğe bağlı</span></span>
    <IssueSearch
      bind:this={search} bind:text={() => f.issue ?? shown, (v) => set({ issue: v })} chosen={f.issue === null && !!f.link} label="GitLab işi" placeholder="Adıyla ara, #31 ya da adresi" floating
      onpick={(i) => { keep(i); search?.focus(true); }} />
  </div>
{/snippet}
{#snippet note()}
  <label class="wider">
    {#if joined !== null}
      <span>İki kaydın notu <span class="optional">en çok {WORK_NOTE_MAX} harf</span></span>
      <textarea bind:this={bothInput} class="field" value={joined} oninput={(e) => (pair = { from: both, text: valueOf(e) })}></textarea>
    {:else}
      <span>Çalışma notu <span class="optional">isteğe bağlı</span></span>
      <input class="field" data-field="note" maxlength={WORK_NOTE_MAX} autocomplete="off" value={f.note} oninput={(e) => set({ note: valueOf(e) })}>
    {/if}
  </label>
{/snippet}
{#snippet conflict(e: WorkEntry)}
  <div class="twin" role="alert">
    <p>
      Bu görevin {fmtFar(e.day, a.today)} günü için {e.minutes === null ? 'süresiz' : `${shortSpan(e.minutes)} süreli`} kaydı var.
      {#if span.minutes === null}Süreyi yazarsan o kaydı değiştirebilirsin.{/if}
      {#if over}{joined === null ? 'Birleşince iki not sığmıyor.' : `Notu ${over} harf daha kısalt.`}{/if}
    </p>
    {#if over && joined === null}
      <div class="row"><button type="button" class="ghost" onclick={joinBoth}>Notları birlikte düzenle</button></div>
    {:else if span.minutes !== null && !problem && !over}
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
  onkeydown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); onclose(); } }}
  onfocusout={(e) => { if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget as Node)) adviser.cancel(false); }}>
  {#if first}
    <div class="pair"><h3>Çalışmayı düzenle</h3><button type="button" class="icon" aria-label="Kapat" onclick={onclose}><Icon name="x" /></button></div>
    <div class="formrow">
      {#if boxed}
        <div class="markcell">
          <span aria-hidden="true">{sends ? 'Gönder' : 'GitLab'}</span>
          <MarkBox mark={box === null ? own : box ? 'hand' : 'open'} {sends} {loose} label="{sends ? 'Kaydedince GitLab’a gönder' : loose ? 'GitLab’a bağlı değil' : 'GitLab’a girdim'}, {first.title}" onclick={() => (box = !(box ?? own === 'hand'))} />
        </div>
      {/if}
      <label class="short">Süre<input bind:this={spanInput} class="field" autocomplete="off" maxlength="24" placeholder="Süre gir" value={f.span} oninput={(e) => set({ span: valueOf(e) })}></label>
      <label class="wider">Yapılan iş<input bind:this={titleInput} class="field" maxlength="200" autocomplete="off" value={f.title} oninput={(e) => set({ title: valueOf(e) })}></label>
      <label class="short">Çalışma tarihi<input bind:this={dateInput} class="field" type="date" min={FIRST_DAY} max={a.today} value={f.day} oninput={(e) => set({ day: valueOf(e) })}></label>
    </div>
    <div class="formrow"><label>Proje{@render project()}</label>{@render task()}{@render issue()}</div>
    <div class="formrow">{@render note()}</div>
    {#if stays}<p class="small muted" role="status">{stays} Kaydettikten sonra oradan da taşıyabilirsin.</p>{/if}
    {#if twin}{@render conflict(twin)}{/if}
    <div class="pair wrap workfoot">
      {#if box === null && !loose && !sends && markNote(first)}<p class="marknote"><Icon name="repeat" /><span>{markNote(first)}</span></p>{/if}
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
        bind:this={spanInput} class="field addspan" autocomplete="off" maxlength="24" aria-label="Süre" placeholder="Süre" title="2, 2h 15m, 2sa15dk, 1:25 ya da 45m"
        aria-invalid={askew} value={f.span} oninput={(e) => { left = false; set({ span: valueOf(e) }); }} onblur={() => (left = true)} onbeforeinput={skip}>
      <input
        bind:this={titleInput} class="field" maxlength="200" autocomplete="off" aria-label="Yapılan iş" placeholder="Ne yaptın?" value={f.title}
        oninput={(e) => write(valueOf(e), (e as unknown as InputEvent).isComposing)} oncompositionend={(e) => write(valueOf(e))}>
      <div class="row">
        {@render project()}
        <button type="submit" class="solid" disabled={!!twin}>Ekle</button>
        <button type="button" class="icon" aria-label="Vazgeç" title="Vazgeç" onclick={onclose}><Icon name="x" /></button>
      </div>
    </div>
    <div class={['addband', { live }]}>
      <span class={['spanread', { warn: askew }]} role="status" title={askew ? span.problem : undefined}>{askew ? 'Süreyi kontrol et' : span.minutes === null ? '' : shortSpan(span.minutes)}</span>
      <Tip
        problem={warned ? problem : null} link={f.issue ? null : f.link} advice={link ? null : adviser.advice} opened={drafting || (more.issue && near.length > 0)}
        onlink={(i) => choose(i.link)} onunlink={quiet} onfix={applyFix} onreview={review} onhush={quiet} />
      <div class="row bandlinks">
        <button type="button" class="link" aria-expanded={more.task} onclick={() => toggle('task')}><Icon name="target" />Görevden seç</button>
        <button type="button" class="link" aria-expanded={more.issue} onclick={() => { near = []; toggle('issue'); }}><Icon name="git" />GitLab işi</button>
        <button type="button" class="link" aria-expanded={more.note} onclick={() => toggle('note')}><Icon name="list" />Not</button>
      </div>
    </div>
    {#if drafting && adviser.busy && !adviser.advice}<p class="small muted" role="status">Yeni issue hazırlanıyor…</p>{/if}
    {#if drafting && adviser.advice?.draft}
      <Draft {adviser} place="add" text={f.title} projectId={f.projectId} onlink={(i) => choose(i.link)} onclose={() => { drafting = false; titleInput?.focus({ preventScroll: true }); }} />
    {/if}
    {#if more.issue}
      <div class="issuerow">
        <IssueSearch bind:this={search} bind:text={() => f.issue ?? '', (v) => set({ issue: v.trim() ? v : null })} label="GitLab işi" placeholder="GitLab işi · #142 ya da bağlantı" floating {near} onpick={(i) => choose(i.link)} />
        <button type="button" class="ghost" onclick={linkTyped}>Bağla</button>
        {#if hasProject()}<button type="button" class="link" onclick={newIssue}>Yeni issue aç{#if !drafts()}<Icon name="out" />{/if}</button>{/if}
      </div>
    {/if}
    {#if more.task || more.note}<div class="formrow" bind:this={extra}>{#if more.task}{@render task()}{/if}{#if more.note}{@render note()}{/if}</div>{/if}
    {#if twin}{@render conflict(twin)}{/if}
  {/if}
</form>
