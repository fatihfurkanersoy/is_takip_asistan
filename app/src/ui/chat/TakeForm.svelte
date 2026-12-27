<script lang="ts">
  // Chat’teki işin Asistan kaydına dönüşeceği form. Başlık, proje ve tarih değiştirilebilir; kaydetmeden hiçbir kayıt açılmaz.
  import { onMount, untrack } from 'svelte';
  import { clashesOf, formOf, lacks, makeOf, sourceOf, tasksFor } from '../../core/chat/take.ts';
  import { clock, parseClock, type Day } from '../../core/dates.ts';
  import { issueOf } from '../../core/gitlab.ts';
  import { activeProjects, type Task } from '../../core/model.ts';
  import { a } from '../lib/app.svelte.ts';
  import Icon from '../parts/Icon.svelte';
  import { desk, type Taking } from './chat.svelte.ts';
  import { VERBS } from './said.ts';
  let { taking, rsvp = false }: { taking: Taking; rsvp?: boolean } = $props();
  const { item, kind } = untrack(() => taking), whole = 'room' in item ? (item as { room: string }).room : '';
  const f = $state(untrack(() => formOf(item, kind, desk.prefs?.length ?? 30, whole ? `Rocket.Chat · ${desk.roomOf(whole)}` : 'Rocket.Chat')));
  /** Kaynakta bitiş saati yazmıyorsa süre yalnız öneridir. */
  const guessed = $derived(kind === 'meeting' && !item.when?.end && f.duration === (desk.prefs?.length ?? 30));
  const time0 = untrack(() => f.start);
  let time = $state(time0 === null ? '' : clock(time0)), busy = $state(false), form: HTMLFormElement;
  /** Talep yeni görev olur, var olan görevin kaynağı olur ya da yalnız saklanır. */
  type Way = 'new' | 'bind' | 'keep';
  const WAYS: readonly [Way, string][] = [['new', 'Yeni görev'], ['bind', 'Var olan göreve bağla'], ['keep', 'İş açmadan sakla']];
  let way = $state<Way>('new'), task = $state('');
  const tasks = $derived(kind === 'task' ? tasksFor(a.state, item) : []), near = $derived(tasks.filter((x) => x.near)), rest = $derived(tasks.filter((x) => !x.near));
  const start = $derived(parseClock(time)), full = $derived({ ...f, start }), missing = $derived(way === 'keep' ? null : way === 'bind' ? (a.state.tasks[task] ? null : 'Görevi seç.') : lacks(full));
  function choose(to: Way, id = task) {
    way = to;
    task = to === 'bind' ? id : '';
  }
  const nameOf = (t: Task) => [t.title, a.project(t.projectId)?.name, issueOf(t, a.state.sections) && `#${issueOf(t, a.state.sections)!.iid}`].filter(Boolean).join(' · ');
  const clash = $derived(kind === 'meeting' ? clashesOf(a.state, full) : { busy: [], alike: [] });
  onMount(() => form.querySelector<HTMLInputElement>('input')?.focus({ preventScroll: true }));
  async function save(event: SubmitEvent) {
    event.preventDefault();
    if (missing || busy) return;
    busy = true;
    const { room, topic, id } = item as { room?: string; topic?: string; id?: string }, spot = a.chat.open, from = { ref: item.ref, version: item.version, source: sourceOf(item) };
    if (way === 'keep') {
      const [, inRoom, inTopic] = item.ref.split('/');
      return void (await desk.put({ room: inRoom!, topic: inTopic! }, 'kept'));
    }
    const done = await a.run(way === 'bind' ? { type: 'chat.bind', ...from, task } : { type: 'chat.accept', ...from, make: makeOf(full, a.today) });
    busy = false;
    // Kaynak bu arada değiştiyse form kapanmaz, kullanıcı yeni hâline bakar.
    if (!done) return void desk.load();
    desk.taking = null;
    if (spot?.at === 'card' && room && topic && id) desk.shut();
  }
