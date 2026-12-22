<script lang="ts">
  import { clock, dayName, fmtDay, type Day } from '../../core/dates.ts';
  import type { Id } from '../../core/model.ts';
  import { projectStatus } from '../../core/status.ts';
  import { a, colorOf, nameOf } from '../lib/app.svelte.ts';
  import { repeatName } from '../lib/options.ts';
  import { meetingMenu, openMenu } from '../lib/menus.ts';
  import Icon from '../parts/Icon.svelte';
  let { id, day }: { id: Id; day: Day } = $props();
  const m = $derived(a.state.meetings[id]);
  const status = $derived(m?.projectId ? projectStatus(a.state, m.projectId, a.now) : null);
  $effect(() => { if (!m) a.close(); });
</script>

{#if m}
  <div class="panel spaced">
    <div class="pair">
      <h2 class="ell">{m.title}</h2>
      <div class="row extras">
        <button type="button" class="link" onclick={() => a.show({ type: 'edit', kind: 'meeting', id, day })}><Icon name="edit" />Düzenle</button>
        <button
          type="button" class="link" onclick={(e) => (m.repeat ? openMenu(e, m.title, meetingMenu(m, day).slice(2)) : a.run({ type: 'meeting.remove', id }))}>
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
    {#if m.projectId}
      <div class="pair wrap">
        <span class="summary">{status?.text}</span>
        <button type="button" class="ghost" style:--pc={colorOf(m.projectId)} onclick={() => a.go('projects', m.projectId)}>
          <i class="dot"></i>{nameOf(m.projectId)}<Icon name="arrow" />
        </button>
      </div>
    {/if}
  </div>
{/if}
