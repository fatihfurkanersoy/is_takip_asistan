<script lang="ts">
  import { clock, dayName, fmtDay, type Day } from '../../core/dates.ts';
  import { untrack } from 'svelte';
  import type { Id } from '../../core/model.ts';
  import { byNewest } from '../../core/notes.ts';
  import { projectStatus } from '../../core/status.ts';
  import { a, colorOf, nameOf } from '../lib/app.svelte.ts';
  import { shortSpan } from '../../core/work.ts';
  import { logMeeting, recordOf } from '../lib/logging.ts';
  import { repeatName } from '../lib/options.ts';
  import { meetingMenu, openMenu } from '../lib/menus.ts';
  import Icon from '../parts/Icon.svelte';
  import LogForm from '../parts/LogForm.svelte';
  import NotePad from './NotePad.svelte';
  let { id, day, ask }: { id: Id; day: Day; ask?: 'note' } = $props();
  const m = $derived(a.state.meetings[id]);
  const status = $derived(m?.projectId ? projectStatus(a.state, m.projectId, a.now) : null);
  const notes = $derived(Object.values(a.state.notes).filter((n) => n.meetingId === id).sort(byNewest));
  const note = $derived(notes.find((n) => n.day === day)), others = $derived(notes.filter((n) => n !== note));
  // Panel kapanırken yazılan da bu toplantıya kaydedilir.
  const target = untrack(() => ({ meetingId: id, day }));
  /** Bu günün günlük kaydı. Katılım tek başına çalışma sayılmaz, kullanıcı isterse yazılır. */
  const record = $derived(recordOf({ id, from: day, day }));
  const logging = $derived(a.logging?.id === id && a.logging.from === day);
  let allNotes = $state(false);
  const SHOWN = 3;
  $effect(() => { if (!m) a.close(); });
</script>

{#if m}
  <div class="panel spaced">
    <div class="pair">
      <h2 class="ell">{m.title}</h2>
      <div class="row extras">
        {#if day <= a.today}
          <button type="button" class="link" aria-expanded={logging} title={record ? 'Günlükteki süreyi değiştir' : 'Toplantının süresini günlüğe yaz'} onclick={() => logMeeting({ id, day, duration: m.duration })}>
            <Icon name="clock" />{record ? `Günlükte${record.minutes === null ? '' : `, ${shortSpan(record.minutes)}`}` : 'Günlüğe yaz'}
          </button>
        {/if}
        <button type="button" class="link" onclick={() => a.show({ type: 'edit', kind: 'meeting', id, day })}><Icon name="edit" />Düzenle</button>
        <button
          type="button" class="link" onclick={(e) => (m.repeat ? openMenu(e, m.title, meetingMenu(m, day).slice(-2)) : a.run({ type: 'meeting.remove', id }))}>
          <Icon name="trash" />Sil
        </button>
        <button type="button" class="icon" aria-label="Kapat" onclick={() => a.close()}><Icon name="x" /></button>
      </div>
    </div>
    <div class="row wrap">
      <Icon name="calendar" /> {fmtDay(day)} {dayName(day)} · {clock(m.start)} – {clock(m.start + m.duration)}
      {#if m.place}<span class="row place"><Icon name="pin" /> <span>{m.place}</span></span>{/if}
      <span class="row muted small"><Icon name="bell" /> {a.settings.lead ? `${a.settings.lead} dk önce hatırlat` : 'Başlarken hatırlat'}</span>
      {#if m.repeat}<span class="row muted small"><Icon name="repeat" /> {repeatName(m.repeat)}</span>{/if}
    </div>
    {#if logging}<div class="logging meetlog"><LogForm title={m.title} /></div>{/if}
    {#if m.projectId}
      <div class="pair wrap">
        <span class="summary">{status?.text}</span>
        <button type="button" class="ghost" style:--pc={colorOf(m.projectId)} onclick={() => a.go('projects', m.projectId)}>
          <i class="dot"></i>{nameOf(m.projectId)}<Icon name="arrow" />
        </button>
      </div>
    {/if}
    <NotePad
      {note} label="Toplantının notu" hint="Konuşulanları, kararları, yapılacakları yaz. Kendiliğinden kaydedilir." start={ask === 'note'}
      add={(text) => a.run({ type: 'note.add', ...target, text })} />
    {#if others.length}
      <div>
        <div class="pair subhead">Diğer günlerin notları<span class="count">{others.length}</span></div>
        {#each allNotes ? others : others.slice(0, SHOWN) as n (n.id)}
          <button type="button" class="entry" onclick={() => a.openNote(n)}><span class="time">{fmtDay(n.day)}</span> <span class="flex ell">{n.text}</span></button>
        {/each}
        {#if others.length > SHOWN}<button type="button" class="link quietlink" aria-expanded={allNotes} onclick={() => (allNotes = !allNotes)}>{allNotes ? 'Daha az' : `${others.length - SHOWN} not daha`}</button>{/if}
      </div>
    {/if}
  </div>
{/if}
