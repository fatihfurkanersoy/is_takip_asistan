<script lang="ts">
  import type { WorkEntry } from '../../core/model.ts';
  import { markNote, markOf, workProject } from '../../core/work.ts';
  import { a, colorOf, iconOf } from '../lib/app.svelte.ts';
  import { flash } from '../lib/flash.ts';
  import { openMenu, workMenu } from '../lib/menus.ts';
  import Icon from '../parts/Icon.svelte';
  import IssueChip from '../parts/IssueChip.svelte';
  import MarkBox from './MarkBox.svelte';
  import SpanCell from './SpanCell.svelte';
  let { entry, onedit }: { entry: WorkEntry; onedit: () => void } = $props();

  // Satır düzeltilince kimliği değişmez, vurgu yeniden kaydırmaz.
  const id = $derived(entry.id);
  const mark = $derived(markOf(entry));
  const note = $derived(markNote(entry));
  const project = $derived(workProject(a.state, entry));
  let row: HTMLElement;
  async function toggle() {
    // Süzgeç açıkken işaretlenen satır kalkar, klavye odağı sıradaki kutuya geçer.
    const boxes = [...document.querySelectorAll<HTMLElement>('.worklog .markbox')], next = boxes[boxes.indexOf(row.querySelector('.markbox')!) + 1];
    await a.run({ type: 'work.mark', id: entry.id, done: mark !== 'done' });
    if (!row?.isConnected) next?.focus({ preventScroll: true });
  }
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
  bind:this={row} class={['workrow', mark]} data-work={id} data-flash={a.flash === id || undefined} {@attach flash(id)}
  oncontextmenu={(e) => openMenu(e, entry.title, workMenu(entry, onedit))}>
  <div class="workcopy">
    <button type="button" class="namebtn" title={entry.note ? `Not: ${entry.note}` : 'Ayrıntısını düzenle'} onclick={onedit}>
      <span>{entry.title}</span>{#if entry.note}<span class="stamp" aria-label="Notu var"><Icon name="list" /></span>{/if}
    </button>
    {#if entry.link}<IssueChip link={entry.link} />{/if}
  </div>
  {#if project}
    <button type="button" class="tag" style:--pc={colorOf(entry.projectId)} disabled={!a.project(entry.projectId)} onclick={() => a.go('projects', entry.projectId)}>
      <Icon name={iconOf(entry.projectId)} /><span>{project}</span>
    </button>
  {/if}
  <SpanCell {entry} />
  <MarkBox {mark} label="GitLab’a girdim, {entry.title}" onclick={toggle} />
  {#if note}<p class="marknote"><Icon name="repeat" /><span>{note}</span></p>{/if}
</div>