</script>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<form class="ch-form" bind:this={form} onsubmit={save} aria-label={VERBS[kind].take} onkeydown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); desk.taking = null; } }}>
  {#if kind === 'task'}
    <div class="ch-pills" role="group" aria-label="Bu talebi ne yapayım?">{#each WAYS as [id, name] (id)}<button type="button" aria-pressed={way === id} onclick={() => choose(id)}>{name}</button>{/each}</div>
  {/if}
  {#if way === 'bind'}
    <div class="ch-fields">
      <label class="ch-wide">Görev
        <select class="field" bind:value={task}>
          <option value="">Görev seç</option>
          {#if near.length}<optgroup label="Benzeyenler">{#each near as x (x.task.id)}<option value={x.task.id}>{nameOf(x.task)}</option>{/each}</optgroup>{/if}
          <optgroup label={near.length ? 'Öbür açık görevler' : 'Açık görevler'}>{#each rest as x (x.task.id)}<option value={x.task.id}>{nameOf(x.task)}</option>{/each}</optgroup>
        </select>
      </label>
    </div>
    <p class="ch-hint">Konuşma bu görevin kaynağı olur. Görevin adı, tarihi, GitLab işi ve süreleri değişmez.</p>
  {:else if way === 'keep'}
    <p class="ch-hint">Görev, toplantı ya da süre oluşmaz. Konuşma özetten çekilir, sonra <b>Filtreler → Yalnız sakladıklarım</b> ile bulursun. Metnini projeye de yazmak istersen <b>Notlara al</b> de.</p>
  {:else}
  <div class="ch-fields">
    <label class="ch-wide">Başlık<input class="field" bind:value={f.title} autocomplete="off" maxlength="200"></label>
    <label>
      Proje
      <select class="field" bind:value={f.projectId}>
        <option value={null}>{kind === 'note' ? 'Proje seç' : 'Projesiz'}</option>
        {#each activeProjects(a.state) as p (p.id)}<option value={p.id}>{p.name}</option>{/each}
      </select>
    </label>
    {#if kind === 'task'}
      <label>Son gün<input class="field" type="date" value={f.day ?? ''} onchange={(e) => (f.day = (e.currentTarget.value as Day) || null)}></label>
    {:else if kind === 'meeting'}
      <label>Gün<input class="field" type="date" value={f.day ?? ''} onchange={(e) => (f.day = (e.currentTarget.value as Day) || null)}></label>
      <label class="ch-short">Saat<input class="field" bind:value={time} placeholder="14:00" autocomplete="off"></label>
      <label class="ch-short">Süre, dk<input class="field" type="number" min="5" max="1440" step="5" bind:value={f.duration}></label>
      <label>Yer<input class="field" bind:value={f.place} autocomplete="off" maxlength="120"></label>
    {:else}
      <label class="ch-wide">Not<textarea class="field" rows="3" bind:value={f.text}></textarea></label>
    {/if}
  </div>
  {#if near.length}<p class="ch-hint">Benzer görevin var: <button type="button" class="ch-ghost on" onclick={() => choose('bind', near[0]!.task.id)}>{near[0]!.task.title}</button></p>{/if}
  {/if}
  {#if guessed}<p class="ch-hint">Mesajda bitiş saati yok, {f.duration} dk öneri.</p>{/if}
  {#if clash.busy.length}<p class="ch-hint warn">Aynı saatte: {clash.busy.join(', ')}</p>{/if}
  {#if clash.alike.length}<p class="ch-hint warn">Aynı gün benzer toplantı var: {clash.alike.join(', ')}</p>{/if}
  {#if rsvp && kind === 'meeting'}<p class="ch-hint">Katılımını da bildirmen istendi. Yanıtı Rocket.Chat’te sen yazarsın.</p>{/if}
  <div class="ch-tools">
    <button type="submit" class="ch-act" disabled={!!missing || busy} title={missing ?? undefined}><Icon name="check" />{way === 'bind' ? 'Göreve bağla' : way === 'keep' ? 'Sakla' : VERBS[kind].take}</button>
    <button type="button" class="ch-ghost" onclick={() => (desk.taking = null)}>Vazgeç</button>
    {#if missing}<span class="ch-hint" role="status">{missing}</span>{/if}
  </div>
</form>
