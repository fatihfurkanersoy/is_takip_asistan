<script lang="ts">
  import { meetingsBetween } from '../../core/calendar.ts';
  import { addDays, dayName, fmtDay, fmtSpent, instant, weekOf } from '../../core/dates.ts';
  import { byPos, type Id, type Project, type Section, type Task } from '../../core/model.ts';
  import { byNewest, noteName } from '../../core/notes.ts';
  import { messageLink } from '../../core/rocket.ts';
  import { projectStatus } from '../../core/status.ts';
  import { art } from '../design/cizim.ts';
  import { a, hasNote } from '../lib/app.svelte.ts';
  import { drag, type Cargo } from '../lib/drag.svelte.ts';
  import { openLink, openMenu, projectMenu, sectionMenu } from '../lib/menus.ts';
  import { ISSUE_HELP, issueNamed, readIssue } from '../lib/options.ts';
  import Entry from '../parts/Entry.svelte';
  import Event from '../parts/Event.svelte';
  import Icon from '../parts/Icon.svelte';
  import IssueChip from '../parts/IssueChip.svelte';
  import StatusText from '../parts/StatusText.svelte';
  import TaskRow from '../parts/TaskRow.svelte';
  import OfferRow from './OfferRow.svelte';
  import Remark from './Remark.svelte';
  import Wiki from './Wiki.svelte';
  let { project }: { project: Project } = $props();

  const ART = art('proje');
  const id = $derived(project.id);
  const status = $derived(projectStatus(a.state, id, a.now));
  const tasks = $derived(Object.values(a.state.tasks).filter((t) => t.projectId === id).sort(byPos));
  const sections = $derived(Object.values(a.state.sections).filter((s) => s.projectId === id).sort(byPos));
  const loose = $derived(tasks.filter((t) => !t.sectionId));
  const finished = $derived(tasks.filter((t) => t.doneAt).sort((x, y) => y.doneAt! - x.doneAt!));
  const waits = $derived(
    Object.values(a.state.waits).filter((w) => w.projectId === id && (!w.doneAt || w.doneAt >= instant(weekOf(a.today)))).sort((x, y) => Number(!!x.doneAt) - Number(!!y.doneAt) || x.since - y.since),
  );
  const upcoming = $derived(
    meetingsBetween(a.state, a.today, addDays(a.today, 60)).find((m) => m.projectId === id && (m.day > a.today || m.start + m.duration > a.minutes)),
  );
  /** Biten son toplantı. Konuşulanlar çoğu zaman toplantıdan hemen sonra yazılır. */
  const last = $derived(
    meetingsBetween(a.state, addDays(a.today, -14), a.today).findLast((m) => m.projectId === id && (m.day < a.today || m.start + m.duration <= a.minutes)),
  );
  const notes = $derived(Object.values(a.state.notes).filter((n) => n.projectId === id).sort(byNewest));
  /** GitLab’a bağlı başlıklar ve görevler, bitenler sonda. */
  const issues = $derived([
    ...sections.map((s) => ({ id: s.id, title: s.title, link: s.link, done: s.link?.state === 'closed' })),
    ...tasks.map((t) => ({ id: t.id, title: t.title, link: t.link, done: !!t.doneAt })),
  ].filter((x) => x.link).sort((x, y) => Number(x.done) - Number(y.done)).slice(0, 6));
  const messages = $derived(Object.values(a.state.messages).filter((m) => m.projectId === id).sort((x, y) => y.day.localeCompare(x.day) || y.createdAt - x.createdAt));
  const offered = $derived(a.settings.offers ? [...a.offers.fresh, ...a.offers.old].filter((x) => x.projectId === id) : []);
  const SHOWN = 4;
  let allOffers = $state(false);
  let showDone = $state(false);
  let allMessages = $state(false);
  let allNotes = $state(false);
  // Aramadan gelinen kayıt kapalı bir listedeyse o liste açılır.
  $effect(() => {
    if (a.state.tasks[a.flash ?? '']?.doneAt) showDone = true;
    if (a.state.messages[a.flash ?? '']) allMessages = true;
  });
  /** Açık satır içi giriş: yeni başlık ya da adı değişen başlık. */
  let entry = $state<string | null>(null);
  const cancel = () => (entry = null);
  /** Tutulan görev ya da öneri bırakıldığı başlığa geçer. Öneri böylece göreve dönüşür, haftaya eklenmez. */
  function put({ kind, ids: [moved] }: Cargo, sectionId: Id | null, before: Id | null = null) {
    if (moved === before) return;
    if (kind === 'offer') void a.run({ type: 'suggestion.take', id: moved!, projectId: id, sectionId, week: null, before });
    else void a.run({ type: 'task.move', id: moved!, sectionId, before });
  }
  const menuOf = (s: Section) => sectionMenu(s, () => (entry = s.id), () => (entry = 'iş:' + s.id));
  async function bind(s: Section, text: string) {
    const link = readIssue(text) ?? readIssue((await issueNamed(text))?.link.url ?? '');
    if (!link) return a.say(ISSUE_HELP, { warn: true, keep: false }), null;
    const r = await a.run({ type: 'section.link', id: s.id, link });
    if (r) entry = null;
    return r;
  }
  const idOf = (s: Section | null) => s?.id ?? null, boxOf = (s: Section | null) => `başlık ${idOf(s)}`;
  /** Bu sayfadayken yapıştırılan mesaj bağlantısı form açılmadan saklanır. Yazı alanına yapıştırılana karışılmaz. */
  function paste(event: ClipboardEvent) {
    const ref = event.clipboardData?.getData('text/plain') ?? '';
    if (!a.settings.chat || a.dialog || (event.target as Element).closest?.('input, textarea') || !messageLink(ref)) return;
    event.preventDefault();
    void a.run({ type: 'message.add', projectId: id, text: '', author: '', day: a.today, ref: ref.trim() });
  }
