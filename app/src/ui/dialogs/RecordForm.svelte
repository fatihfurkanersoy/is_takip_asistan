<script lang="ts">
  // Görev, toplantı ve bekleyen için tek form: Hızlı ekle ve Düzenle.
  // Yazılan cümle anlaşıldıkça alanlar kendiliğinden dolar. Elle değiştirilen ya da boşaltılan alana bir daha dokunulmaz.
  // Yeni görevde tek tarih vardır, son gün. Haftalık listedeki yerini plan.ts belirler.
  import { flushSync, onMount, tick, untrack } from 'svelte';
  import { placesOf } from '../../core/calendar.ts';
  import { addDays, clock, dayAt, dayName, fmtDay, fmtRange, parseClock, weekOf, type Day } from '../../core/dates.ts';
  import { sameIssue } from '../../core/gitlab.ts';
  import { isAskable, isMeaningful, normalText, type PoolIssue } from '../../core/match.ts';
  import { activeProjects, allSteps, type Id, type IssueLink, type Repeat, type WorkLink } from '../../core/model.ts';
  import { planned, slotOf, withDue } from '../../core/plan.ts';
  import { parseQuick, type Mark } from '../../core/quick.ts';
  import type { RunResult } from '../../core/protocol.ts';
  import { Adviser, aiOn, hasProject, hush, isHushed, settle, whyOf } from '../lib/advice.svelte.ts';
  import { a, colorOf, type Dialog, type Kind } from '../lib/app.svelte.ts';
  import { api } from '../lib/bridge.ts';
  import { headingsOf } from '../lib/menus.ts';
  import { asText, ISSUE_HELP, issueName, issueNamed, offerOf, readIssue, REPEATS, spans } from '../lib/options.ts';
  import Found from '../parts/Found.svelte';
  import Icon from '../parts/Icon.svelte';
  import IssueSearch from '../parts/IssueSearch.svelte';
  import Tip from '../parts/Tip.svelte';

  let { dialog, onclose, onadded }: {
    dialog: Extract<Dialog, { type: 'add' | 'edit' }>; onclose: () => void;
    /** Ana pencere dışında kullanılırsa kayıttan sonra ne olacağını belirler. */
    onadded?: (kind: Kind, result: RunResult) => void;
  } = $props();

  const KINDS = ([['task', 'Görev'], ['meeting', 'Toplantı'], ['wait', 'Bekleyen']] as const).filter(([id]) => id !== 'wait' || a.settings.waits);
  const EDITS = { task: 'Görevi düzenle', meeting: 'Toplantıyı düzenle', wait: 'Bekleyeni düzenle' };
  const HINTS = { task: 'Ne yapacaksın?', meeting: 'Haftalık durum yarın 14:00 @Toplantı odası', wait: 'Ne bekliyorsun?' };
  // Panel her açılışta yeniden kurulur, bu yüzden başlangıç değerleri bir kez okunur.
  const { type, kind: startKind } = untrack(() => dialog);
  const editing = type === 'edit';
  const first = untrack(start), preset = untrack(() => (dialog.type === 'add' ? dialog.preset : {}));

  interface Fields {
    projectId: Id | null; sectionId: Id | null; plan: string; due: Day | ''; day: Day; time: string; duration: number;
    place: string; repeat: Repeat | ''; until: Day | ''; since: Day; newSection: string;
  }
  /** Başlık listesindeki “Yeni başlık…” maddesi. */
  const NEW = 'yeni';
  const ask = dialogAsk();
  let input: HTMLInputElement;
  let headingInput = $state<HTMLInputElement>(), issueInput = $state<IssueSearch>(), dueInput = $state<HTMLInputElement>();
  let shade = $state<HTMLElement>();
  let text = $state(first.title);
  let chosenKind = $state<Kind | null>(null);
  /** Kullanıcının elle değiştirdiği alanlar. */
  let own = $state<Partial<Fields>>(ask === 'heading' ? { sectionId: NEW } : {});
  let more = $state({ due: !!first.fields.due, repeat: !!first.fields.repeat, issue: ask === 'issue' });
  /** Elle yazılan GitLab işi. Dokunulmadıysa cümledeki ya da görevin kendi işi geçerlidir. */
  let issueText = $state<string | null>(null);
  /** Alanda aranan bir metin var, seçilmiş işin adı değil. */
  let searching = $state(false);
  let pickDay = $state(false);
  let busy = false;

  const projects = $derived(activeProjects(a.state));
  const places = $derived(placesOf(a.state));
  const quick = $derived.by(() => {
    if (editing) return null;
    // Tür elle seçildiyse ya da form toplantı diye açıldıysa saat yazılmadan da konum aranır.
    const meeting = chosenKind ? chosenKind === 'meeting' : startKind === 'meeting' || undefined;
    return parseQuick(text, { today: a.today, projects, places, meeting, issue: readIssue });
  });
  const kind = $derived(chosenKind ?? (KINDS.some(([id]) => id === quick?.kind) ? quick!.kind! : startKind));
  const read = $derived.by((): Partial<Fields> => {
    if (!quick) return {};
    const { projectId, day, start: at, duration, place } = quick;
    return { ...(projectId && { projectId }), ...(day && { day }), ...(at !== null && { time: clock(at) }), ...(duration && { duration }), ...(place && { place }) };
  });

  // Hızlı ekle yazarken kendiliğinden dolar, “AI ile doldur” da aynısını basınca yapar (A39). Yalnız var olan bir iş aranır, yeni iş ve yazım düzeltmesi önerilmez.
  // Kesin uyan iş alanı doldurur, emin olunmayan altta öneri olarak durur. Kaydetmek bunların hiçbirini beklemez.
  const adviser = new Adviser();
  /** Düğmeyle istenen arama ya da yakın işlerin listesi açık. */
  let seeking = $state(false), listing = $state(false);
  /** Harf birleştirme sürüyor, metin henüz kullanıcının yazdığı değildir. */
  let composing = $state(false);
  const wanted = $derived(normalText(quick ? quick.title : text)), canSeek = $derived(kind === 'task' && aiOn() && hasProject());
  /** Kullanıcının seçtiği, cümlede yazdığı ya da formu açtığı proje. Bulunan iş başka projeninse alan dolmaz. */
  const chosen = $derived(own.projectId !== undefined ? own.projectId : (read.projectId ?? first.fields.projectId));
  const live = $derived(!editing && kind === 'task' && a.settings.ai.fill && hasProject());
  /** Önerinin dayandığı her şey. Biri değişince önceki istek de sonucu da geçersizdir, yeni metne taşınmaz. */
  const subject = $derived(JSON.stringify([wanted, chosen, issueText, quick?.link?.url, kind, composing, live, adviser.ground]));
  let basis = $state('');
  const advice = $derived(basis === subject ? adviser.advice : null);
  /** Kendiliğinden seçilen iş. */
  const auto = $derived.by(() => {
    const found = advice?.sure && !editing && issueText === null && !quick?.link ? advice.issue : null;
    return found && (!chosen || !found.projectId || found.projectId === chosen) ? { id: advice!.id, issue: found } : null;
  });
  const issue = $derived(issueText !== null ? readIssue(issueText) : (quick?.link ?? (auto ? readIssue(auto.issue.link.url) : first.link)));
  /** Bağlanan iş önerilerdeyse adı, projesi ve adımları oradan gelir. */
  const offer = $derived(editing ? undefined : offerOf(issue));
  /** Elle yazılan ya da cümlede geçen işin bilinenleri. Yalnız bu bilgisayardaki bilgiye bakılır, istek gitmez. */
  let facts = $state.raw<PoolIssue | null>(null);
  const linkedProject = $derived(auto?.issue.projectId ?? offer?.projectId ?? facts?.projectId ?? null);
  /** Son günü değişen görevin planı, kaydedince olacağı gibi yazar. */
  const replanned = $derived.by(() => {
    const t = dialog.type === 'edit' && dialog.kind === 'task' ? a.state.tasks[dialog.id] : undefined;
    return t && own.due !== undefined && (own.due || null) !== t.due ? planOf(planned(withDue(t, own.due || null, a.today), a.today)) : null;
  });
  const f = $derived<Fields>({ ...first.fields, ...(linkedProject && { projectId: linkedProject }), ...(replanned && { plan: replanned }), ...read, ...own });
  /** Yeni görevin son günü ve listedeki yeri. */
  const slot = $derived(slotOf(a.today, { own: own.due, said: quick, day: preset.day, week: preset.week, issueDue: (auto?.issue ?? facts)?.due }));
  const sections = $derived(headingsOf(f.projectId));
  const showDue = $derived(more.due || !!f.due);
  const showIssue = $derived(more.issue || !!issue || a.settings.gitlab.on);
  const series = $derived(editing && dialog.type === 'edit' && !!a.state.meetings[dialog.id]?.repeat);
  const parts = $derived.by(() => {
    const out: { text: string; kind?: Mark['kind'] }[] = [];
    let at = 0;
    for (const m of quick?.marks ?? []) {
      out.push({ text: text.slice(at, m.from) }, { text: text.slice(m.from, m.to), kind: m.kind });
      at = m.to;
    }
    return [...out, { text: text.slice(at) }];
  });
  const plans = $derived.by(() => {
    const name = (v: string) => {
      const day = v.slice(1);
      if (v === 'none') return 'Yalnız projede';
      if (v[0] === 'w') return day === addDays(weekOf(a.today), 7) && day !== weekOf(a.day) ? 'Gelecek hafta · Esnek' : `${fmtRange(day)} · Esnek`;
      return day === a.today ? 'Bugün' : day === addDays(a.today, 1) ? 'Yarın' : `${fmtDay(day)} ${dayName(day)}`;
    };
    const values = ['w' + weekOf(a.day), 'd' + a.day, 'd' + a.today, 'd' + addDays(a.today, 1), 'w' + addDays(weekOf(a.today), 7), 'none', f.plan];
    return [...new Set(values)].map((v) => [v, name(v)] as const);
  });

  function planOf({ day, week }: { day: Day | null; week: Day | null }) {
    return day ? 'd' + day : week ? 'w' + week : 'none';
  }
  function dialogAsk() {
    return dialog.type === 'edit' ? dialog.ask : undefined;
  }
  function start(): { title: string; fields: Fields; link: IssueLink | null } {
    const half = Math.ceil((a.minutes + 10) / 30) * 30;
    const fields: Fields = {
      projectId: null, sectionId: null, plan: '', due: '', day: a.day, time: clock(a.day === a.today && half < 1440 ? half : 600),
      duration: 30, place: '', repeat: '', until: '', since: a.today, newSection: '',
    };
    if (dialog.type === 'add') {
      const { projectId = null, day, start: at, duration, title = '' } = dialog.preset;
      return {
        title, link: null,
        fields: { ...fields, projectId: projectId && a.state.projects[projectId] ? projectId : null, ...(day && { day }), ...(at !== undefined && { time: clock(at) }), ...(duration && { duration }) },
      };
    }
    const { id } = dialog, t = a.state.tasks[id], m = a.state.meetings[id], w = a.state.waits[id];
    if (dialog.kind === 'task' && t) {
      const p = planned(t, a.today);
      return {
        title: t.title, link: t.link,
        fields: { ...fields, projectId: t.projectId, sectionId: t.sectionId, plan: planOf(p), due: t.due ?? '' },
      };
    }
    if (dialog.kind === 'meeting' && m) {
      return {
        title: m.title, link: null,
        fields: {
          ...fields, projectId: m.projectId, day: dialog.day ?? m.day, time: clock(m.start), duration: m.duration, place: m.place ?? '',
          repeat: m.repeat ?? '', until: m.until ?? '',
        },
      };
    }
    return { title: w?.title ?? '', link: null, fields: { ...fields, projectId: w?.projectId ?? null, since: w ? dayAt(w.since) : a.today } };
  }

  const matches = $derived(advice ? [...(advice.issue ? [advice.issue] : []), ...advice.near] : []);
  const question = (asked: boolean, text = wanted) => ({ place: 'quick', text, projectId: chosen, want: 'issue', asked }) as const;
  /** Öneriden seçilen iş. Görev o işle kaydedilirse bildirilir. */
  let taken: { id: Id; link: WorkLink } | null = null;
  function seek() {
    // Silinen iş alanı, kullanıcı yeniden isteyince dolabilir. Yazılı olan iş durur.
    if (!editing && !issueText?.trim()) issueText = null;
    basis = subject;
    seeking = true;
    listing = false;
    // Alan dolunca basılan düğmenin yerine başkası gelir, imleç yazıya döner.
    void adviser.ask(question(true)).then(tick).then(() => { if (auto && document.activeElement === document.body) input.focus({ preventScroll: true }); });
  }
  function unseek() {
    seeking = false;
    adviser.drop(true);
  }
  $effect(() => {
    if (subject === basis) return;
    untrack(() => {
      basis = subject;
      seeking = listing = false;
      if (live && !composing && issueText === null && !quick?.link && isAskable(wanted) && !isHushed(wanted)) void adviser.ask(question(false));
      else adviser.drop(true);
    });
  });
  $effect(() => () => adviser.drop(true));
  /** Yalnız boşluk yazıldı, devamı gelecek: yanıt daha gelmediyse biraz daha beklenir. */
  function typing(event: Event) {
    if (live && !composing && subject === basis && /\s$/.test(valueOf(event))) adviser.hold(question(false, `${wanted} `));
  }
  /** Kaldırılan ya da kapatılan öneri aynı metinde yeniden gelmez. */
  function quiet() {
    settle(advice!.id, 'skipped');
    hush(wanted);
    if (auto) issueText = '';
    listing = false;
    adviser.drop(true);
    input.focus({ preventScroll: true });
  }
  /** Takvim açılmadan temizler. Bundan sonra tarihi yalnız kullanıcı geri koyabilir. */
  function clearDue() {
    set('due', '');
    dueInput?.focus({ preventScroll: true });
  }
  let looking: Promise<void> | null = null;
  const typedIssue = $derived(editing || auto ? null : (issue?.url ?? null));
  $effect(() => {
    const url = typedIssue;
    facts = null;
    if (!url) return;
    let here = true;
    const work: Promise<void> = api.findIssues(url, 'local').then(({ issues }) => { if (here) facts = issues.find((i) => i.link.url === url) ?? null; }, () => {}).finally(() => { if (looking === work) looking = null; });
    looking = work;
    return () => { here = false; };
  });
  /** Alanda görünen: önerilerdeki kısa adı, orada yoksa okunmuş işlerdeki adı, ikisi de yoksa yalnız numarası. */
  const shownIssue = $derived.by(() => {
    const known = auto?.issue ?? facts, name = issue ? issueName(issue) : '';
    return known?.title && !name.includes(' ') ? asText(known) : name;
  });
  function take(i: PoolIssue) {
    taken = { id: advice!.id, link: i.link };
    pickIssue(i);
  }
  function pickIssue(i: PoolIssue) {
    issueText = asText(i);
    searching = false;
    chooseIssue();
    void tick().then(() => issueInput?.focus(true));
  }

  const set = <K extends keyof Fields>(key: K, value: Fields[K]) => (own = { ...own, [key]: value });
  const valueOf = (event: Event) => (event.currentTarget as HTMLInputElement | HTMLSelectElement).value;
  function choosePlan(value: string) {
    pickDay = value === 'pick';
    if (!pickDay) set('plan', value);
  }

  /** Boş duran ad, seçilen işin adıyla dolar. */
  function chooseIssue() {
    if (!text.trim() && offer) text = offer.title;
    flushSync();
  }

  async function save(event: SubmitEvent | null, { only = false, stay = false } = {}) {
    event?.preventDefault();
    if (busy) return;
    // Yalnız işin adresi yapıştırıldıysa görevin adı işin adıdır.
    const title = (quick ? quick.title : text.trim()) || (kind === 'task' && offer?.title);
    if (!title) return input.focus();
    if (kind === 'task' && issueText?.trim() && !issue) {
      const typed = issueText, same = await issueNamed(typed);
      if (same && !same.done && issueText === typed) issueText = asText(same);
      flushSync();
    }
    if (kind === 'task' && issueText?.trim() && !issue) {
      a.say(ISSUE_HELP, { warn: true, keep: false });
      return issueInput?.focus();
    }
    const newSection = f.projectId && f.sectionId === NEW ? f.newSection.trim() : '';
    if (kind === 'task' && f.projectId && f.sectionId === NEW && !newSection) return headingInput?.focus();
    busy = true;
    // İşin teslimi bu bilgisayardan okunur, istek değildir. Yazar yazmaz kaydedince de son gün doğru çıkar.
    if (looking) await looking;
    const { projectId, due, day, duration, place, plan } = f, at = parseClock(f.time) ?? -1, spot = slot, filled = auto;
    const week = plan[0] === 'w' ? plan.slice(1) : null, onDay = plan[0] === 'd' ? plan.slice(1) : null;
    const sectionId = sections.some((s) => s.id === f.sectionId) ? f.sectionId : null;
    const repeat = f.repeat || null, until = f.until || null;
    let r: RunResult | null;
    if (dialog.type === 'add') {
      if (kind === 'task') {
        r = await a.run({ type: 'task.add', title, projectId, sectionId, newSection, ...spot, link: issue, ...(offer && { steps: offer.steps }) });
      }
      else if (kind === 'wait') r = await a.run({ type: 'wait.add', title, projectId });
      else r = await a.run({ type: 'meeting.add', title, projectId, day, start: at, duration, place, repeat, until });
    } else {
      const { id } = dialog;
      if (kind === 'wait') r = await a.run({ type: 'wait.edit', id, title, projectId, ...(own.since && { since: own.since }) });
      else if (kind === 'meeting') {
        r = await a.run({
          type: 'meeting.edit', id, title, projectId, day, start: at, duration, place, from: dialog.day ?? day, only, ...(only ? {} : { repeat, until }),
        });
      } else {
        r = await a.run({ type: 'task.edit', id, title, projectId, sectionId, newSection, due: due || null, ...(issueText !== null && { link: issue }) });
        if (r && own.plan) r = await a.run({ type: 'task.plan', id, ...(onDay ? { day: onDay } : { week }) });
      }
    }
    busy = false;
    if (!r) return;
    if (filled) settle(filled.id, 'filled', r.created);
    else if (kind === 'task' && taken && issue && sameIssue(taken.link, issue)) settle(taken.id, 'linked', dialog.type === 'edit' ? dialog.id : r.created);
    taken = null;
    if (stay) {
      text = '';
      issueText = null;
      return input.focus();
    }
    if (onadded) return onadded(kind, r);
    onclose();
    if (editing) return;
    if (kind === 'meeting') {
      a.go('calendar');
      a.pick(day);
    } else if (a.nav === 'projects') {
      if (projectId) a.go('projects', projectId);
    } else {
      if (a.nav !== 'today') a.go('today');
      a.zoom = false;
      a.tab = kind === 'wait' ? 'waits' : 'tasks';
      // Görünmeyen bir haftaya eklendiyse nereye gittiğini söyle.
      if (kind === 'task' && spot.week !== weekOf(a.day)) a.say(spot.day ? `${fmtDay(spot.day)} ${dayName(spot.day)} gününe eklendi` : `${fmtRange(spot.week)} haftasına eklendi`, { undo: true });
    }
  }
  function key(event: KeyboardEvent) {
    if (event.key !== 'Enter' || !event.shiftKey || editing) return;
    event.preventDefault();
    void save(null, { stay: true });
  }
  export const isBlank = () => !text.trim();
  onMount(() => {
    const asked = ask === 'heading' ? headingInput : null;
    if (ask === 'issue') return issueInput?.focus();
    (asked ?? input).focus({ preventScroll: true });
    if (editing) (asked ?? input).select();
  });
