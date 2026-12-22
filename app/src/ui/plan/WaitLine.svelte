<script lang="ts">
  import { waitingSince } from '../../core/dates.ts';
  import type { Wait } from '../../core/model.ts';
  import { a, colorOf, iconOf, nameOf } from '../lib/app.svelte.ts';
  import { flash } from '../lib/flash.ts';
  import { openMenu, waitMenu } from '../lib/menus.ts';
  import Icon from '../parts/Icon.svelte';
  import Tick from '../parts/Tick.svelte';
  let { wait }: { wait: Wait } = $props();
  const done = $derived(!!wait.doneAt);
  const menu = (event: MouseEvent) => openMenu(event, wait.title, waitMenu(wait));
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class={['line inactive', { closed: done }]} data-flash={a.flash === wait.id || undefined} {@attach flash(wait.id)} oncontextmenu={menu}>
  <Tick {done} name={wait.title} onclick={() => a.run({ type: 'wait.done', id: wait.id, done: !done })} />
  <div class="taskcopy"><span class="plain">{wait.title}</span></div>
  <button type="button" class="icon more" aria-label="Seçenekler, {wait.title}" title="Seçenekler" onclick={menu}><Icon name="dots" /></button>
  <button
    type="button" class="tag" style:--pc={colorOf(wait.projectId)} disabled={!wait.projectId} onclick={() => a.go('projects', wait.projectId)}>
    <Icon name={iconOf(wait.projectId)} /><span>{nameOf(wait.projectId)}</span>
  </button>
  <span class="small muted end">{done ? 'Bitti' : waitingSince(wait.since, a.now)}</span>
</div>
