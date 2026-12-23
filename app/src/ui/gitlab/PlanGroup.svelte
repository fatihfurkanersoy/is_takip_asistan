<script lang="ts">
  // Bir kişi ve onun işleri. Solda kim olduğu, sağda her iş için bir satır.
  import { untrack } from 'svelte';
  import type { TeamGroup } from '../../core/team.ts';
  import { a } from '../lib/app.svelte.ts';
  import Icon from '../parts/Icon.svelte';
  import Avatar from './Avatar.svelte';
  import PlanLine from './PlanLine.svelte';
  import { team } from './team.svelte.ts';
  /** `seen` sayfa biraz kayınca artar, yakındaki satırlar yeniden belirlenir. */
  let { group, seen }: { group: TeamGroup; seen: number } = $props();
  /** 34 piksellik çubuk ve 7 piksel aralık. */
  const ROW = 41, GAP = 7;
  /** Ekranın dışında çizili duran pay. */
  const AHEAD = 900;

  const { who, person, lines, late } = $derived(group);
  const me = $derived(who === team.team?.me), shut = $derived(a.gitlab.shut.includes(who));
  const name = $derived(person ? person.name || `@${person.username}` : 'Atanmamış');
  const count = $derived(`${lines.length} iş`);

  let list = $state<HTMLElement>();
  /** Yüzlerce işi olan grupta yalnız ekrana yakın satırlar çizilir. */
  let near = $state.raw({ from: 0, to: 30 });
  $effect(() => {
    void [seen, team.view, a.gitlab.shut];
    if (!list) return;
    const { top } = list.getBoundingClientRect(), from = Math.max(0, Math.floor((-AHEAD - top) / ROW)), to = Math.max(0, Math.ceil((innerHeight + AHEAD - top) / ROW));
    const old = untrack(() => near);
    if (old.from !== from || old.to !== to) near = { from, to };
  });
</script>

<section class={['gl-group', { me, shut, nobody: !person }]} aria-label="{name}, {count}{late ? `, ${late} geciken` : ''}">
  <div class="gl-person">
    <Avatar {person} size={shut ? 34 : person ? 62 : 42} />
    <div class="gl-about">
      <b>{name}</b>
      {#if person?.name}<span class="gl-user">@{person.username}</span>{/if}
      <span class="gl-chips"><span class="gl-chip">{count}</span>{#if late}<span class="gl-chip late">{late} geciken</span>{/if}</span>
    </div>
    {#if lines.length}
      <button type="button" class="icon" aria-expanded={!shut} aria-label="{name}, işleri {shut ? 'aç' : 'daralt'}" title={shut ? 'İşleri aç' : 'İşleri daralt'} onclick={() => team.fold(who)}>
        <Icon name={shut ? 'right' : 'fold'} />
      </button>
    {/if}
  </div>
  <div class="gl-lane">
    {#if !lines.length}
      <p class="gl-none">Görünen iş yok</p>
    {:else if !shut}
      <ul bind:this={list} style:height="{lines.length * ROW - GAP}px">
        {#each lines.slice(near.from, near.to) as line, i (line.issue.iid)}
          <li style:top="{(near.from + i) * ROW}px"><PlanLine {line} /></li>
        {/each}
      </ul>
    {/if}
  </div>
</section>
