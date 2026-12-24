<script lang="ts">
  // Tüm işler: her iş tek satırda, onunla ilgili herkesle birlikte. Sıra ve renkler takvimle aynıdır.
  import { fmtShort, yearOf } from '../../core/dates.ts';
  import { deadline, holders, shortName, type TeamView, type Who } from '../../core/team.ts';
  import { a } from '../lib/app.svelte.ts';
  import Avatar from './Avatar.svelte';
  import { team } from './team.svelte.ts';
  let { view }: { view: TeamView } = $props();
  const people = $derived(team.team?.people ?? []);
  const personOf = (who: Who) => people.find((p) => p.id === who) ?? null;

  function key(event: KeyboardEvent) {
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key], list = event.currentTarget as HTMLElement;
    if (!step || event.altKey || event.ctrlKey || event.metaKey) return;
    const all = [...list.querySelectorAll<HTMLElement>('.gl-open')], i = all.indexOf(event.target as HTMLElement);
    if (i < 0) return;
    all[i + step]?.focus();
    event.preventDefault();
  }
</script>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<div class="gl-list" role="table" aria-label="Açık işler" aria-rowcount={view.issues.length + 1} tabindex="-1" onkeydown={key}>
  <div class="gl-line heads" role="row">
    <span role="columnheader">Issue</span><span role="columnheader">Kişiler</span><span role="columnheader" aria-sort="ascending">Son tarih ↑</span><span role="columnheader">Kalan süre</span>
  </div>
  {#each view.issues as issue (issue.iid)}
    {const due = $derived(deadline(issue.due, a.today))}
    <div class="gl-line" role="row" data-iid={issue.iid}>
      <div role="cell">
        <!-- Düğme satırın tamamını kaplar, satırın her yerinden açılır. -->
        <button type="button" class="gl-open" aria-haspopup="dialog" onclick={(e) => team.show(issue, e)}><span>#{issue.iid}</span><b>{issue.title}</b></button>
      </div>
      <div role="cell" class="gl-folk">
        {#each holders(issue, team.mentions) as who (who)}
          {const person = $derived(personOf(who))}
          <span class="gl-one"><Avatar {person} />{!person ? 'Atanmamış' : issue.assigned.includes(person.id) ? shortName(person, people) : `@${person.username}`}</span>
        {/each}
      </div>
      <div role="cell" class="gl-date">{issue.due ? `${fmtShort(issue.due)} ${yearOf(issue.due)}` : 'Son tarih yok'}</div>
      <div role="cell" class={['gl-rest', due?.tone]}>{due ? due.text : '—'}</div>
    </div>
  {/each}
</div>
