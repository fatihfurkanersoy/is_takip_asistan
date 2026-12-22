<script lang="ts">
  // Günün toplantısı görev listesinde de bekler: “katıldım” deyince biter, takvimdeki yeri değişmez.
  import { attended, type Occurrence } from '../../core/calendar.ts';
  import { clock, dayName } from '../../core/dates.ts';
  import { a, colorOf, iconOf, nameOf } from '../lib/app.svelte.ts';
  import { meetingMenu, openMenu } from '../lib/menus.ts';
  import Icon from '../parts/Icon.svelte';
  import Tick from '../parts/Tick.svelte';
  let { meeting }: { meeting: Occurrence } = $props();
  const done = $derived(attended(meeting));
  const when = $derived(`${done ? `${dayName(meeting.day)} ` : ''}${clock(meeting.start)} – ${clock(meeting.start + meeting.duration)}`);
  const open = () => a.show({ type: 'meeting', id: meeting.id, day: meeting.day });
  const menu = (event: MouseEvent) => openMenu(event, meeting.title, meetingMenu(meeting, meeting.day));
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class={['line meet', { inactive: done, closed: done }]} style:--pc={colorOf(meeting.projectId)} oncontextmenu={menu}>
  <Tick
    {done} name={meeting.title} label={done ? 'Katılımı geri al' : 'Katıldım'}
    onclick={() => a.run({ type: 'meeting.attend', id: meeting.id, day: meeting.day, done: !done })} />
  <div class="taskcopy">
    <button type="button" class={['namebtn', { plain: done }]} aria-label="Toplantıyı aç, {meeting.title}" onclick={open}><span>{meeting.title}</span></button>
    <span class="lineinfo"><Icon name="calendar" /><span class="ell">{['Toplantıya katılım', when, meeting.place].filter(Boolean).join(' · ')}</span></span>
  </div>
  <button type="button" class="icon more" aria-label="Seçenekler, {meeting.title}" title="Seçenekler" onclick={menu}><Icon name="dots" /></button>
  <button type="button" class="tag" disabled={!meeting.projectId} onclick={() => a.go('projects', meeting.projectId)}><Icon name={iconOf(meeting.projectId)} /><span>{nameOf(meeting.projectId)}</span></button>
  <span class="commands">
    <button type="button" class="movejob" aria-label="Not al, {meeting.title}" title="Toplantının notlarını aç" onclick={open}><Icon name="edit" /><span>Not al</span></button>
  </span>
</div>
