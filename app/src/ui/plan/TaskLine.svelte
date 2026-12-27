<script lang="ts">
  import { dayName, dayShort, fmtDay, fmtNear, fmtShort, weekOf } from '../../core/dates.ts';
  import { issueOf } from '../../core/gitlab.ts';
  import { canLeave, dayOf, type PlannedTask } from '../../core/plan.ts';
  import { a, colorOf, iconOf, nameOf } from '../lib/app.svelte.ts';
  import { flash } from '../lib/flash.ts';
  import { drag, type Zone } from '../lib/drag.svelte.ts';
  import { logTask } from '../lib/logging.ts';
  import { openMenu, talksOf, taskMenu } from '../lib/menus.ts';
  import Ask from '../parts/Ask.svelte';
  import Rival from '../parts/Rival.svelte';
  import RivalMark from '../parts/RivalMark.svelte';
  import Icon from '../parts/Icon.svelte';
  import IssueChip from '../parts/IssueChip.svelte';
  import LogForm from '../parts/LogForm.svelte';
  import Stamp from '../parts/Stamp.svelte';
  import TalkChip from '../parts/TalkChip.svelte';
  import Tick from '../parts/Tick.svelte';
  let { task, inside = false, when, far = false, drops, onkeydown }: {
    task: PlannedTask;
    /** Haftalık listenin dışındaki işin günü ya da haftası. Verilmezse görev kendi gününü yazar. */
    when?: string | undefined;
    /** Haftalık listede değil: süre yazmak yerine bu haftaya almak öne çıkar. */
    far?: boolean;
    /** Başlığının altında duruyor: başlık ve proje üstteki satırda yazar. */
    inside?: boolean;
    /** Üstüne bırakılanı önüne alan satır. */
    drops?: Zone; onkeydown?: (event: KeyboardEvent) => void;
  } = $props();

  const done = $derived(!!task.doneAt);
  const assigned = $derived(task.day === a.day);
  /** Son günü seçili gün: zaten o gündedir, alınacak ya da kaldırılacak bir günü yoktur. */
  const falls = $derived(dayOf(task) === a.day && !canLeave(task, a.day) && task.week === weekOf(a.day));
  const chosen = $derived(a.focus?.id === task.id);
  const logging = $derived(!done && a.logging?.id === task.id);
  const isToday = $derived(a.day === a.today);
  const move = $derived(assigned ? 'Hafta listesine bırak' : isToday ? 'Bugüne al' : `${dayName(a.day)} gününe al`);
  const late = $derived(task.late);
  const due = $derived(done ? null : task.due);
  /** Tarihten kalan bilgi: konduğu gün, kaç haftadır beklediği ya da esnek olduğu. */
  const info = $derived(
    when ?? (late || done || assigned || falls ? '' : task.carried ? (task.carried === 1 ? 'Geçen haftadan' : `${task.carried} haftadır`) : task.day ? dayShort(task.day) : due ? '' : 'Esnek'),
  );
  const hint = $derived(info === 'Esnek' ? 'Son günü yok, gecikmiş sayılmaz' : undefined);
  const section = $derived(inside ? undefined : a.state.sections[task.sectionId ?? '']);
  const issue = $derived(inside ? task.link : issueOf(task, a.state.sections));
  const rivals = $derived(a.rivals.has(task.id)), talks = $derived(talksOf(task.id).length > 0);
  /** Tarihin rengi: geciken mercan, bugün biten sarı, sonrası mavi-gri. */
  const tone = $derived(late ? 'late' : due && due <= a.today ? 'today' : 'later');
  const lateDay = $derived(late && (late.due ? due! : task.day!));
  const menu = (event: MouseEvent) => openMenu(event, task.title, taskMenu(task));
  const pin = $derived(chosen ? 'Odağa dön' : 'Odaklan');
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
  class={['line', { inactive: done, closed: done, chosen, logging, dragged: drag.has(task.id), over: drag.over === task.id && !drag.has(task.id) }]}
  style:--pc={colorOf(task.projectId)} data-task={task.id} data-flash={a.flash === task.id || undefined} {@attach flash(task.id)} draggable={!done && !logging} oncontextmenu={menu} {onkeydown}
  ondragstart={(e) => drag.start(e, { kind: 'task', ids: [task.id], projectId: task.projectId })} ondragend={drag.end} {...drops}>
  <!-- Çift tıklama açılan formu geri kapatmasın. -->
  <Tick
    {done} name={task.title} open={done ? undefined : logging && a.logging!.finish}
    onclick={(e) => (done ? a.run({ type: 'task.done', id: task.id, done: false }) : e.detail < 2 && logTask(task.id, true))} />
  <div class="taskcopy">
    {#if done}
      <span class="plain">{task.title}</span>
    {:else}
      <button type="button" class="namebtn" aria-label="Odaklan, {task.title}" onclick={() => a.open(task.id)}><span>{task.title}</span><Stamp {task} />{#if info && !due && !late && !issue && !section && !rivals && !talks}<span class="aloneinfo" title={hint}>{info}</span>{/if}</button>
    {/if}
    {#if late || due || issue || section || rivals || talks}
      <span class="lineinfo" data-tone={tone}>
        {#if lateDay}<span class="duedate" title="{late!.due ? 'Son günü' : 'Planlanan günü'} {fmtDay(lateDay)} {dayName(lateDay)}"><Icon name="flag" />{late!.days} gün gecikti</span>{/if}
        {#if due && !late?.due}
          <span class={['duedate', { after: late }]} title="Son günü {fmtDay(due)} {dayName(due)}">{#if !late}<Icon name="flag" />{/if}{due === a.today ? 'Son gün bugün' : `Son gün ${fmtNear(due, a.today)}`}</span>
        {/if}
        {#if issue}<IssueChip link={issue} plain />{/if}
        {#if rivals}<RivalMark {task} />{/if}
        <TalkChip {task} plain />
        {#if info}<span class={{ warn: task.carried > 1 }} title={hint}>{info}</span>{/if}
        {#if section}<span class="under ell" title="Başlık: {section.title}">{section.title}</span>{/if}
      </span>
    {/if}
    {#if !done && !logging}<Ask taskId={task.id} /><Rival {task} />{/if}
  </div>
  <!-- Düğmeler satırın sağ ucunda yan yanadır, proje rozeti varsa hemen solunda durur. -->
  <span class="rowend">
    <span class="commands">
      {#if !done && (!falls || far)}
        <button
          type="button" class={['movejob', { release: assigned, bring: !assigned }]} aria-label="{move}, {task.title}" title={move}
          onclick={() => a.run({ type: 'task.plan', id: task.id, day: assigned ? null : a.day })}>
          <Icon name={assigned ? 'down' : 'up'} /><span>{assigned ? 'Günü kaldır' : isToday ? 'Bugüne al' : fmtShort(a.day)}</span>
        </button>
      {/if}
      <button type="button" class="icon more" aria-label="Seçenekler, {task.title}" title="Seçenekler" onclick={menu}><Icon name="dots" /></button>
      {#if !done}
        {#if far}
          <button type="button" class="icon timebtn" aria-label="Bu haftaya al, {task.title}" title="Bu haftaya al" onclick={() => a.run({ type: 'task.plan', id: task.id, week: weekOf(a.today) })}><Icon name="calendar" /></button>
        {:else}
          <button type="button" class="icon timebtn" aria-label="Süre yaz, {task.title}" title="Süre yaz, görev açık kalır" aria-expanded={logging && !a.logging!.finish} onclick={() => logTask(task.id, false)}><Icon name="clock" /></button>
        {/if}
        <button type="button" class="icon pin" aria-label={chosen ? pin : `${pin}, ${task.title}`} title={chosen ? pin : `${nameOf(task.projectId)} · ${pin}`} aria-pressed={chosen} onclick={() => a.open(task.id)}>
          <Icon name="target" />
        </button>
      {/if}
    </span>
    {#if done}<span class="small muted">Bitti</span>{/if}
    {#if inside}
      <!-- Başlık ve proje üstteki satırdadır. -->
    {:else if task.projectId}
      <button type="button" class="tag" onclick={() => a.go('projects', task.projectId)}><Icon name={iconOf(task.projectId)} /><span>{nameOf(task.projectId)}</span></button>
    {:else}
      <button type="button" class="tag" title="Projesini seç" onclick={() => a.show({ type: 'edit', kind: 'task', id: task.id, day: null })}>
        <Icon name={iconOf(null)} /><span>Projesiz</span>
      </button>
    {/if}
  </span>
  {#if logging}<LogForm title={task.title} />{/if}
</div>
