<script lang="ts">
  import { clock } from '../../core/dates.ts';
  import type { Occurrence } from '../../core/calendar.ts';
  import { a, colorOf, hasNote, nameOf } from '../lib/app.svelte.ts';
  import { spoken } from '../lib/options.ts';
  import { meetingMenu, openMenu } from '../lib/menus.ts';
  import Icon from './Icon.svelte';
  let { meeting, strip = false, badge = null }: { meeting: Occurrence; strip?: boolean; badge?: string | null } = $props();
</script>

<button
  type="button" class="event" style:--pc={colorOf(meeting.projectId)} aria-label={spoken(meeting)}
  onclick={() => a.show({ type: 'meeting', id: meeting.id, day: meeting.day })}
  oncontextmenu={(e) => openMenu(e, meeting.title, meetingMenu(meeting, meeting.day))}>
  <b>{meeting.title}</b>
  <span class="event-sub">{strip ? `${clock(meeting.start)} · ` : ''}{[nameOf(meeting.projectId), meeting.place].filter(Boolean).join(' · ')}{#if hasNote(meeting)}<span class="notemark" title="Notu var"><Icon name="list" /></span>{/if}{#if badge}<span class="row remind"><Icon name="bell" />{badge}</span>{/if}</span>
</button>