</script>

<!-- Alan cümleden dolduysa etiketinde, cümledeki parçanın renginde nokta durur. -->
{#snippet from(key: keyof Fields, kind: Mark['kind'])}
  {#if key in read && !(key in own)}<i class="from" data-kind={kind}></i>{/if}
{/snippet}
{#snippet self()}<i class="self" aria-hidden="true" title="Kendiliğinden geldi, değiştirebilirsin">otomatik</i>{/snippet}
{#snippet lastDay(value: Day | '')}
  <div class="duecell">
    <label>
      <span>Son gün{#if !editing && own.due === undefined}{#if quick?.due || quick?.day || quick?.week}<i class="from" data-kind="day"></i>{:else if slot.autoDue}<i class="self" aria-hidden="true" title="Tarih vermedin, Asistan koydu. İş gecikmiş sayılmaz, takvime teslim olarak girmez. Değiştirirsen senin son günün olur."><span class="roomy">otomatik,{' '}</span>esnek</i>{/if}{/if}</span>
      <input bind:this={dueInput} class="field" type="date" {value} onchange={(e) => set('due', valueOf(e))}>
    </label>
    {#if value}<button type="button" class="link" title="Görev, son günü olmadan haftanın işlerinde durur" onclick={clearDue}><Icon name="x" />Tarihi kaldır</button>{/if}
  </div>
{/snippet}

<form class="panel spaced" style:--pc={colorOf(f.projectId)} onsubmit={(e) => save(e)} aria-label={editing ? EDITS[startKind] : 'Hızlı ekle'}>
  <div class="pair">
    {#if editing}
      <h2>{EDITS[startKind]}</h2>
    {:else}
      <div class="row wrap">
        {#each KINDS as [id, name] (id)}
          <button type="button" class="mini" aria-pressed={kind === id} onclick={() => { chosenKind = id; input.focus(); }}>{name}</button>
        {/each}
      </div>
    {/if}
    <div class="row extras">
      {#if kind === 'task'}
        {#if !showIssue}<button type="button" class="link" onclick={() => (more.issue = true)}><Icon name="git" />GitLab işi</button>{/if}
        {#if editing && !showDue}<button type="button" class="link" onclick={() => (more.due = true)}><Icon name="flag" />Son gün</button>{/if}
      {:else if kind === 'meeting' && !more.repeat}
        <button type="button" class="link" onclick={() => (more.repeat = true)}><Icon name="repeat" />Tekrar</button>
      {/if}
      <button type="button" class="icon" aria-label="Kapat" onclick={onclose}><Icon name="x" /></button>
    </div>
  </div>
  <div class="formrow">
    <label class="wider">
      Başlık
      <span class="smart">
        <input
          bind:this={input} bind:value={text} class="field" required maxlength="200" autocomplete="off" placeholder={HINTS[kind]} onkeydown={key}
          oninput={typing} oncompositionstart={() => (composing = true)} oncompositionend={() => (composing = false)} onscroll={() => shade && (shade.scrollLeft = input.scrollLeft)}>
        {#if quick?.marks.length}
          <span class="marks" aria-hidden="true" bind:this={shade}>{#each parts as p, i (i)}{#if p.kind}<mark data-kind={p.kind}>{p.text}</mark>{:else}{p.text}{/if}{/each}</span>
        {/if}
      </span>
    </label>
    <label>
      <span>Proje{@render from('projectId', 'project')}{#if linkedProject && linkedProject !== first.fields.projectId && !read.projectId && own.projectId === undefined}{@render self()}{/if}</span>
      <select class="field" value={f.projectId ?? ''} onchange={(e) => set('projectId', valueOf(e) || null)}>
        <option value="">Projesiz</option>
        {#each projects as p (p.id)}<option value={p.id}>{p.name}</option>{/each}
      </select>
    </label>
    {#if kind === 'task'}
      {#if f.projectId}
        <label>
          Proje başlığı
          <select class="field" value={f.sectionId === NEW || sections.some((s) => s.id === f.sectionId) ? f.sectionId : ''} onchange={(e) => { set('sectionId', valueOf(e) || null); flushSync(); headingInput?.focus(); }}>
            <option value="">Başlıksız</option>
            {#each sections as s (s.id)}<option value={s.id}>{s.title}</option>{/each}
            <option value={NEW}>Yeni başlık…</option>
          </select>
        </label>
        {#if f.sectionId === NEW}
          <label>Yeni başlığın adı<input bind:this={headingInput} class="field" required maxlength="80" autocomplete="off" value={f.newSection} oninput={(e) => set('newSection', valueOf(e))}></label>
        {/if}
      {/if}
      {#if !editing}
        {@render lastDay(slot.due ?? slot.autoDue ?? '')}
      {:else}
        <label>
          <span>Plan</span>
          {#if pickDay}
            <input class="field" type="date" value={f.plan[0] === 'd' ? f.plan.slice(1) : a.day} onchange={(e) => valueOf(e) && set('plan', 'd' + valueOf(e))}>
          {:else}
            <select class="field" value={f.plan} onchange={(e) => choosePlan(valueOf(e))}>
              {#each plans as [value, name] (value)}<option {value}>{name}</option>{/each}
              <option value="pick">Tarih seç…</option>
            </select>
          {/if}
        </label>
        {#if showDue}{@render lastDay(f.due)}{/if}
      {/if}
      {#if showIssue}
        <div class="issuecell">
          <!-- svelte-ignore a11y_no_static_element_interactions -->
          <div class="searchcell" onchange={chooseIssue}>
            <span>GitLab işi{#if auto}{@render self()}{:else if quick?.link && issueText === null}<i class="from" data-kind="issue"></i>{/if}</span>
            <IssueSearch
              bind:this={issueInput} bind:text={() => issueText ?? shownIssue, (v) => { issueText = v; searching = true; }} chosen={!!issue && !searching} label="GitLab işi" placeholder="Adıyla ara, #31" floating openOnly
              onpick={pickIssue} />
          </div>
          {#if auto}
            <button type="button" class="link" aria-label="Seçilen işi kaldır, #{auto.issue.iid}" onclick={quiet}><Icon name="x" />Kaldır</button>
          {:else if canSeek}
            <button
              type="button" class="link" aria-expanded={seeking} disabled={!seeking && !isMeaningful(wanted)} title={seeking || isMeaningful(wanted) ? undefined : 'Önce başlığı yaz'}
              onclick={() => (seeking ? unseek() : seek())}><Icon name={seeking ? 'x' : 'spark'} />{seeking ? 'Kapat' : editing ? 'AI ile bul' : 'AI ile doldur'}</button>
          {/if}
        </div>
      {/if}
    {:else if kind === 'meeting'}
      <label><span>Gün{@render from('day', 'day')}</span><input class="field" type="date" required value={f.day} onchange={(e) => valueOf(e) && set('day', valueOf(e))}></label>
      <label><span>Başlangıç{@render from('time', 'time')}</span><input class="field" type="time" required value={f.time} onchange={(e) => set('time', valueOf(e))}></label>
      <label>
        <span>Süre{@render from('duration', 'time')}</span>
        <select class="field" value={String(f.duration)} onchange={(e) => set('duration', Number(valueOf(e)))}>
          {#each spans(f.duration) as [value, name] (value)}<option value={String(value)}>{name}</option>{/each}
        </select>
      </label>
      <label>
        <span>Konum{@render from('place', 'place')}</span>
        <input
          class="field" maxlength="120" autocomplete="off" list="konumlar" placeholder="Oda, kat ya da Zoom" value={f.place}
          oninput={(e) => set('place', valueOf(e))}>
        <datalist id="konumlar">{#each places as value (value)}<option {value}></option>{/each}</datalist>
      </label>
      {#if more.repeat}
        <label>
          Tekrar
          <select class="field" value={f.repeat} onchange={(e) => set('repeat', valueOf(e) as Repeat | '')}>
            {#each REPEATS as [value, name] (value)}<option {value}>{name}</option>{/each}
          </select>
        </label>
        {#if f.repeat}
          <label>Bitiş (boşsa süresiz)<input class="field" type="date" min={f.day} value={f.until} onchange={(e) => set('until', valueOf(e))}></label>
        {/if}
      {/if}
    {:else if editing}
      <label>Ne zamandan beri<input class="field" type="date" max={a.today} value={f.since} onchange={(e) => valueOf(e) && set('since', valueOf(e))}></label>
    {/if}
    {#if series}
      <button type="button" class="ghost" onclick={() => save(null, { only: true })}>Yalnız bu gün</button>
      <button type="submit" class="solid">Tüm tekrarlar</button>
    {:else}
      <button type="submit" class="solid" title={editing ? undefined : 'Enter: ekle · Shift Enter: ekle, form açık kalsın'}>{editing ? 'Kaydet' : 'Ekle'}</button>
    {/if}
  </div>
  <!-- Yeri hep ayrılıdır: öneri gelince alttakiler kaymaz. -->
  {#if live || auto}
    <div class="fillband">
      {#if auto}
        <p class="advice" role="status">
          <Icon name={aiOn() ? 'spark' : 'git'} />
          <span class="advicename">{linkedProject && linkedProject !== chosen ? 'İş ve proje' : 'İş'} kendiliğinden seçildi{offer && allSteps(offer).length ? `, işin ${allSteps(offer).length} adımı da eklenecek` : ''}.</span>
        </p>
      {:else}
        <Tip problem={null} link={null} advice={seeking ? null : advice} opened={listing} onlink={take} onunlink={quiet} onfix={() => {}} onreview={() => (listing = !listing)} onhush={quiet} />
      {/if}
    </div>
  {/if}
  {#if ((seeking && canSeek) || listing) && !auto && showIssue}
    <div class="seekbox" role="group" aria-label="Bulunan işler">
      <Found issues={matches} onpick={take} />
      <p class="seeknote" role="status">
        {#if adviser.busy}Öneri aranıyor…{:else if advice && !advice.issue}{whyOf(advice)}{/if}
      </p>
      {#if advice?.problem}<button type="button" class="link" onclick={seek}><Icon name="refresh" />Yeniden dene</button>{/if}
    </div>
  {/if}
</form>
