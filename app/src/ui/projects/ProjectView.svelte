<script lang="ts">
  import { meetingsBetween } from '../../core/calendar.ts';
  import { addDays, dayName, fmtDay, fmtSpent, instant, weekOf } from '../../core/dates.ts';
  import { byPos, type Project, type Task } from '../../core/model.ts';
  import { projectStatus } from '../../core/status.ts';
  import { art } from '../design/cizim.ts';
  import { a } from '../lib/app.svelte.ts';
  import { flash } from '../lib/flash.ts';
  import { openLink, openMenu, projectMenu, sectionMenu } from '../lib/menus.ts';
  import Entry from '../parts/Entry.svelte';
  import Event from '../parts/Event.svelte';
  import Icon from '../parts/Icon.svelte';
  import StatusText from '../parts/StatusText.svelte';
  import TaskRow from '../parts/TaskRow.svelte';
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
  const issues = $derived(tasks.filter((t) => t.link).sort((x, y) => Number(!!x.doneAt) - Number(!!y.doneAt) || x.pos - y.pos).slice(0, 5));
  const messages = $derived(Object.values(a.state.messages).filter((m) => m.projectId === id).sort((x, y) => y.day.localeCompare(x.day) || y.createdAt - x.createdAt));
  let showDone = $state(false);
  let allMessages = $state(false);
  // Aramadan gelinen kayıt kapalı bir listedeyse o liste açılır.
  $effect(() => {
    if (a.state.tasks[a.flash ?? '']?.doneAt) showDone = true;
    if (a.state.messages[a.flash ?? '']) allMessages = true;
  });
  /** Açık satır içi giriş: yeni başlık ya da adı değişen başlık. */
  let entry = $state<string | null>(null);
  const cancel = () => (entry = null);
  const webUrl = (ref: string | null) => (ref && /^https?:\/\//i.test(ref) ? ref : null);
</script>

{#snippet block(name: string, list: Task[], sectionId: string | null)}
  <div>
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div class="pair subhead" oncontextmenu={(e) => { const s = a.state.sections[sectionId ?? '']; if (s) openMenu(e, s.title, sectionMenu(s, () => (entry = s.id))); }}>
      {name}
      <span class="row">
        <button type="button" class="icon addin" aria-label="Görev ekle, {name}" title="Bu başlığa görev ekle" onclick={() => (entry = 'görev:' + sectionId)}><Icon name="plus" /></button>
        <span class="count">{list.filter((t) => t.doneAt).length}/{list.length}</span>
      </span>
    </div>
    {#if entry === 'görev:' + sectionId}
      <Entry
        hint="Yeni görev" action="Ekle" keep oncancel={cancel} onsave={(title) => a.run({ type: 'task.add', title, projectId: id, sectionId, week: null })}
        onlines={async (titles) => { for (const title of titles.reverse()) await a.run({ type: 'task.add', title, projectId: id, sectionId, week: null }); }} />
    {/if}
    {#each list.filter((t) => !t.doneAt) as task (task.id)}<TaskRow {task} />{/each}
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
          {@render block(s.title, tasks.filter((t) => t.sectionId === s.id), s.id)}
        {/if}
      {/each}
      {#if loose.length || !sections.length}{@render block(sections.length ? 'Diğer işler' : 'Görevler', loose, null)}{/if}
      {#if !tasks.length}<div class="stub">Henüz görev yok. “Görev ekle” ile başla ya da listeni buraya yapıştır.</div>{/if}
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
    </div>
    {#if issues.length || project.wiki || a.settings.gitlab.on || a.settings.chat}
      <div class="panel spaced">
        <h2>Bağlantılar</h2>
        {#if issues.length || project.wiki || a.settings.gitlab.on}
          <div class="stack remarks">
            <div class="pair"><span class="row"><Icon name="git" /> GitLab</span><span class="count">Salt okunur</span></div>
            {#each issues as t (t.id)}
              <button type="button" class="summary linkline" title="GitLab’da aç" onclick={() => openLink(t.link!.url)}>
                <span class="flex ell">#{t.link!.iid} · {t.title}</span>{#if t.link!.spent}<span class="time" title="GitLab’a girilen süre">{fmtSpent(t.link!.spent, t.link!.estimate)}</span>{/if}
              </button>
            {/each}
            {#if project.wiki}<button type="button" class="summary linkline" onclick={() => openLink(project.wiki!)}>Proje wiki’si</button>{/if}
            {#if !issues.length && !project.wiki}<div class="summary muted">Bağlı iş yok.</div>{/if}
          </div>
        {/if}
        {#if a.settings.chat}
          <div class="stack remarks">
            <div class="pair">
              <span class="row"><Icon name="chat" /> Rocket.Chat</span>
              <button type="button" class="icon addin" aria-label="Mesaj ekle" title="Mesaj sakla" onclick={() => a.show({ type: 'message', projectId: id })}><Icon name="plus" /></button>
            </div>
            {#each allMessages ? messages : messages.slice(0, 2) as m (m.id)}
              <!-- svelte-ignore a11y_no_static_element_interactions -->
              <div
                class="summary quote" data-flash={a.flash === m.id || undefined} {@attach flash(m.id)}
                oncontextmenu={(e) => openMenu(e, 'Mesaj', [{ icon: 'trash', label: 'Mesajı sil', danger: true, run: () => void a.run({ type: 'message.remove', id: m.id }) }])}>
                “{m.text}”
                <div class="time">
                  {[m.author, fmtDay(m.day)].filter(Boolean).join(' · ')}{#if webUrl(m.ref)} · <button type="button" class="inline" onclick={() => openLink(m.ref!)}>Mesaja git</button>{:else if m.ref} · {m.ref}{/if}
                </div>
              </div>
            {:else}
              <div class="summary muted">Sakladığın mesaj yok.</div>
            {/each}
            {#if messages.length > 2}<button type="button" class="link" onclick={() => (allMessages = !allMessages)}>{allMessages ? 'Daha az' : `${messages.length - 2} mesaj daha`}</button>{/if}
          </div>
        {/if}
      </div>
    {/if}
  </div>
</div>
