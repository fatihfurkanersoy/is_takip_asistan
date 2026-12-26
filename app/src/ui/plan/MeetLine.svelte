<script lang="ts">
  // Günün toplantısı görev listesinde de bekler: “katıldım” deyince biter, takvimdeki yeri değişmez. Süresi istenirse günlüğe yazılır.
  import { attended, type Occurrence } from '../../core/calendar.ts';
  import { clock, dayName } from '../../core/dates.ts';
  import { a, colorOf, hasNote, iconOf, nameOf } from '../lib/app.svelte.ts';
  import { logMeeting } from '../lib/logging.ts';
  import { meetingMenu, openMenu } from '../lib/menus.ts';
  import Icon from '../parts/Icon.svelte';
  import LogForm from '../parts/LogForm.svelte';
  import Tick from '../parts/Tick.svelte';
  let { meeting }: { meeting: Occurrence } = $props();
  const done = $derived(attended(meeting));
  const whole = $derived(`${done ? `${dayName(meeting.day)} ` : ''}${clock(meeting.start)} – ${clock(meeting.start + meeting.duration)}`);
  const open = () => a.show({ type: 'meeting', id: meeting.id, day: meeting.day });
  const note = $derived(hasNote(meeting) ? 'Notu aç' : 'Not al');
  const menu = (event: MouseEvent) => openMenu(event, meeting.title, meetingMenu(meeting, meeting.day));
  /** Toplantının paneli açıksa form oradadır. */
  const logging = $derived(a.logging?.id === meeting.id && a.logging.from === meeting.day && a.dialog?.type !== 'meeting');
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class={['line meet', { inactive: done, closed: done, logging }]} style:--pc={colorOf(meeting.projectId)} oncontextmenu={menu}>
  <Tick
    {done} name={meeting.title} label={done ? 'Katılımı geri al' : 'Katıldım'}
    onclick={() => a.run({ type: 'meeting.attend', id: meeting.id, day: meeting.day, done: !done })} />
  <div class="taskcopy">
    <button type="button" class={['namebtn', { plain: done }]} aria-label="Toplantıyı aç, {meeting.title}" onclick={open}>
      <span>{meeting.title}</span><span class="aloneinfo" title={whole}>{[`${done ? `${dayName(meeting.day)} ` : ''}${clock(meeting.start)}`, 'Toplantı', meeting.place].filter(Boolean).join(' · ')}</span>
    </button>
  </div>
  <span class="rowend">
    <span class="commands">
      <button type="button" class="movejob" aria-label="{note}, {meeting.title}" title="Toplantıda konuşulanlar" onclick={() => a.show({ type: 'meeting', id: meeting.id, day: meeting.day, ask: 'note' })}><Icon name="edit" /><span>{note}</span></button>
      <button type="button" class="icon more" aria-label="Seçenekler, {meeting.title}" title="Seçenekler" onclick={menu}><Icon name="dots" /></button>
      {#if meeting.day <= a.today}
        <button type="button" class="icon timebtn" aria-label="Günlüğe yaz, {meeting.title}" title="Toplantının süresini günlüğe yaz" aria-expanded={logging} onclick={() => logMeeting(meeting)}><Icon name="clock" /></button>
      {/if}
    </span>
    <button type="button" class="tag" disabled={!meeting.projectId} onclick={() => a.go('projects', meeting.projectId)}><Icon name={iconOf(meeting.projectId)} /><span>{nameOf(meeting.projectId)}</span></button>
  </span>
  {#if logging}<LogForm title={meeting.title} />{/if}
</div>
