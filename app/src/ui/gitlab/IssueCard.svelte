<script lang="ts">
  // İşin salt okunur ayrıntısı, basılan yerin yanında açılır. Esc’i ve dışarı basmayı tarayıcının kendi kutusu karşılar, odak düğmeye döner.
  import { untrack } from 'svelte';
  import { dayName, fmtDay, yearOf, type Day } from '../../core/dates.ts';
  import { deadline, type TeamIssue } from '../../core/team.ts';
  import { a } from '../lib/app.svelte.ts';
  import { openLink } from '../lib/menus.ts';
  import Icon from '../parts/Icon.svelte';
  import Avatar from './Avatar.svelte';
  import { team, type Shown } from './team.svelte.ts';
  let { issue, shown }: { issue: TeamIssue; shown: Shown } = $props();
  const due = $derived(deadline(issue.due, a.today));
  const people = $derived(team.team?.people ?? []);
  const of = (ids: number[]) => ids.flatMap((id) => people.find((p) => p.id === id) ?? []);
  const full = (day: Day) => `${fmtDay(day)} ${yearOf(day)}, ${dayName(day)}`;

  /** Başka işe basılınca eskisinin geç gelen kapanışı yenisini kapatmasın diye kendi açılışını bilir. */
  const own = untrack(() => shown);
  let card: HTMLElement, left = $state(0);
  $effect(() => {
    const { from, x } = own;
    card.showPopover({ source: from });
    left = Math.max(12, Math.min((x ?? from.getBoundingClientRect().left + 40) - 40, innerWidth - card.offsetWidth - 12));
    card.focus({ preventScroll: true });
    // Yanında durduğu iş ekrandan çıkarsa kutu ortada kalmaz.
    const watch = new IntersectionObserver(([entry]) => { if (!entry!.isIntersecting) card.hidePopover(); });
    watch.observe(from);
    return () => watch.disconnect();
  });
</script>

{#snippet folk(name: string, ids: number[], none: string)}
  <dt>{name}</dt>
  <dd class="gl-folk">
    {#each of(ids) as person (person.id)}
      <span class="gl-one"><Avatar {person} size={26} /><span>{person.name || `@${person.username}`}{#if person.name}<small>@{person.username}</small>{/if}</span></span>
    {:else}<span class="muted">{none}</span>{/each}
  </dd>
{/snippet}

<div
  bind:this={card} popover="auto" class="gl-pop gl-card" role="dialog" aria-label="#{issue.iid} {issue.title}" tabindex="-1" style:left="{left}px"
  ontoggle={(e) => { if (e.newState === 'closed' && team.shown === own) team.shown = null; }}>
  <div class="gl-cardhead">
    <span class="gl-iid">#{issue.iid}</span><h2>{issue.title}</h2>
    <button type="button" class="icon" aria-label="Kapat" onclick={() => card.hidePopover()}><Icon name="x" /></button>
  </div>
  <dl>
    <dt>Açıldığı gün</dt><dd>{issue.opened ? full(issue.opened) : 'Bilinmiyor'}</dd>
    <dt>Son tarih</dt><dd>{issue.due ? full(issue.due) : 'Son tarih yok'}{#if due}<span class="gl-rest {due.tone}">{due.text}</span>{/if}</dd>
    {@render folk('Atanan', issue.assigned, 'Kimseye atanmamış')}
    {@render folk('Etiketlenen', issue.mentioned, 'Yok')}
    {#if issue.labels.length}<dt>GitLab etiketi</dt><dd class="gl-labels">{#each issue.labels as label (label)}<span class="gl-chip">{label}</span>{/each}</dd>{/if}
  </dl>
  <button type="button" class="gl-btn" onclick={() => openLink(issue.url)}><Icon name="out" />GitLab’da aç</button>
</div>