</script>

<svelte:document onpaste={paste} />

{#snippet block(name: string, list: Task[], section: Section | null)}
  <div class={['sectionbox', { over: drag.over === boxOf(section) }]} role="group" aria-label={name} {...drag.zone(boxOf(section), (cargo) => put(cargo, idOf(section)))}>
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div class="pair subhead" oncontextmenu={(e) => { if (section) openMenu(e, name, menuOf(section)); }}>
      <span class="blockname"><span class="ell">{name}</span>{#if section?.link}<IssueChip link={section.link} />{/if}</span>
      <span class="row">
        {#if section}
          <button type="button" class="icon addin" aria-label="Başlık seçenekleri, {name}" title="Başlık seçenekleri" onclick={(e) => openMenu(e, name, menuOf(section))}><Icon name="dots" /></button>
        {/if}
        <button type="button" class="icon addin" aria-label="Görev ekle, {name}" title="Bu başlığa görev ekle" onclick={() => (entry = 'görev:' + idOf(section))}><Icon name="plus" /></button>
        <span class="count">{list.filter((t) => t.doneAt).length}/{list.length}</span>
      </span>
    </div>
    {#if section && entry === 'iş:' + section.id}
      <Entry hint="Adıyla ara, #31 ya da adresi" action="Bağla" limit={400} issue oncancel={cancel} onsave={(text) => bind(section, text)} />
    {/if}
    {#if entry === 'görev:' + idOf(section)}
      <Entry
        hint="Yeni görev" action="Ekle" keep oncancel={cancel} onsave={(title) => a.run({ type: 'task.add', title, projectId: id, sectionId: idOf(section), week: null })}
        onlines={async (titles) => { for (const title of titles.reverse()) await a.run({ type: 'task.add', title, projectId: id, sectionId: idOf(section), week: null }); }} />
    {/if}
    {#each list.filter((t) => !t.doneAt) as task (task.id)}<TaskRow {task} ondropbefore={(cargo) => put(cargo, idOf(section), task.id)} />{/each}
  </div>
{/snippet}

<div class="pair">
  <button type="button" class="link" onclick={() => a.go('projects')}><Icon name="back" />Tüm projeler</button>
  <div class="row">
    <button type="button" class="icon" aria-label="Proje seçenekleri" title="Proje seçenekleri" onclick={(e) => openMenu(e, project.name, projectMenu(project).slice(2))}><Icon name="dots" /></button>
    <button type="button" class="ghost" onclick={() => a.add('task')}><Icon name="plus" />Görev ekle</button>
  </div>
</div>
<div class="two detail">
  <div class="stack">
    <div class="panel hero">
      {#if a.settings.drawing}<div class="drawing">{@html ART}</div>{/if}
      <div class="hero-copy">
        <span class="eyebrow"><Icon name={project.icon} /> KALDIĞIN YER</span>
        <h1>{project.name}</h1>
        <p class="ell"><StatusText {status} /></p>
        <div class="cta"><button type="button" class="ghost" onclick={() => a.show({ type: 'note', projectId: id })}><Icon name="edit" />Güncelle</button></div>
      </div>
    </div>
    <div class="panel spaced">
      {#each sections as s (s.id)}
        {#if entry === s.id}
          <Entry hint="Başlık adı" action="Kaydet" limit={80} value={s.title} oncancel={cancel} onsave={(title) => a.run({ type: 'section.rename', id: s.id, title }).then((r) => { if (r) entry = null; return r; })} />
        {:else}
          {@render block(s.title, tasks.filter((t) => t.sectionId === s.id), s)}
        {/if}
      {/each}
      {#if loose.length || !sections.length || (drag.cargo && drag.cargo.kind !== 'project')}{@render block(sections.length ? 'Diğer işler' : 'Görevler', loose, null)}{/if}
      {#if !tasks.length}<div class="stub">Henüz görev yok. “Görev ekle” ile başla ya da listeni buraya yapıştır.</div>{/if}
      {#if offered.length}
        <div>
          <div class="pair subhead">Öneriler<span class="count">{offered.length}</span></div>
          {#each allOffers ? offered : offered.slice(0, SHOWN) as offer (offer.id)}<OfferRow {offer} />{/each}
          {#if offered.length > SHOWN}<button type="button" class="link quietlink" aria-expanded={allOffers} onclick={() => (allOffers = !allOffers)}>{allOffers ? 'Daha az' : `${offered.length - SHOWN} öneri daha`}</button>{/if}
        </div>
      {/if}
      {#if waits.length && a.settings.waits}
        <div>
          <div class="pair subhead">Bekleyenler<span class="count">{waits.filter((w) => w.doneAt).length}/{waits.length}</span></div>
          {#each waits as wait (wait.id)}<TaskRow {wait} />{/each}
        </div>
      {/if}
      {#if entry === 'yeni'}
        <Entry hint="Başlık adı" action="Ekle" limit={80} oncancel={cancel} onsave={(title) => a.run({ type: 'section.add', projectId: id, title }).then((r) => { if (r) entry = 'görev:' + r.created; return r; })} />
      {/if}
      <div class="row wrap toolrow">
        {#if entry !== 'yeni'}<button type="button" class="link" onclick={() => (entry = 'yeni')}><Icon name="plus" />Başlık ekle</button>{/if}
        {#if finished.length}
          <button type="button" class="link quietlink" aria-expanded={showDone} onclick={() => (showDone = !showDone)}>
            <Icon name="check" />Tamamlananlar ({finished.length}) <Icon name={showDone ? 'down' : 'right'} />
          </button>
        {/if}
      </div>
      {#if showDone}<div>{#each finished as task (task.id)}<TaskRow {task} />{/each}</div>{/if}
    </div>
  </div>
  <div class="stack">
    <div class="panel spaced">
      <div class="pair">
        <h2>Toplantı</h2>
        <button type="button" class="icon" aria-label="Toplantı ekle" title="Toplantı ekle" onclick={() => a.add('meeting')}><Icon name="plus" /></button>
      </div>
      {#if upcoming}<div class="time">{fmtDay(upcoming.day)} {dayName(upcoming.day)}</div><Event meeting={upcoming} strip />{:else}<div class="stub">Yaklaşan toplantı yok.</div>{/if}
      {#if last}
        <button
          type="button" class="link lastmeet" aria-label="{hasNote(last) ? 'Notu aç' : 'Not al'}, {last.title}" onclick={() => a.show({ type: 'meeting', id: last.id, day: last.day, ask: 'note' })}>
          <Icon name="edit" /><span class="ell">{hasNote(last) ? 'Notu aç' : 'Not al'}: {last.title}, {last.day === a.today ? 'bugün' : fmtDay(last.day)}</span>
        </button>
      {/if}
    </div>
    <div class="panel spaced">
      <div class="pair">
        <h2>Notlar</h2>
        <button type="button" class="icon" aria-label="Not ekle" title="Not ekle" onclick={() => a.show({ type: 'page', id: null, projectId: id })}><Icon name="plus" /></button>
      </div>
      {#each allNotes ? notes : notes.slice(0, SHOWN) as n (n.id)}
        <button type="button" class="noterow" onclick={() => a.openNote(n)}>
          <span class="pair"><b class="ell">{noteName(a.state, n)}</b> <span class="time">{fmtDay(n.day)}</span></span>
          <span class="preview">{n.text}</span>
        </button>
      {:else}
        <div class="stub">Henüz not yok. Toplantılarına yazdığın notlar da burada durur.</div>
      {/each}
      {#if notes.length > SHOWN}<button type="button" class="link quietlink" aria-expanded={allNotes} onclick={() => (allNotes = !allNotes)}>{allNotes ? 'Daha az' : `${notes.length - SHOWN} not daha`}</button>{/if}
    </div>
    <div class="panel spaced">
      <h2>Bağlantılar</h2>
      {#if issues.length || a.settings.gitlab.on}
        <div class="stack remarks">
          <div class="pair"><span class="row"><Icon name="git" /> GitLab</span><span class="count">Salt okunur</span></div>
          {#each issues as t (t.id)}
            <button type="button" class="summary linkline" title="GitLab’da aç" onclick={() => openLink(t.link!.url)}>
              <span class="flex ell">#{t.link!.iid} · {t.title}</span>{#if t.link!.spent}<span class="time" title="GitLab’a girilen süre">{fmtSpent(t.link!.spent, t.link!.estimate)}</span>{/if}
            </button>
          {:else}
            <div class="summary muted">Bağlı iş yok. Önerisini ekle ya da göreve sağ tıklayıp “GitLab işi bağla” de.</div>
          {/each}
        </div>
      {/if}
      <Wiki {project} />
      {#if a.settings.chat}
        <div class="stack remarks">
          <div class="pair">
            <span class="row"><Icon name="chat" /> Rocket.Chat</span>
            <button type="button" class="icon addin" aria-label="Mesaj ekle" title="Mesaj sakla" onclick={() => a.show({ type: 'message', projectId: id })}><Icon name="plus" /></button>
          </div>
          {#each allMessages ? messages : messages.slice(0, 2) as m (m.id)}
            <Remark {m} />
          {:else}
            <div class="summary muted">Sakladığın mesaj yok. Rocket.Chat’te mesajın bağlantısını kopyala, bu sayfadayken Ctrl+V yap.</div>
          {/each}
          {#if messages.length > 2}<button type="button" class="link" onclick={() => (allMessages = !allMessages)}>{allMessages ? 'Daha az' : `${messages.length - 2} mesaj daha`}</button>{/if}
        </div>
      {/if}
    </div>
  </div>
</div>
